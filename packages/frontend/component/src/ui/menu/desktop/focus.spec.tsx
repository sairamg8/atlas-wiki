// @vitest-environment happy-dom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';

import { DesktopMenuItem } from './item';
import { DesktopMenu } from './root';

afterEach(cleanup);

const frame = () => act(() => new Promise(done => setTimeout(done, 30)));

/** `forceMount` keeps the closed menu on the screen, as its fading out does. */
function show(forceMount?: true) {
  render(
    <>
      <input data-testid="title" />
      <DesktopMenu
        noPortal
        rootOptions={{ defaultOpen: true }}
        contentOptions={{ forceMount }}
        items={
          <DesktopMenuItem onSelect={() => screen.getByTestId('title').focus()}>
            New page
          </DesktopMenuItem>
        }
      >
        <button>More</button>
      </DesktopMenu>
    </>
  );
  return screen.getByRole('menuitem');
}

test('a menu that fades out leaves the cursor in the new page', async () => {
  const item = show(true);
  fireEvent.click(item);
  await frame();
  expect(item.closest<HTMLElement>('[role=menu]')?.dataset.state).toBe(
    'closed'
  );
  expect(document.activeElement).toBe(screen.getByTestId('title'));
  fireEvent.pointerMove(item, { pointerType: 'mouse' });
  fireEvent.pointerLeave(item, { pointerType: 'mouse' });
  expect(document.activeElement).toBe(screen.getByTestId('title'));
});

test('a closed menu does not take the cursor back to its button', async () => {
  fireEvent.click(show());
  await frame();
  expect(screen.queryByRole('menu')).toBeNull();
  expect(document.activeElement).toBe(screen.getByTestId('title'));
});

test('Escape goes back to the button of the menu', async () => {
  fireEvent.keyDown(show(), { key: 'Escape' });
  await frame();
  expect(screen.queryByRole('menu')).toBeNull();
  expect(document.activeElement).toBe(screen.getByText('More'));
});
