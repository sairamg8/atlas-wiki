import {
  type AssetsManager,
  type BlockSnapshot,
  getAssetName,
} from '@blocksuite/store';

/** Puts the file into the export, and gives the name and the address for a link to it. */
export async function exportedFile(
  { props }: BlockSnapshot,
  context: { assets?: AssetsManager; updateAssetIds?: (id: string) => void }
) {
  const { assets, updateAssetIds } = context;
  const blobId = props.sourceId;
  if (!assets || typeof blobId !== 'string') return null;
  await assets.readFromBlob(blobId);
  const files = assets.getAssets();
  const blob = files.get(blobId);
  if (!blob) return null;
  const name = String(props.name || 'File');
  // The type of a blob does not give the ending of every kind of file.
  const ending = /\.\w+$/.exec(name)?.[0];
  if (ending && !(blob instanceof File))
    files.set(blobId, new File([blob], blobId + ending, { type: blob.type }));
  updateAssetIds?.(blobId);
  return {
    name,
    url: `assets/${getAssetName(files, blobId)}`,
  };
}
