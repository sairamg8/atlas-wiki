// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { createInitialSnapshot, type TesseraSnapshot } from '@tessera/core';
import { afterEach, expect, it, vi } from 'vitest';

import { AppAuxPanels } from './AppAuxPanels';

vi.mock('./WhiteboardView', () => ({
  WhiteboardView: ({
    onDeleteBoard,
  }: {
    onDeleteBoard: (id: string) => void;
  }) => <button onClick={() => onDeleteBoard('b')}>Delete</button>,
}));
afterEach(cleanup);

it.each([
  ['Cancel', null, undefined],
  ['Delete', { value: '' }, expect.any(Number)],
])('asks before a whiteboard is deleted: %s', async (_, answer, deletedAt) => {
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
  const button = await screen.findByText('Delete');
  await act(async () => button.click());
  expect(askDialog).toHaveBeenCalledOnce();
  expect(snapshot.whiteboards[0]!.deletedAt).toEqual(deletedAt);
});
