import { cssVarV2 } from '@toeverything/theme/v2';
import { globalStyle, style } from '@vanilla-extract/css';

export const container = style({
  display: 'flex',
  gap: 12,
  alignItems: 'center',
  fontSize: 18,
  lineHeight: '26px',
  fontWeight: 600,
  paddingLeft: 8,
  flexShrink: 0,
  '@media': {
    // Atlas: smaller tabs on phones.
    'screen and (max-width: 640px)': { gap: 4, fontSize: 14, paddingLeft: 0 },
  },
});

// Atlas: with a large system font the longest link is cut short; it used to
// push the last one out of the row.
globalStyle(`${container} > :nth-child(2)`, {
  '@media': {
    'screen and (max-width: 640px)': {
      minWidth: '3em',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    },
  },
});

export const item = style({
  color: cssVarV2.text.secondary,
  selectors: {
    '&[data-active="true"]': {
      color: cssVarV2.text.primary,
    },
  },
});
