import { style } from '@vanilla-extract/css';

// Sonner positions bottom cards relative to the bottom inset. While a dialog
// is open, keep the warning above its form and leave the footer clickable.
export const saveWarning = style({
  overflowWrap: 'anywhere',
  selectors: {
    'body:has([role="dialog"]) &[data-sonner-toast][data-y-position="bottom"]':
      {
        bottom: 'auto',
        top: 'calc(var(--offset-bottom) - 100dvh + max(8px, env(safe-area-inset-top)))',
        maxHeight: '25dvh',
        overflowY: 'auto',
        '@media': {
          '(max-width: 600px)': {
            top: 'calc(var(--mobile-offset-bottom) - 100dvh + max(8px, env(safe-area-inset-top)))',
          },
        },
      },
  },
});
