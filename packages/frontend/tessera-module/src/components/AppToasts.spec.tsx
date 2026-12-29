// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';

import { AppToasts } from './AppToasts';

it('a message can be closed before its time is up', async () => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  const onAction = vi.fn();
  const dismissToast = vi.fn();
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <AppToasts
        toast={{ message: 'Reminder: Report', actionLabel: 'Snooze', onAction }}
        dismissToast={dismissToast}
        remoteCompletionNotice={null}
        setRemoteCompletionNotice={vi.fn()}
        openItemInZen={vi.fn()}
      />
    )
  );
  const close = host.querySelector<HTMLElement>('[aria-label="Close message"]');
  await act(async () => close?.click());
  expect(dismissToast).toHaveBeenCalledOnce();
  expect(onAction).not.toHaveBeenCalled();
  await act(async () => root.unmount());
});

it('TO25 the message of an action stays: "Auto-start cancelled"', async () => {
  function Todos() {
    const [toast, setToast] = useState<any>({
      message: 'Next: Report',
      actionLabel: 'Cancel',
      onAction: () => setToast({ message: 'Auto-start cancelled' }),
    });
    return (
      <AppToasts
        toast={toast}
        dismissToast={() => setToast(null)}
        remoteCompletionNotice={null}
        setRemoteCompletionNotice={vi.fn()}
        openItemInZen={vi.fn()}
      />
    );
  }
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () => root.render(<Todos />));
  await act(async () => host.querySelector('button')!.click());
  expect(host.textContent).toContain('Auto-start cancelled');
  await act(async () => root.unmount());
});
