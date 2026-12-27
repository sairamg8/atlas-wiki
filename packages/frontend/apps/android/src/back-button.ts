import { App } from '@capacitor/app';

/**
 * Atlas: the Android back gesture for the desktop UI.
 *
 * The desktop UI has no back handler of its own: without one Capacitor
 * closes the app, so back from Settings quit instead of closing Settings.
 * Order:
 *  1. an open editor sheet menu closes (blocksuite <mobile-menu>, used by
 *     the edgeless toolbar on touch screens), then an open Todos dropdown,
 *     then an open dialog, menu or popover (Radix layers close on Escape);
 *  2. an open floating sidebar (phones) closes, then a right panel that
 *     covers the page;
 *  3. let Todos confirm unsaved edits before navigating back;
 *  4. on the first page the app goes to the background, as Android apps do.
 */

const OPEN_LAYER =
  '[role="dialog"], [role="alertdialog"], [role="menu"], ' +
  '[data-radix-popper-content-wrapper], .atlas-select-menu';

// Inactive workbench tabs can still contain a mounted editor.
const isVisible = (selector: string): boolean =>
  Array.from(document.querySelectorAll(selector)).some(
    el =>
      el.getClientRects().length && !el.closest('[inert], [aria-hidden="true"]')
  );

// The Todos dropdowns ignore Escape; they close on this event or on a click
// beside them.
const closeTodosDropdown = (): boolean => {
  if (!isVisible('.popover-menu')) {
    return false;
  }
  window.dispatchEvent(new Event('tessera:close-popovers'));
  document.body.click();
  return true;
};

const closeLayer = (selector: string): boolean => {
  if (!isVisible(selector)) {
    return false;
  }
  const target = document.activeElement ?? document.body;
  target.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      keyCode: 27,
      bubbles: true,
      cancelable: true,
    })
  );
  return true;
};

// blocksuite's full-screen touch menu ignores Escape; its "Done" button
// calls onClose(), which closes the whole menu (or its title's handler).
const closeMobileMenu = (): boolean => {
  const menus = Array.from(
    document.querySelectorAll<HTMLElement & { onClose?: () => void }>(
      'mobile-menu'
    )
  ).filter(
    el =>
      el.getClientRects().length && !el.closest('[inert], [aria-hidden="true"]')
  );
  const top = menus[menus.length - 1];
  if (!top?.onClose) {
    return false;
  }
  top.onClose();
  return true;
};

const closeFloatingSidebar = (): boolean => {
  const open = document.querySelector(
    '[data-testid="app-sidebar-wrapper"][data-is-floating="true"][data-open="true"]'
  );
  // Tapping the dim mask beside the sidebar is the sidebar's own close path.
  const mask = document.querySelector<HTMLElement>(
    '[data-testid="app-sidebar-float-mask"]'
  );
  if (!open || !mask) {
    return false;
  }
  mask.click();
  return true;
};

const closeRightPanel = (): boolean => {
  const selector =
    '[data-is-floating="true"][data-open="true"] [data-testid="right-sidebar-close"]';
  if (!isVisible(selector)) {
    return false;
  }
  document.querySelector<HTMLElement>(selector)?.click();
  return true;
};

// The WebView's own canGoBack stays false after router pushState; React
// Router keeps the entry index in history.state.idx instead.
const routerCanGoBack = (): boolean => {
  const state = window.history.state as { idx?: number } | null;
  return (state?.idx ?? 0) > 0;
};

export function installBackButton() {
  App.addListener('backButton', () => {
    const tesseraBack = (
      window as unknown as { __atlasHandleTesseraBack?: () => boolean }
    ).__atlasHandleTesseraBack;
    if (
      closeMobileMenu() ||
      closeTodosDropdown() ||
      closeLayer(OPEN_LAYER) ||
      closeFloatingSidebar() ||
      closeRightPanel() ||
      tesseraBack?.() ||
      closeLayer('.app-root.is-android-ui .zen-sheet')
    ) {
      return;
    }
    if (routerCanGoBack()) {
      window.history.back();
      return;
    }
    App.minimizeApp().catch(console.error);
  }).catch(console.error);
}
