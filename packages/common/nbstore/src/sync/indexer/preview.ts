const TEXT_FLAVOURS = new Set([
  'affine:paragraph',
  'affine:list',
  'affine:code',
]);

/** The first text of a doc for lists and search, with a space where one block ends. */
export const previewOf = (
  blocks: { flavour: string; content?: string | string[] }[]
) => {
  let preview = '';
  for (const { flavour, content } of blocks) {
    if (preview.length >= 1000) break;
    if (!content || !TEXT_FLAVOURS.has(flavour)) continue;
    const text = [content].flat().join(' ').trim();
    if (text) preview += (preview && ' ') + text;
  }
  return preview;
};
