import { getStoreManager } from '@affine/core/blocksuite/manager/store';
import { commitInSteps } from '@affine/core/desktop/dialogs/import/commit-in-steps';
import { ImportCommitService } from '@affine/core/desktop/dialogs/import/commit-service';
import { snapshotReadableFiles } from '@affine/core/desktop/dialogs/import/file-import';
import { commitNativeImport } from '@affine/core/desktop/dialogs/import/native-backend';
import {
  preflightWebFilesImport,
  preflightWebZipImport,
} from '@affine/core/desktop/dialogs/import/web-limits';
import { DebugLogger } from '@affine/debug';
import { snapshotFile } from '@blocksuite/affine/shared/utils';
import {
  BearTransformer,
  MarkdownTransformer,
  NotionHtmlTransformer,
  ObsidianTransformer,
  Unzip,
} from '@blocksuite/affine/widgets/linked-doc';
import { Service } from '@toeverything/infra';

import type { ExplorerIconService } from '../../explorer-icon/services/explorer-icon';
import type { OrganizeService } from '../../organize';
import type { TagService } from '../../tag';
import type { WorkspaceService } from '../../workspace';
import { getAFFiNEWorkspaceSchema } from '../../workspace';

const logger = new DebugLogger('import');

/**
 * The desktop app reads larger imports in pieces with the native reader, which
 * never holds all of it. That one keeps less: no formulas and callouts, and of
 * a Notion HTML export the bare text only.
 */
const NATIVE_FROM_BYTES = 256 * 1024 * 1024;

function needsNativeReader(files: File[]) {
  const bytes = files.reduce((sum, file) => sum + file.size, 0);
  return BUILD_CONFIG.isElectron && bytes > NATIVE_FROM_BYTES;
}

export type ImportRunContext = {
  signal?: AbortSignal;
  onProgress?: (progress: { completed: number; total: number }) => void;
};

export class ImportService extends Service {
  constructor(
    private readonly workspaceService: WorkspaceService,
    private readonly organizeService: OrganizeService,
    private readonly explorerIconService: ExplorerIconService,
    private readonly tagService: TagService
  ) {
    super();
  }

  async importMarkdownZip(file: File, context?: ImportRunContext) {
    const collection = this.workspaceService.workspace.docCollection;
    const commitService = this.createCommitService({ organize: true });
    if (needsNativeReader([file])) {
      return commitNativeImport('markdownZip', file, commitService, context);
    }

    if (!BUILD_CONFIG.isElectron) await preflightWebZipImport(file);
    const snapshot = await snapshotFile(file);
    const { batch } = await MarkdownTransformer.planMarkdownZip({
      collection,
      schema: getAFFiNEWorkspaceSchema(),
      imported: snapshot,
      extensions: getStoreManager().config.init().value.get('store'),
    });
    return commitInSteps(batch, commitService, context);
  }

  async importNotionZip(file: File, context?: ImportRunContext) {
    const collection = this.workspaceService.workspace.docCollection;
    const commitService = this.createCommitService({
      organize: true,
      explorerIcon: true,
    });
    if (needsNativeReader([file])) {
      return commitNativeImport('notionZip', file, commitService, context);
    }

    if (!BUILD_CONFIG.isElectron) await preflightWebZipImport(file);
    const snapshot = await snapshotFile(file);
    const format = await detectNotionZipFormat(snapshot);
    if (format === 'markdown') {
      const { batch } = await MarkdownTransformer.planNotionMarkdownZip({
        collection,
        schema: getAFFiNEWorkspaceSchema(),
        imported: snapshot,
        extensions: getStoreManager().config.init().value.get('store'),
      });
      return commitInSteps(batch, commitService, context);
    }
    const { batch } = await NotionHtmlTransformer.planNotionHtmlZip({
      collection,
      schema: getAFFiNEWorkspaceSchema(),
      imported: snapshot,
      extensions: getStoreManager().config.init().value.get('store'),
    });
    return commitInSteps(batch, commitService, context);
  }

  async importObsidianVault(files: File[], context?: ImportRunContext) {
    const collection = this.workspaceService.workspace.docCollection;
    const commitService = this.createCommitService({
      organize: true,
      explorerIcon: true,
    });
    if (needsNativeReader(files)) {
      return commitNativeImport('obsidian', files, commitService, context);
    }
    if (!BUILD_CONFIG.isElectron) {
      await preflightWebFilesImport(files);
    }
    const { files: snapshots, warnings } = await snapshotReadableFiles(files);
    if (!snapshots.length) {
      throw new Error('No readable files were found in the selected folder.');
    }

    const { batch } = await ObsidianTransformer.planObsidianVault({
      collection,
      schema: getAFFiNEWorkspaceSchema(),
      importedFiles: snapshots,
      extensions: getStoreManager().config.init().value.get('store'),
    });
    batch.warnings = [...(batch.warnings ?? []), ...warnings];
    return commitInSteps(batch, commitService, context);
  }

  async importBearBackup(file: File, context?: ImportRunContext) {
    const collection = this.workspaceService.workspace.docCollection;
    const commitService = this.createCommitService({
      organize: true,
      tag: true,
    });
    if (needsNativeReader([file])) {
      return commitNativeImport('bearZip', file, commitService, context);
    }

    if (!BUILD_CONFIG.isElectron) await preflightWebZipImport(file);
    const snapshot = await snapshotFile(file);
    const { batch } = await BearTransformer.planBearBackup({
      collection,
      schema: getAFFiNEWorkspaceSchema(),
      imported: snapshot,
      extensions: getStoreManager().config.init().value.get('store'),
    });
    return commitInSteps(batch, commitService, context);
  }

  async importOneNote(file: File, context?: ImportRunContext) {
    if (!BUILD_CONFIG.isElectron) {
      throw new Error('OneNote import is only available in the desktop app.');
    }
    const commitService = this.createCommitService({
      organize: true,
    });
    return commitNativeImport('oneNote', file, commitService, context);
  }

  private createCommitService(options: {
    organize?: boolean;
    explorerIcon?: boolean;
    tag?: boolean;
  }) {
    return new ImportCommitService({
      collection: this.workspaceService.workspace.docCollection,
      schema: getAFFiNEWorkspaceSchema(),
      extensions: getStoreManager().config.init().value.get('store'),
      organizeService: options.organize ? this.organizeService : undefined,
      explorerIconService: options.explorerIcon
        ? this.explorerIconService
        : undefined,
      tagService: options.tag ? this.tagService : undefined,
      logger,
    });
  }
}

async function detectNotionZipFormat(file: File): Promise<'markdown' | 'html'> {
  const format = await findNotionFormat(file);
  if (format) return format;
  throw new Error('No Notion Markdown or HTML pages found in the archive');
}

async function findNotionFormat(
  archive: Blob
): Promise<'markdown' | 'html' | undefined> {
  const unzip = new Unzip();
  await unzip.load(archive);
  let format: 'markdown' | 'html' | undefined;
  for (const { path, content } of unzip) {
    const lower = path.toLowerCase();
    // Notion packs an export into parts: archives within the archive.
    const found = lower.endsWith('.zip')
      ? await findNotionFormat(content)
      : lower.endsWith('.md')
        ? 'markdown'
        : lower.endsWith('.html') && !lower.endsWith('/index.html')
          ? 'html'
          : undefined;
    if (found === 'markdown') return found;
    format ??= found;
  }
  return format;
}
