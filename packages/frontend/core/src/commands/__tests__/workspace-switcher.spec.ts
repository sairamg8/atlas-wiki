// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';

import { registerAffineNavigationCommands } from '../affine-navigation';
import { AffineCommandRegistry } from '../registry';

it('opens the sidebar for the workspace menu, which hangs on it', () => {
  const setOpen = vi.fn();
  const setWorkspaceSelectorOpen = vi.fn();
  const unregister = registerAffineNavigationCommands({
    t: new Proxy({}, { get: () => () => '' }),
    workbenchService: { workbench: { setWorkspaceSelectorOpen } },
    appSidebarService: { sidebar: { setOpen } },
  } as never);
  void AffineCommandRegistry.get('atlas:open-workspace-switcher')?.run();
  unregister();
  expect(setWorkspaceSelectorOpen).toHaveBeenCalledExactlyOnceWith(true);
  expect(setOpen).toHaveBeenCalledExactlyOnceWith(true);
});
