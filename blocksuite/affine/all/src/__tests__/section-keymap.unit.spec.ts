import {
  type DocMode,
  NoteBlockModel,
  NoteDisplayMode,
  ParagraphBlockModel,
} from '@blocksuite/affine-model';
import type { Container } from '@blocksuite/global/di';
import type { BlockStdScope, UIEventHandler } from '@blocksuite/std';
import { expect, test, vi } from 'vitest';

import { SectionKeymapExtension } from '../../../blocks/note/src/section-keymap.js';

const model = (
  type: { prototype: object },
  id: string,
  props: object,
  children: object[] = []
) => {
  const values = { id, props, children };
  return Object.create(
    type.prototype,
    Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, { value }])
    )
  );
};
const heading = (id: string) => model(ParagraphBlockModel, id, { type: 'h1' });
const note = (displayMode: NoteDisplayMode, headingId: string) =>
  model(NoteBlockModel, `note-${headingId}`, { displayMode }, [
    heading(headingId),
  ]);

/** Presses Alt+ArrowDown until the caret stays, and returns where it stopped. */
function headingsBelow(editorMode: DocMode) {
  let caret = 'first';
  const std = {
    store: {
      root: {
        children: [
          note(NoteDisplayMode.DocAndEdgeless, 'first'),
          note(NoteDisplayMode.EdgelessOnly, 'canvas only'),
          note(NoteDisplayMode.DocOnly, 'page only'),
        ],
      },
    },
    get: () => ({ getEditorMode: () => editorMode }),
    selection: {
      find: () => ({ from: { blockId: caret } }),
      create: (_type: unknown, { from }: { from: { blockId: string } }) => from,
      setGroup: (_group: string, [from]: { blockId: string }[]) => {
        caret = from.blockId;
      },
    },
    view: { getBlock: () => null },
  } as unknown as BlockStdScope;
  let keys: Record<string, UIEventHandler> = {};
  SectionKeymapExtension.setup({
    addImpl: (
      _id: unknown,
      { getter }: { getter: (std: BlockStdScope) => typeof keys }
    ) => (keys = getter(std)),
  } as unknown as Container);
  const visited: string[] = [];
  for (let i = 0; i < 3; i++) {
    const raw = { defaultPrevented: false, preventDefault: vi.fn() };
    const before = caret;
    keys['Alt-ArrowDown']({ get: () => ({ raw }) } as never);
    if (caret !== before) visited.push(caret);
  }
  return visited;
}

test('Alt+ArrowDown skips headings in notes that are not on screen', () => {
  expect(headingsBelow('page')).toEqual(['page only']);
  expect(headingsBelow('edgeless')).toEqual(['canvas only']);
});
