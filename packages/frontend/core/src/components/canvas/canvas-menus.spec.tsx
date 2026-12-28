/**
 * @vitest-environment happy-dom
 */
import { CanvasService } from '@affine/core/modules/canvas';
import { GuardService } from '@affine/core/modules/permissions';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Framework, FrameworkRoot, LiveData } from '@toeverything/infra';
import { createElement, type ReactNode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('@affine/component', () => ({
  Menu: ({ children, items }: any) => (
    <>
      {children}
      {items}
    </>
  ),
  MenuItem: ({ children, disabled, onClick, onSelect }: any) => (
    <button disabled={disabled} onClick={onClick ?? onSelect}>
      {children}
    </button>
  ),
}));
vi.mock('@affine/i18n', () => ({
  useI18n: () => ({ 'com.affine.menu.rename': () => 'Rename' }),
}));
vi.mock('@affine/core/modules/canvas', () => ({ CanvasService: class {} }));
vi.mock('@affine/core/modules/permissions', () => ({ GuardService: class {} }));
vi.mock('../explorer/context', async () => {
  const { createContext } = await import('react');
  return { DocExplorerContext: createContext({}) };
});
vi.mock('../page-list/components/floating-toolbar', () => ({
  FloatingToolbar: {
    Button: ({ icon: _, ...props }: any) => <button {...props} />,
  },
}));

import { DocExplorerContext } from '../explorer/context';
import { CanvasMoveSelected } from './move-selected';
import { CanvasRenameContext, CanvasRenameMenuItem } from './rename-menu';

const folder = (id: string, name: string, children: unknown[] = []) => ({
  type: 'folder',
  id,
  name,
  children,
});

function setup(folders: unknown[] = [folder('work', 'Work')]) {
  const moveCanvases = vi.fn();
  const canRename$ = new LiveData(true);
  const framework = new Framework();
  framework
    .service(
      CanvasService,
      () =>
        ({
          tree$: new LiveData(folder('root', 'Canvas', folders)),
          moveCanvases,
        }) as never
    )
    .service(GuardService, () => ({ can$: () => canRename$ }) as never);
  const provider = framework.provider();
  const show = (ui: ReactNode) =>
    render(<FrameworkRoot framework={provider}>{ui}</FrameworkRoot>);
  return { moveCanvases, canRename$, show };
}

function showMove(docIds: string[], folders?: unknown[]) {
  const { moveCanvases, show } = setup(folders);
  const explorer = {
    selectMode$: new LiveData(true),
    selectedDocIds$: new LiveData(docIds),
  };
  show(
    createElement(
      DocExplorerContext.Provider,
      { value: explorer as never },
      <CanvasMoveSelected folderId="root" />
    )
  );
  return { moveCanvases, explorer };
}

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name });

afterEach(cleanup);

test('CA4 Rename asks the Canvas page for the new name', () => {
  const { show } = setup();
  const ask = vi.fn();
  show(
    <CanvasRenameContext.Provider value={ask}>
      <CanvasRenameMenuItem docId="sketch" />
    </CanvasRenameContext.Provider>
  );
  fireEvent.click(button('Rename'));
  expect(ask).toHaveBeenCalledExactlyOnceWith('sketch');
});

test('CA4 Rename is off without permission', () => {
  const { show, canRename$ } = setup();
  const ask = vi.fn();
  canRename$.next(false);
  show(
    <CanvasRenameContext.Provider value={ask}>
      <CanvasRenameMenuItem docId="sketch" />
    </CanvasRenameContext.Provider>
  );
  expect(button('Rename').disabled).toBe(true);
});

test('CA4 the menu of a doc outside the Canvas page has no Rename', () => {
  setup().show(<CanvasRenameMenuItem docId="page" />);
  expect(screen.queryByRole('button')).toBeNull();
});

test('CA8 moves the selected canvases and ends the selection', () => {
  const { moveCanvases, explorer } = showMove(['a', 'b']);
  expect(button('Top level').disabled).toBe(true);

  fireEvent.click(button('Work'));
  expect(moveCanvases).toHaveBeenCalledExactlyOnceWith(['a', 'b'], 'work');
  expect(explorer.selectMode$.value).toBe(false);
  expect(explorer.selectedDocIds$.value).toEqual([]);
});

test('CA8 no Move without a selection or without another folder', () => {
  showMove([]);
  expect(screen.queryByRole('button')).toBeNull();
  cleanup();
  showMove(['a'], []);
  expect(screen.queryByRole('button')).toBeNull();
});
