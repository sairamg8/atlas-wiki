import { expect, test, vi } from 'vitest';

import { registerAffineNavigationCommands } from './affine-navigation';
import { AffineCommandRegistry, PreconditionStrategy } from './registry';

test('the search opens every place of the sidebar', async () => {
  const open = vi.fn();
  const unregister = registerAffineNavigationCommands({
    t: new Proxy({}, { get: (_, key) => () => String(key) }),
    workbenchService: { workbench: { open } },
  } as never);
  const commands = AffineCommandRegistry.getAll().filter(
    command => command.preconditionStrategy !== PreconditionStrategy.Never
  );
  for (const name of ['Todos', 'Habits', 'Canvas', 'Journals'])
    await commands.find(({ label }) => label.title === `Go to ${name}`)?.run();
  unregister();
  expect(open.mock.calls.flat()).toEqual([
    '/todos',
    '/habits',
    '/canvas',
    '/journals',
  ]);
});
