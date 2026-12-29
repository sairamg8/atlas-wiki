import {
  type ViewExtensionContext,
  ViewExtensionProvider,
} from '@blocksuite/affine/ext-loader';

import {
  ImageProxyWatcher,
  linkPreviewExtension,
} from './link-preview-service';

export class AffineLinkPreviewExtension extends ViewExtensionProvider {
  override name = 'affine-link-preview-extension';

  override setup(context: ViewExtensionContext) {
    super.setup(context);
    context.register([linkPreviewExtension, ImageProxyWatcher]);
  }
}
