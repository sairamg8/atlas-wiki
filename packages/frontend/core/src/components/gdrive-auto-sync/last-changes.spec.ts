// @vitest-environment happy-dom
import type { GDriveAccount } from '@affine/core/modules/gdrive-account';
import type { WorkspacesService } from '@affine/core/modules/workspace';
import { renderHook } from '@testing-library/react';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('./config', () => ({ currentWorkspaceId: () => 'open' }));

import { useSendLastChanges } from './last-changes';

const settled = () => new Promise(resolve => setTimeout(resolve));
let close: () => Promise<void>;
const off = vi.fn();
const dispose = vi.fn();
const sendTodos = vi.fn(async () => {});
let synced: () => void;
let state$: BehaviorSubject<{
  syncRetrying: boolean;
  syncErrorMessage: string | null;
}>;
let files$: BehaviorSubject<{ uploading: number }>;

function setup(signedIn = true, isOnline = true) {
  const api = {
    onClosing: (send: () => Promise<void>) => {
      close = send;
      return off;
    },
  } as unknown as GDriveAccount;
  const service = {
    list: { workspaces$: { value: [{ id: 'other' }, { id: 'open' }] } },
    open: vi.fn(() => ({
      dispose,
      workspace: {
        engine: {
          doc: {
            state$,
            waitForSynced: (_doc: undefined, stop: AbortSignal) =>
              new Promise<void>((resolve, reject) => {
                synced = resolve;
                stop.addEventListener('abort', () => reject(stop.reason));
                if (stop.aborted) reject(stop.reason);
              }),
          },
          blob: { state$: files$ },
        },
      },
    })),
  };
  const hook = renderHook(
    props =>
      useSendLastChanges(
        api,
        props.signedIn,
        isOnline,
        service as unknown as WorkspacesService,
        sendTodos
      ),
    { initialProps: { signedIn } }
  );
  return { hook, service };
}

beforeEach(() => {
  vi.clearAllMocks();
  close = undefined as never;
  state$ = new BehaviorSubject({
    syncRetrying: false as boolean,
    syncErrorMessage: null as string | null,
  });
  files$ = new BehaviorSubject({ uploading: 1 });
});

test('closing waits for the todos, the docs and the files of the open workspace', async () => {
  const { service } = setup();
  const done = vi.fn();
  void close().then(done);
  await settled();
  expect(sendTodos).toHaveBeenCalledOnce();
  expect(service.open).toHaveBeenCalledWith({ metadata: { id: 'open' } });
  synced();
  await settled();
  expect(done).not.toHaveBeenCalled();
  files$.next({ uploading: 0 });
  await settled();
  expect(done).toHaveBeenCalledOnce();
  expect(dispose).toHaveBeenCalledOnce();
});

test('closing does not wait for a Drive that cannot be reached', async () => {
  files$.next({ uploading: 0 });
  setup();
  const closing = close();
  state$.next({ syncRetrying: true, syncErrorMessage: null });
  await closing;
  expect(dispose).toHaveBeenCalledOnce();
});

test('nothing is sent offline, and nobody is asked after signing out', async () => {
  const { hook, service } = setup(true, false);
  await close();
  expect(sendTodos).not.toHaveBeenCalled();
  expect(service.open).not.toHaveBeenCalled();
  hook.rerender({ signedIn: false });
  expect(off).toHaveBeenCalledOnce();
});
