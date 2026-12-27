/**
 * @vitest-environment happy-dom
 */
import { describe, expect, test, vi } from 'vitest';

function createWorkspacesService({
  existing = [],
  createWorkspace,
}: {
  existing?: Array<{ id: string; flavour: string }>;
  createWorkspace?: (
    flavour: string
  ) => Promise<{ id: string; flavour: string }>;
} = {}) {
  const workspaces = [...existing];
  const names: string[] = [];
  const initialize = vi.fn();
  const createMock = vi.fn(
    createWorkspace ??
      (async (flavour: string) => {
        const meta = { id: `workspace-${workspaces.length + 1}`, flavour };
        workspaces.push(meta);
        return meta;
      })
  );
  const create = vi.fn(
    async (
      flavour: string,
      setup: (docCollection: {
        meta: { initialize: () => void };
        doc: { getMap: () => { set: (key: string, value: string) => void } };
      }) => Promise<void>
    ) => {
      const meta = await createMock(flavour);
      await setup({
        meta: { initialize },
        doc: {
          getMap: () => ({
            set: (key: string, value: string) => {
              if (key === 'name') names.push(value);
            },
          }),
        },
      });
      return meta;
    }
  );
  const service = {
    list: {
      ['workspaces$']: {
        get value() {
          return workspaces;
        },
      },
    },
    create,
  };
  return { service, createMock, workspaces, names, initialize };
}

describe('createEmptyWorkspace', () => {
  test('creates an empty workspace with the given name', async () => {
    const { createEmptyWorkspace } = await import('../first-app-data');
    const { service, names, initialize } = createWorkspacesService();

    const res = await createEmptyWorkspace(service as never, 'local', 'Work');
    expect(res).toEqual({
      meta: { id: 'workspace-1', flavour: 'local' },
      defaultDocId: undefined,
    });
    expect(initialize).toHaveBeenCalledOnce();
    expect(names).toEqual(['Work']);
  });

  test('a blank name falls back to my-space', async () => {
    const { createEmptyWorkspace } = await import('../first-app-data');
    const { service, names } = createWorkspacesService();

    await createEmptyWorkspace(service as never, 'local', '   ');
    expect(names).toEqual(['my-space']);
  });
});

describe('createFirstAppData', () => {
  test('does not create when any workspace already exists', async () => {
    const { createFirstAppData } = await import('../first-app-data');
    const { service, createMock } = createWorkspacesService({
      existing: [{ id: 'existing-workspace', flavour: 'local' }],
    });

    expect(createFirstAppData(service as never, 'x')).toBeUndefined();
    expect(createMock).not.toHaveBeenCalled();
  });

  test('uses the typed name, default my-space', async () => {
    const { createFirstAppData } = await import('../first-app-data');
    const a = createWorkspacesService();
    await createFirstAppData(a.service as never, 'Team');
    expect(a.names).toEqual(['Team']);

    const b = createWorkspacesService();
    await createFirstAppData(b.service as never);
    expect(b.names).toEqual(['my-space']);
  });

  test('coalesces concurrent creation attempts', async () => {
    const { createFirstAppData } = await import('../first-app-data');
    let resolveCreate:
      | ((meta: { id: string; flavour: string }) => void)
      | undefined;
    const { service, createMock, workspaces } = createWorkspacesService({
      createWorkspace: flavour =>
        new Promise(resolve => {
          expect(flavour).toBe('local');
          resolveCreate = meta => {
            workspaces.push(meta);
            resolve(meta);
          };
        }),
    });

    const first = createFirstAppData(service as never, 'a');
    const second = createFirstAppData(service as never, 'a');
    await vi.waitFor(() => expect(resolveCreate).toBeDefined());
    resolveCreate?.({ id: 'workspace-1', flavour: 'local' });

    const expected = { meta: { id: 'workspace-1', flavour: 'local' } };
    await expect(Promise.all([first, second])).resolves.toEqual([
      expected,
      expected,
    ]);
    expect(createMock).toHaveBeenCalledOnce();
  });

  test('a failed creation can be retried', async () => {
    const { createFirstAppData } = await import('../first-app-data');
    const error = new Error('create failed');
    const { service, createMock } = createWorkspacesService({
      createWorkspace: async () => {
        throw error;
      },
    });

    await expect(createFirstAppData(service as never, 'a')).rejects.toThrow(
      error
    );
    await expect(createFirstAppData(service as never, 'a')).rejects.toThrow(
      error
    );
    expect(createMock).toHaveBeenCalledTimes(2);
  });
});
