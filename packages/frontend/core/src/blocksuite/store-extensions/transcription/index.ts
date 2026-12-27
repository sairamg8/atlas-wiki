// Atlas fork: replaces the removed AIStoreExtension. Only the transcription block schema
// stays (existing audio notes still load); the AI chat block schema is gone.
import { TranscriptionBlockSchemaExtension } from '@affine/core/blocksuite/blocks/transcription-block/model';
import {
  type StoreExtensionContext,
  StoreExtensionProvider,
} from '@blocksuite/affine/ext-loader';

export class TranscriptionStoreExtension extends StoreExtensionProvider {
  override name = 'affine-transcription-store-extension';

  override setup(context: StoreExtensionContext) {
    super.setup(context);
    context.register(TranscriptionBlockSchemaExtension);
  }
}
