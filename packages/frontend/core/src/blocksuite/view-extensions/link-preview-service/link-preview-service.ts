import {
  customImageProxyMiddleware,
  ImageProxyService,
} from '@blocksuite/affine/shared/adapters';
import {
  LinkPreviewCacheIdentifier,
  type LinkPreviewCacheProvider,
  LinkPreviewService,
  LinkPreviewServiceIdentifier,
} from '@blocksuite/affine/shared/services';
import { LifeCycleWatcher } from '@blocksuite/affine/std';
import { type ExtensionType } from '@blocksuite/affine/store';
import type { Container } from '@blocksuite/global/di';

import { fetchLinkPreview, WEB_READER } from '../../../utils/web-reader';

export class AtlasLinkPreviewService extends LinkPreviewService {
  constructor(cache: LinkPreviewCacheProvider) {
    super(cache, fetchLinkPreview);
    this.setEndpoint(WEB_READER || null);
  }
}

/** Link cards: the app reads the page itself. */
export const linkPreviewExtension: ExtensionType = {
  setup: (di: Container) => {
    di.override(
      LinkPreviewServiceIdentifier,
      provider =>
        new AtlasLinkPreviewService(provider.get(LinkPreviewCacheIdentifier))
    );
  },
};

/** Pictures of link cards and of pasted text. */
export class ImageProxyWatcher extends LifeCycleWatcher {
  static override key = 'atlas-image-proxy';

  override created() {
    this.std.store.getOptional(ImageProxyService)?.setImageProxyURL(WEB_READER);
    this.std.clipboard.use(customImageProxyMiddleware(WEB_READER));
  }
}
