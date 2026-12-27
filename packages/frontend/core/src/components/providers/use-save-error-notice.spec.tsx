/** @vitest-environment happy-dom */
import { act, render } from '@testing-library/react';
import { Framework, FrameworkRoot, type Identifier } from '@toeverything/infra';
import { BehaviorSubject } from 'rxjs';
import { afterEach, expect, it, vi } from 'vitest';

const notify = vi.hoisted(() => ({
  error: vi.fn(() => 'notice'),
  dismiss: vi.fn(),
}));
vi.mock('@affine/component', () => ({ notify }));
vi.mock('@affine/core/modules/workspace', async () => {
  const { createIdentifier } = await import('@toeverything/infra');
  return { WorkspaceService: createIdentifier('WorkspaceService') };
});

import { WorkspaceService } from '@affine/core/modules/workspace';

import {
  SAVE_ERROR_NOTICE_AFTER_MS,
  useSaveErrorNotice,
} from './use-save-error-notice';

afterEach(() => vi.useRealTimers());

const Notice = () => {
  useSaveErrorNotice();
  return null;
};

it('warns while edits cannot be saved and stops once they are', () => {
  vi.useFakeTimers();
  const state$ = new BehaviorSubject({ saveError: null as string | null });
  const saveError$ = new BehaviorSubject<string | null>(null);
  const framework = new Framework();
  framework.impl(WorkspaceService as unknown as Identifier<object>, {
    workspace: { engine: { doc: { state$ }, blob: { saveError$ } } },
  });
  render(
    <FrameworkRoot framework={framework.provider()}>
      <Notice />
    </FrameworkRoot>
  );
  const say = (saveError: string | null, ms: number) => {
    act(() => {
      state$.next({ saveError });
    });
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };

  // The first retry already worked.
  say('database is locked', SAVE_ERROR_NOTICE_AFTER_MS / 2);
  say(null, SAVE_ERROR_NOTICE_AFTER_MS);
  expect(notify.error).not.toHaveBeenCalled();

  say('database or disk is full', SAVE_ERROR_NOTICE_AFTER_MS);
  expect(notify.error).toHaveBeenCalledWith(
    expect.objectContaining({
      message: expect.stringContaining('database or disk is full'),
    }),
    { duration: Infinity, className: expect.any(String) }
  );
  expect(notify.dismiss).not.toHaveBeenCalled();
  say(null, 0);
  expect(notify.dismiss).toHaveBeenCalledWith('notice');

  // A picture that cannot be stored counts as well.
  act(() => saveError$.next('The storage of this device is full'));
  act(() => {
    vi.advanceTimersByTime(SAVE_ERROR_NOTICE_AFTER_MS);
  });
  expect(notify.error).toHaveBeenLastCalledWith(
    expect.objectContaining({
      message: expect.stringContaining('The storage of this device is full'),
    }),
    { duration: Infinity, className: expect.any(String) }
  );
});
