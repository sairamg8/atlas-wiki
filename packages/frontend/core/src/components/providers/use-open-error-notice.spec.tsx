/** @vitest-environment happy-dom */
import type { Workspace } from '@affine/core/modules/workspace';
import { act, render } from '@testing-library/react';
import { BehaviorSubject } from 'rxjs';
import { expect, it, vi } from 'vitest';

const notify = vi.hoisted(() => ({
  error: vi.fn(() => 'notice'),
  dismiss: vi.fn(),
}));
vi.mock('@affine/component', () => ({ notify }));

import { useOpenErrorNotice } from './use-open-error-notice';

const Notice = ({ workspace }: { workspace: Workspace }) => {
  useOpenErrorNotice(workspace);
  return null;
};

it('says why a workspace does not open, and what to do about newer data', () => {
  const openError$ = new BehaviorSubject<string | null>(null);
  render(
    <Notice workspace={{ engine: { openError$ } } as unknown as Workspace} />
  );
  expect(notify.error).not.toHaveBeenCalled();
  const said = (error: string) => {
    act(() => openError$.next(error));
    return notify.error.mock.lastCall as unknown as [{ message: string }];
  };

  expect(said('unable to open database file')[0].message).toBe(
    'It tries again on its own. (unable to open database file)'
  );
  for (const newer of [
    'The requested version (3) is less than the existing version (4).',
    'Migrate Error: migration 6 was previously applied but is missing in the resolved migrations',
  ]) {
    const { message } = said(newer)[0];
    expect(message).toContain('A newer version of Atlas Wiki saved it.');
    expect(message).toContain(newer);
  }

  act(() => openError$.next(null));
  expect(notify.dismiss).toHaveBeenCalledTimes(3);
  expect(notify.error).toHaveBeenCalledTimes(3);
});
