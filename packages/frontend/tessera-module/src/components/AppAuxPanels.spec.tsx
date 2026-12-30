// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { createInitialSnapshot, type TesseraSnapshot } from '@tessera/core';
import { afterEach, expect, it, vi } from 'vitest';

import { AppAuxPanels } from './AppAuxPanels';

vi.mock('./WhiteboardView', () => ({
  WhiteboardView: ({
    onDeleteBoard,
    onRenameBoard,
  }: Record<string, (id: string) => void>) => (
    <>
      <button onClick={() => onDeleteBoard!('b')}>Delete</button>
      <button onClick={() => onRenameBoard!('b')}>Rename</button>
    </>
  ),
}));
afterEach(cleanup);

/** One board, a click, and the answer to the question; gives back the board. */
const click = async (name: string, answer: { value: string } | null) => {
  let snapshot = {
    ...createInitialSnapshot(1),
    whiteboards: [
      { id: 'b', name: 'Plan', workspaceId: 'w', sceneJson: '', updatedAt: 1 },
    ],
  } as TesseraSnapshot;
  const askDialog = vi.fn(async () => answer);
  render(
    <AppAuxPanels
      {...({
        prefs: { view: 'whiteboard' },
        snapshot,
        setSnapshot: (change: (s: TesseraSnapshot) => TesseraSnapshot) =>
          void (snapshot = change(snapshot)),
        askDialog,
        showToast: vi.fn(),
      } as unknown as Parameters<typeof AppAuxPanels>[0])}
    />
  );
  const button = await screen.findByText(name);
  await act(async () => button.click());
  expect(askDialog).toHaveBeenCalledOnce();
  return snapshot.whiteboards[0]!;
};

it.each([
  ['Cancel', null, undefined],
  ['Delete', { value: '' }, expect.any(Number)],
])('asks before a whiteboard is deleted: %s', async (_, answer, deletedAt) => {
  expect((await click('Delete', answer)).deletedAt).toEqual(deletedAt);
});

it('gives a whiteboard a new name, but never an empty one', async () => {
  expect((await click('Rename', { value: ' Trip ' })).name).toBe('Trip');
  cleanup();
  expect((await click('Rename', { value: ' ' })).name).toBe('Plan');
});
