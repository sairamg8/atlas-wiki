// @vitest-environment happy-dom
import { createIdentifier, Framework, LiveData } from '@toeverything/infra';
import { afterEach, expect, it, vi } from 'vitest';

import { WORKBENCH_HOME_PATH } from '../constants';
import { DesktopStateSynchronizer } from './desktop-state-synchronizer';

afterEach(() => vi.unstubAllGlobals());

/** Ctrl+W in a window whose only tab shows a doc. */
async function closeOnlyTab(pinned: boolean) {
  vi.stubGlobal('BUILD_CONFIG', { ...BUILD_CONFIG, isElectron: true });
  const view = {
    id: 'view',
    location$: new LiveData({ pathname: '/doc-1', search: '', hash: '' }),
    title$: new LiveData('Doc'),
    icon$: new LiveData('page'),
  };
  const workbench = {
    views$: new LiveData([view]),
    activeView$: new LiveData(view),
    activeViewIndex$: new LiveData(0),
    basename$: new LiveData('/'),
    open: vi.fn(),
  };
  let ctrlW = () => {};
  const unsubscribe = () => {};
  const events = {
    onTabAction: () => unsubscribe,
    onToggleRightSidebar: () => unsubscribe,
    onTabGoToRequest: () => unsubscribe,
    onCloseView: (fn: () => void) => {
      ctrlW = fn;
      return unsubscribe;
    },
  };
  const ui = {
    updateWorkbenchMeta: async () => {},
    isActiveTab: async () => true,
    getTabsStatus: async () => [{ id: 'tab-1', pinned }],
    handleHideApp: vi.fn(async () => {}),
  };
  const [Workbench, Api, Peek] = ['workbench', 'api', 'peek'].map(name =>
    createIdentifier<object>(name)
  );
  const framework = new Framework();
  framework
    .impl(Workbench, { workbench })
    .impl(Api, {
      appInfo: { viewId: 'tab-1' },
      events: { ui: events },
      handler: { ui },
    })
    .impl(Peek, { peekView: { show$: new LiveData(null) } })
    .service(DesktopStateSynchronizer, [
      Workbench as never,
      Api as never,
      Peek as never,
    ]);
  framework.provider().get(DesktopStateSynchronizer);
  ctrlW();
  await vi.waitFor(() =>
    expect(
      workbench.open.mock.calls.length + ui.handleHideApp.mock.calls.length
    ).toBe(1)
  );
  return { workbench, ui };
}

it('keeps the doc of a pinned tab and hides the window', async () => {
  const { workbench, ui } = await closeOnlyTab(true);
  expect(workbench.open).not.toHaveBeenCalled();
  expect(ui.handleHideApp).toHaveBeenCalledTimes(1);
});

it('shows Home when the last tab is not pinned', async () => {
  const { workbench } = await closeOnlyTab(false);
  expect(workbench.open).toHaveBeenCalledWith(WORKBENCH_HOME_PATH);
});
