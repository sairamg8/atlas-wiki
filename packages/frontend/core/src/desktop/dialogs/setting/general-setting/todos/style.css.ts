import { globalStyle, style } from '@vanilla-extract/css';

/** Tessera's own page colours, from its tokens scoped to this root. */
export const scope = style({
  marginTop: 16,
  borderRadius: 12,
  backgroundColor: 'var(--atlas-shell-bg)',
  color: 'var(--atlas-shell-fg)',
});

/*
 * Tessera's `html, body` rule is rewritten onto `.atlas-scope-tessera`
 * (height: 100%, overflow: hidden, overscroll-behavior: none), and its
 * `.scroll-view` is a full-height scroller. Inside the settings dialog that
 * made a nested scroll container that never overflowed and, with
 * overscroll-behavior: none, stopped the wheel / touch scroll from reaching
 * the dialog's own scroller: the Todos tab could not scroll on a short
 * window or on Android. Let the content take its natural height instead.
 * Selectors repeat the scope class to outrank the scoped Tessera rules.
 */
globalStyle(`.${scope}.atlas-scope-tessera.atlas-scope-tessera`, {
  height: 'auto',
  overflow: 'visible',
  overscrollBehavior: 'auto',
});

globalStyle(`.${scope}.atlas-scope-tessera .scroll-view.settings-scroll-host`, {
  height: 'auto',
  overflow: 'visible',
  paddingBottom: 16,
});
