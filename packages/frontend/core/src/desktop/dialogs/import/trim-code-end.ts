import type { BlockSnapshot } from '@blocksuite/affine/store';

/**
 * The native Markdown reader counts the line end before the closing ``` as part of the code: each
 * code block got an empty last line, and one more with every export and import.
 */
export function trimCodeEnd(block?: BlockSnapshot) {
  if (block?.flavour === 'affine:code') {
    const delta = (block.props.text as { delta?: { insert: string }[] })?.delta;
    const last = delta?.at(-1);
    if (last?.insert.endsWith('\n')) last.insert = last.insert.slice(0, -1);
    if (last?.insert === '') delta?.pop();
  }
  // What is not a doc at all is reported by the import itself.
  block?.children?.forEach(trimCodeEnd);
}
