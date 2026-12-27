import type { InlineEditor, InlineRange } from '@blocksuite/std/inline';
import * as Y from 'yjs';

/** Follow the trigger when another editor inserts text before or after the query. */
export function trackLinkedQuery(
  editor: InlineEditor,
  start: InlineRange,
  key: string
) {
  const text = editor.yText;
  const trigger = Y.createRelativePositionFromTypeIndex(text, start.index, -1);
  const position = () =>
    text.doc && Y.createAbsolutePositionFromRelativePosition(trigger, text.doc);
  // Remote input may interleave with locally typed characters. Only characters
  // created by this client after the trigger belong to the search.
  function queryRanges() {
    const ranges: InlineRange[] = [];
    const cursor = editor.getInlineRange();
    const anchor = position();
    if (!cursor || !anchor || anchor.type !== text || !trigger.item)
      return ranges;
    for (let i = anchor.index; i < Math.min(cursor.index, text.length); i++) {
      const { item } = Y.createRelativePositionFromTypeIndex(text, i);
      if (
        !item ||
        item.client !== trigger.item.client ||
        item.clock <= trigger.item.clock
      )
        continue;
      const last = ranges.at(-1);
      if (last && last.index + last.length === i) last.length++;
      else ranges.push({ index: i, length: 1 });
    }
    return ranges;
  }

  return {
    queryText() {
      const value = text.toString();
      return queryRanges()
        .map(({ index, length }) => value.slice(index, index + length))
        .join('');
    },
    get startRange() {
      return { index: position()?.index ?? start.index, length: 0 };
    },
    clearQuery() {
      const cursor = editor.getInlineRange();
      const anchor = position();
      if (!cursor || !anchor || anchor.type !== text || !trigger.item) return;
      // A deleted trigger can resolve beside another identical trigger.
      if (
        !Y.compareRelativePositions(
          trigger,
          Y.createRelativePositionFromTypeIndex(text, anchor.index, -1)
        )
      )
        return;
      const index = anchor.index - key.length;
      if (
        index < 0 ||
        cursor.index < anchor.index ||
        text.toString().slice(index, anchor.index) !== key
      )
        return;
      const ranges = queryRanges();
      const first = ranges[0];
      let length = key.length;
      if (first?.index === anchor.index) {
        length += first.length;
        ranges.shift();
      }
      // Delete right to left so earlier positions remain valid.
      for (const range of ranges.reverse()) editor.deleteText(range);
      editor.deleteText({ index, length });
      editor.setInlineRange({ index, length: 0 });
    },
  };
}
