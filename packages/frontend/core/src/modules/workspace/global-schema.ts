import { TranscriptionBlockSchema } from '@affine/core/blocksuite/blocks/transcription-block/model';
import { AffineSchemas } from '@blocksuite/affine/schemas';
import { Schema } from '@blocksuite/affine/store';

let _schema: Schema | null = null;
export function getAFFiNEWorkspaceSchema() {
  if (!_schema) {
    _schema = new Schema();

    // Atlas fork: AI chat block schema removed with AFFiNE AI; transcription kept
    // so existing audio notes still load.
    _schema.register([...AffineSchemas, TranscriptionBlockSchema]);
  }

  return _schema;
}
