import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

export const postfix = style({
  display: 'flex',
  alignItems: 'center',
  gap: 2,
});

export const clock = style({
  fontSize: 12,
  fontVariantNumeric: 'tabular-nums',
  fontWeight: 600,
  color: cssVarV2('text/primary'),
  selectors: {
    '&[data-overtime="true"], &[data-time-up="true"]': {
      color: cssVarV2('status/error'),
    },
    '&[data-running="false"]': {
      opacity: 0.6,
    },
  },
});
