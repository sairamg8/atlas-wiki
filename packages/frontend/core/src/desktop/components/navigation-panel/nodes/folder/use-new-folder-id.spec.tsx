/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { useNewFolderId } from './use-new-folder-id';

test('the name of a new folder is asked for once, not when the folder is restored', () => {
  const none: { id: string }[] = [];
  const one = [{ id: 'a' }];
  /** What each render was given: the folders, and the one that asks for a name. */
  const render = vi.fn();
  const { result, rerender } = renderHook(
    folders => {
      const state = useNewFolderId(folders);
      render(folders, state[0]);
      return state;
    },
    { initialProps: none }
  );

  act(() => result.current[1]('a'));
  rerender(one);
  expect(render).toHaveBeenCalledWith(one, 'a');

  rerender(none);
  render.mockClear();
  rerender(one);
  expect(render).toHaveBeenCalledWith(one, null);
  expect(render).not.toHaveBeenCalledWith(one, 'a');
});
