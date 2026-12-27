import { getAFFiNEWorkspaceSchema } from '@affine/core/modules/workspace';
import { type NoteBlockModel, NoteDisplayMode } from '@blocksuite/affine/model';
import type { Store, Workspace } from '@blocksuite/affine/store';
import {
  type ImportWarning,
  ZipTransformer,
} from '@blocksuite/affine/widgets/linked-doc';

/** A snapshot does not say what it was: a page has a note, a canvas shows none in page mode. */
const isCanvas = (doc: Store) =>
  doc
    .getModelsByFlavour('affine:note')
    .every(
      note =>
        (note as NoteBlockModel).props.displayMode ===
        NoteDisplayMode.EdgelessOnly
    );

/** Imports what it can; a warning names every doc that failed, and why. */
export async function importSnapshotZip(docCollection: Workspace, zip: Blob) {
  const warnings: ImportWarning[] = [];
  const docs = await ZipTransformer.importDocs(
    docCollection,
    getAFFiNEWorkspaceSchema(),
    zip,
    warning => warnings.push(warning)
  );
  const imported = docs.filter(doc => !!doc);
  return {
    docIds: imported.map(doc => doc.id),
    canvasIds: imported.filter(isCanvas).map(doc => doc.id),
    warnings,
  };
}
