import { getStoreManager } from '@affine/core/blocksuite/manager/store';
import {
  DefaultServerService,
  ServersService,
} from '@affine/core/modules/cloud';
import { DocsService } from '@affine/core/modules/doc';
import { GlobalContextService } from '@affine/core/modules/global-context';
import { WorkspacesService } from '@affine/core/modules/workspace';
import { I18n } from '@affine/i18n';
import { Container } from '@blocksuite/affine/global/di';
import {
  docLinkBaseURLMiddleware,
  MarkdownAdapter,
  titleMiddleware,
} from '@blocksuite/affine/shared/adapters';
import type { FrameworkProvider } from '@toeverything/infra';

/**
 * Functions the Kotlin side reads with `evaluateJavascript`
 * (App/.../utils/WebExt.kt). AuthInitializer calls getCurrentServerBaseUrl
 * at start-up, so these must exist even though cloud sign-in is gone.
 */
export function installNativeBridge(frameworkProvider: FrameworkProvider) {
  const w = window as any;
  w.getCurrentServerBaseUrl = () => {
    const globalContext = frameworkProvider.get(GlobalContextService);
    const currentServerId = globalContext.globalContext.serverId.get();
    const servers = frameworkProvider.get(ServersService);
    const defaultServer = frameworkProvider.get(DefaultServerService);
    const currentServer =
      (currentServerId ? servers.server$(currentServerId).value : null) ??
      defaultServer.server;
    return currentServer.baseUrl;
  };
  w.getCurrentI18nLocale = () => I18n.language;
  w.getCurrentWorkspaceId = () =>
    frameworkProvider.get(GlobalContextService).globalContext.workspaceId.get();
  w.getCurrentDocId = () =>
    frameworkProvider.get(GlobalContextService).globalContext.docId.get();
  w.getCurrentDocContentInMarkdown = () =>
    currentDocAsMarkdown(frameworkProvider);
}

async function currentDocAsMarkdown(frameworkProvider: FrameworkProvider) {
  const globalContext = frameworkProvider.get(GlobalContextService);
  const workspaceId = globalContext.globalContext.workspaceId.get();
  const docId = globalContext.globalContext.docId.get();
  const workspaceRef = workspaceId
    ? frameworkProvider.get(WorkspacesService).openByWorkspaceId(workspaceId)
    : null;
  if (!workspaceRef) return;
  const { workspace, dispose: disposeWorkspace } = workspaceRef;
  const docRef = docId ? workspace.scope.get(DocsService).open(docId) : null;
  if (!docRef) {
    disposeWorkspace();
    return;
  }
  const { doc, release: disposeDoc } = docRef;
  try {
    const blockSuiteDoc = doc.blockSuiteDoc;
    const transformer = blockSuiteDoc.getTransformer([
      docLinkBaseURLMiddleware(blockSuiteDoc.workspace.id),
      titleMiddleware(blockSuiteDoc.workspace.meta.docMetas),
    ]);
    const snapshot = transformer.docToSnapshot(blockSuiteDoc);
    if (!snapshot) return;
    const container = new Container();
    getStoreManager()
      .config.init()
      .value.get('store')
      .forEach(ext => ext.setup(container));
    const adapter = new MarkdownAdapter(transformer, container.provider());
    const result = await adapter.fromDocSnapshot({
      snapshot,
      assets: transformer.assetsManager,
    });
    return result.file;
  } finally {
    disposeDoc();
    disposeWorkspace();
  }
}
