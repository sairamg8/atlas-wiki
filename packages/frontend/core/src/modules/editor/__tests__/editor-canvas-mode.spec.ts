/**
 * @vitest-environment happy-dom
 */

import type { DocMode } from '@blocksuite/affine/model';
import { createIdentifier, Framework, LiveData } from '@toeverything/infra';
import { createPath } from 'history';
import { describe, expect, test } from 'vitest';

import { View } from '../../workbench/entities/view';
import { ViewScope } from '../../workbench/scopes/view';
import { Editor } from '../entities/editor';
import { EditorScope } from '../scopes/editor';

/** An editor for `/doc`, in a view that keeps the browser URL in step. */
function setup({
  isCanvas,
  url = '/doc',
  primaryMode,
}: {
  isCanvas: boolean;
  url?: string;
  primaryMode?: DocMode;
}) {
  const isCanvas$ = new LiveData(isCanvas);
  const FakeDoc = createIdentifier<object>('FakeDoc');
  const FakeWorkspace = createIdentifier<object>('FakeWorkspace');
  const framework = new Framework();
  framework
    .impl(FakeDoc, {
      doc: {
        id: 'doc',
        record: { isCanvas$ },
        getPrimaryMode: () => primaryMode,
      },
    })
    .impl(FakeWorkspace, { workspace: { openOptions: {} } })
    .entity(Editor, [FakeDoc as never, FakeWorkspace as never])
    .entity(View)
    .scope(EditorScope);
  framework.scope(ViewScope);
  const provider = framework.provider();
  const editor = provider.createEntity(Editor);
  const view = provider.createEntity(View, { id: 'v', defaultLocation: url });
  // Same order as the app: the page follows the view's URL before the browser
  // does, so a URL replaced from the page's side must not be overtaken.
  view.location$.subscribe(() => {});
  window.history.replaceState(null, '', url);
  view.history.listen(({ action, location }) => {
    const path = createPath(location);
    if (action === 'REPLACE') window.history.replaceState(null, '', path);
    else window.history.pushState(null, '', path);
  });

  const open = () => editor.bindWorkbenchView(view);
  /** The view's URL, checked against the one in the browser. */
  const shownUrl = () => {
    const { pathname, search } = view.history.location;
    const params = Object.fromEntries(new URLSearchParams(search));
    expect(
      Object.fromEntries(new URLSearchParams(window.location.search))
    ).toEqual(params);
    expect(window.location.pathname).toBe(pathname);
    return { pathname, ...params };
  };
  return { editor, view, isCanvas$, open, shownUrl };
}

const nextTick = () => new Promise(resolve => setTimeout(resolve));

describe('editor mode of a canvas', () => {
  test('refuses page mode', () => {
    const { editor } = setup({ isCanvas: true });
    expect(editor.mode$.value).toBe('edgeless');

    editor.setMode('page');
    expect(editor.mode$.value).toBe('edgeless');
    editor.toggleMode();
    expect(editor.mode$.value).toBe('edgeless');
  });

  test('leaves other docs alone', async () => {
    const { editor, view, open, shownUrl } = setup({
      isCanvas: false,
      url: '/doc?mode=page',
    });
    open();
    editor.toggleMode();
    expect(editor.mode$.value).toBe('edgeless');
    expect(shownUrl()).toEqual({ pathname: '/doc', mode: 'edgeless' });
    editor.setMode('page');
    expect(shownUrl()).toEqual({ pathname: '/doc', mode: 'page' });

    view.push('/doc?mode=page&blockIds=b1');
    await nextTick();
    expect(editor.mode$.value).toBe('page');
    expect(shownUrl()).toMatchObject({ mode: 'page', blockIds: 'b1' });
  });

  test('opens a page mode link in edgeless and corrects the URL', async () => {
    const { editor, view, open, shownUrl } = setup({
      isCanvas: true,
      url: '/doc?mode=page&blockIds=b1,b2',
      primaryMode: 'edgeless',
    });
    open();
    expect(editor.mode$.value).toBe('edgeless');
    expect(editor.selector$.value).toEqual({ blockIds: ['b1', 'b2'] });
    await nextTick();
    expect(shownUrl()).toEqual({
      pathname: '/doc',
      mode: 'edgeless',
      blockIds: 'b1,b2',
    });
    expect(view.history.entries).toHaveLength(1);
  });

  test('keeps a clean URL clean', async () => {
    const { editor, view, open } = setup({
      isCanvas: true,
      primaryMode: 'edgeless',
    });
    open();
    await nextTick();
    expect(editor.mode$.value).toBe('edgeless');
    expect(view.history.location.search).toBe('');
  });

  test('switches when the canvas flag syncs in late', async () => {
    const { editor, isCanvas$, open, shownUrl } = setup({
      isCanvas: false,
      url: '/doc?mode=page',
    });
    const seen: DocMode[] = [];
    editor.mode$.subscribe(mode => seen.push(mode));
    open();
    expect(editor.mode$.value).toBe('page');

    isCanvas$.next(true);
    isCanvas$.next(true);
    expect(seen).toEqual(['page', 'edgeless']);
    await nextTick();
    expect(shownUrl()).toEqual({ pathname: '/doc', mode: 'edgeless' });
  });

  test('corrects a page mode link followed inside the open canvas', async () => {
    const { editor, view, open, shownUrl } = setup({
      isCanvas: true,
      primaryMode: 'edgeless',
    });
    open();
    view.push('/doc?mode=page&blockIds=b1&refreshKey=r1');
    expect(editor.mode$.value).toBe('edgeless');
    await nextTick();
    expect(shownUrl()).toEqual({
      pathname: '/doc',
      mode: 'edgeless',
      blockIds: 'b1',
      refreshKey: 'r1',
    });
    expect(editor.selector$.value).toEqual({
      blockIds: ['b1'],
      refreshKey: 'r1',
    });
    expect(view.history.entries).toHaveLength(2);
  });

  test('corrects the URL when the window keeps an older one', async () => {
    // Electron: a tab's window URL does not follow its views, and
    // updateQueryString skips a change that the window's URL already shows.
    const { editor, view, open } = setup({
      isCanvas: true,
      url: '/doc?mode=page',
    });
    window.history.replaceState(null, '', '/other?mode=edgeless');
    open();
    await nextTick();
    expect(editor.mode$.value).toBe('edgeless');
    expect(view.history.location.search).toBe('?mode=edgeless');
  });

  test('does not touch the URL of the next doc', async () => {
    const { view, open, shownUrl } = setup({
      isCanvas: true,
      primaryMode: 'edgeless',
    });
    const unbind = open();
    view.push('/page-doc?mode=page');
    await nextTick();
    expect(shownUrl()).toEqual({ pathname: '/page-doc', mode: 'page' });
    unbind();
  });

  test('stops following the view once unbound', async () => {
    const { editor, view, isCanvas$, open } = setup({
      isCanvas: true,
      primaryMode: 'edgeless',
    });
    const unbind = open();
    view.push('/doc?mode=page');
    unbind();
    isCanvas$.next(false);
    isCanvas$.next(true);
    await nextTick();
    expect(view.history.location.search).toBe('?mode=page');
    expect(editor.workbenchView).toBeNull();
  });
});
