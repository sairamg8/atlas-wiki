import { cssVarV2 } from '@toeverything/theme/v2';
import { globalStyle } from '@vanilla-extract/css';

/**
 * Atlas: Android draws edge to edge (MainActivity enableEdgeToEdge) and
 * Capacitor's SystemBars plugin publishes the status/navigation bar sizes as
 * --safe-area-inset-* (insetsHandling: 'css'). The desktop UI knows nothing
 * of them, so the page is padded here and the bars show the page background.
 */
const inset = (side: 'top' | 'right' | 'bottom' | 'left') =>
  `var(--safe-area-inset-${side}, env(safe-area-inset-${side}, 0px))`;

// Padding sits on <html>: modals lock scrolling with
// body[data-scroll-locked] { padding: 0 }, which would drop it from <body>.
globalStyle('html', {
  boxSizing: 'border-box',
  height: '100dvh',
  background: cssVarV2('layer/background/secondary'),
  paddingTop: inset('top'),
  paddingRight: inset('right'),
  paddingBottom: inset('bottom'),
  paddingLeft: inset('left'),
});

globalStyle('body', {
  boxSizing: 'border-box',
  height: '100%',
});

// Modals are position: fixed, so the <html> padding does not reach them:
// keep their content between the status bar and the gesture bar.
// The selector is the fixed wrapper around each modal's dialog element.
globalStyle(
  'html > body modal-transition-container div:has(> [role="dialog"]), ' +
    'html > body .atlas-scope-tessera .atlas-focus-portal :is(.modal-backdrop, .android-sheet-backdrop)',
  {
    top: inset('top'),
    right: inset('right'),
    bottom: inset('bottom'),
    left: inset('left'),
  }
);

// The desktop app shell (#app > div, core app-container appStyle) is
// 100dvh tall; under the status-bar padding that runs 1 inset past the
// screen bottom. Fill #app instead.
globalStyle('#app > div', {
  height: '100%',
});

// The workbench already ends above the system bar. Some WebViews report
// zero, so reserve the missing clearance in both the nav and its offsets.
globalStyle('.atlas-scope-tessera', {
  vars: {
    '--android-nav-padding': `max(5px, calc(16px - ${inset('bottom')}))`,
  },
});

// Edgeless canvas: lift the bottom toolbar 16px off the gesture bar (same
// 0-inset WebView issue), and stack the zoom pill above it. Upstream puts
// the zoom pill bottom-left at 20px, where it covers the toolbar's left
// end on a phone-width screen.
globalStyle('edgeless-toolbar-widget', {
  bottom: `max(${inset('bottom')}, 16px) !important`,
});
globalStyle('affine-edgeless-zoom-toolbar-widget', {
  bottom: `calc(max(${inset('bottom')}, 16px) + 88px) !important`,
});
