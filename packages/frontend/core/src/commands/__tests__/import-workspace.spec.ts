import { afterEach, expect, test, vi } from 'vitest';

import { registerAffineCreationCommands } from '../affine-creation';
import { AffineCommandRegistry } from '../registry';

let unregister = () => {};
afterEach(() => unregister());

/** Runs "Import workspace" from the command palette; the dialog ends with `payload`. */
function runImport(payload?: { workspace: { id: string } }) {
  const openWorkspace = vi.fn();
  unregister = registerAffineCreationCommands({
    t: new Proxy({}, { get: (_, key) => () => key }),
    pageHelper: {},
    createCanvas: vi.fn(),
    globalDialogService: {
      open: (_type: string, _props: unknown, done?: (p: unknown) => void) =>
        done?.(payload),
    },
    openWorkspace,
  } as unknown as Parameters<typeof registerAffineCreationCommands>[0]);
  void AffineCommandRegistry.get('affine:import-workspace')?.run();
  return openWorkspace;
}

test('an imported workspace opens', () => {
  expect(runImport({ workspace: { id: 'ws-new' } })).toHaveBeenCalledWith(
    'ws-new'
  );
});

test('a cancelled import opens nothing', () => {
  expect(runImport()).not.toHaveBeenCalled();
});
