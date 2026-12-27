import type { InlineEditor } from '@blocksuite/std/inline';
import { expect, test } from 'vitest';
import { applyUpdate, Doc, encodeStateAsUpdate } from 'yjs';

import { trackLinkedQuery } from '../../../../rich-text/src/linked-query';

test('DO18 two concurrent links keep both editors’ words and links', () => {
  const left = new Doc();
  const right = new Doc();
  left.getText().insert(0, 'line');
  applyUpdate(right, encodeStateAsUpdate(left));

  function edit(doc: Doc, letter: string) {
    const text = doc.getText();
    text.insert(text.length, ' ' + letter + ' @');
    let cursor = 0;
    const editor = {
      yText: text,
      getInlineRange: () => ({ index: text.length, length: 0 }),
      setInlineRange: ({ index }: { index: number }) => (cursor = index),
      deleteText: ({ index, length }: { index: number; length: number }) =>
        text.delete(index, length),
    } as unknown as InlineEditor;
    const query = trackLinkedQuery(
      editor,
      { index: text.length, length: 0 },
      '@'
    );
    text.insert(text.length, 'Shared');
    return () => {
      query.clearQuery();
      text.insert(cursor, '[' + letter + ']');
    };
  }

  const a = edit(left, 'A');
  const b = edit(right, 'B');
  function sync() {
    applyUpdate(left, encodeStateAsUpdate(right));
    applyUpdate(right, encodeStateAsUpdate(left));
  }
  sync();
  a();
  b();
  sync();
  for (const doc of [left, right]) {
    expect(doc.getText().toString()).toMatch(
      /^line( A \[A\] B \[B\]| B \[B\] A \[A\])$/
    );
  }
});

test('DO18 a peer types between two parts of a query before confirmation', () => {
  const doc = new Doc();
  const peer = new Doc();
  const text = doc.getText();
  text.insert(0, 'line A @');
  let cursor = text.length;
  const editor = {
    yText: text,
    getInlineRange: () => ({ index: cursor, length: 0 }),
    setInlineRange: ({ index }: { index: number }) => (cursor = index),
    deleteText: ({ index, length }: { index: number; length: number }) =>
      text.delete(index, length),
  } as unknown as InlineEditor;
  const query = trackLinkedQuery(editor, { index: cursor, length: 0 }, '@');
  text.insert(text.length, 'Sha');
  applyUpdate(peer, encodeStateAsUpdate(doc));
  peer.getText().insert(peer.getText().length, ' B [B]');
  applyUpdate(doc, encodeStateAsUpdate(peer));
  text.insert(text.length, 'red');
  cursor = text.length;

  expect(query.queryText()).toBe('Shared');
  query.clearQuery();
  text.insert(cursor, '[A]');
  applyUpdate(peer, encodeStateAsUpdate(doc));
  expect(text.toString()).toBe('line A [A] B [B]');
  expect(peer.getText().toString()).toBe(text.toString());
});
