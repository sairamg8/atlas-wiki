// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({
  back: () => {},
  minimizeApp: vi.fn(async () => {}),
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (_name: string, listener: () => void) => {
      app.back = listener;
    },
    minimizeApp: app.minimizeApp,
  },
}));

import { installBackButton } from './back-button';

beforeEach(() => {
  // happy-dom has no layout; a visible element has a client rect.
  vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([
    {},
  ] as unknown as DOMRectList);
  installBackButton();
});
afterEach(() => {
  vi.restoreAllMocks();
  app.minimizeApp.mockClear();
  document.body.innerHTML = '';
});

it('closes an open Todos dropdown, then leaves the app', () => {
  document.body.innerHTML = '<div class="popover-menu" role="menu"></div>';
  // As WorkspaceTabs does; the Desk dropdowns close on a click beside them.
  const close = () => document.querySelector('.popover-menu')?.remove();
  window.addEventListener('tessera:close-popovers', close, { once: true });

  app.back();
  expect(document.querySelector('.popover-menu')).toBeNull();
  expect(app.minimizeApp).not.toHaveBeenCalled();
  app.back();
  expect(app.minimizeApp).toHaveBeenCalledTimes(1);
});

it('closes a right panel that covers the page, but not one beside it', () => {
  document.body.innerHTML =
    '<div data-is-floating="true" data-open="true"><button data-testid="right-sidebar-close"></button></div>';
  const panel = document.querySelector<HTMLElement>('div')!;
  document.querySelector('button')!.addEventListener('click', () => {
    panel.dataset.open = 'false';
  });
  app.back();
  expect(panel.dataset.open).toBe('false');
  expect(app.minimizeApp).not.toHaveBeenCalled();
  app.back();
  expect(app.minimizeApp).toHaveBeenCalledTimes(1);

  Object.assign(panel.dataset, { open: 'true', isFloating: 'false' });
  app.back();
  expect(panel.dataset.open).toBe('true');
});

it('clicks beside a dropdown that only listens for that', () => {
  document.body.innerHTML = '<div class="popover-menu"></div>';
  const click = vi.fn();
  document.addEventListener('click', click, { once: true });
  app.back();
  expect(click).toHaveBeenCalled();
});

it('sends Escape to an open dialog, which closes or asks', () => {
  document.body.innerHTML = '<div role="dialog"><input /></div>';
  const input = document.querySelector('input')!;
  input.focus();
  const keys: string[] = [];
  input.addEventListener('keydown', e => keys.push(e.key));
  app.back();
  expect(keys).toEqual(['Escape']);
  expect(app.minimizeApp).not.toHaveBeenCalled();
});
