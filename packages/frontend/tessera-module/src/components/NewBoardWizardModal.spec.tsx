// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createBlankSnapshot } from '@tessera/core';
import { afterEach, expect, it, vi } from 'vitest';

import { NewBoardWizardModal } from './NewBoardWizardModal';

afterEach(cleanup);

it('TO28 Enter in the title creates the board', () => {
  const onCreate = vi.fn();
  render(
    <NewBoardWizardModal
      open
      workspaces={createBlankSnapshot().workspaces}
      items={[]}
      preset={null}
      onClose={() => {}}
      onCreate={onCreate}
    />
  );
  const title = screen.getByPlaceholderText(/^Board title/);
  fireEvent.keyDown(title, { key: 'Enter' });
  expect(onCreate).not.toHaveBeenCalled();
  fireEvent.change(title, { target: { value: ' Sprint ' } });
  fireEvent.keyDown(title, { key: 'Enter' });
  expect(onCreate.mock.calls[0]![0]).toMatchObject({ title: 'Sprint' });
});
