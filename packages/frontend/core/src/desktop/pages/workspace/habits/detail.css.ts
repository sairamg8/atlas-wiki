import { cssVarV2 } from '@toeverything/theme/v2';
import { globalStyle, style } from '@vanilla-extract/css';

import { flameColor } from './colors.css';

const border = `1px solid ${cssVarV2.layer.insideBorder.border}`;

export const root = style({
  boxSizing: 'border-box',
  width: '100%',
  maxWidth: 760,
  margin: '0 auto',
  padding: '12px 12px 28px',
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
});
export const header = style({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
});
export const back = style({
  flexShrink: 0,
  width: 36,
  height: 36,
  borderRadius: 6,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 24,
  color: cssVarV2.icon.primary,
  selectors: {
    '&:hover': { background: cssVarV2.layer.background.hoverOverlay },
  },
});
export const name = style({
  flex: 1,
  minWidth: 0,
  margin: 0,
  fontSize: 18,
  fontWeight: 600,
  overflowWrap: 'anywhere',
});
export const today = style({ display: 'flex', flexWrap: 'wrap', gap: 8 });

export const numbers = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: 8,
});
export const number = style({ padding: 12, border, borderRadius: 12 });
export const value = style({
  display: 'flex',
  alignItems: 'center',
  gap: 5,
  fontSize: 22,
  fontWeight: 700,
  fontVariantNumeric: 'tabular-nums',
});
export const flame = style({
  display: 'inline-flex',
  color: flameColor,
  selectors: { '&[data-none]': { color: cssVarV2.text.secondary } },
});
export const label = style({ fontSize: 12, color: cssVarV2.text.secondary });

export const card = style({
  border,
  borderRadius: 12,
  padding: '6px 10px 10px',
});
export const monthHeader = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '6px 4px',
});
export const monthName = style({ margin: 0, fontSize: 15, fontWeight: 700 });
export const month = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
  justifyItems: 'center',
  rowGap: 2,
});
export const weekday = style({
  paddingBottom: 4,
  fontSize: 11,
  fontWeight: 600,
  color: cssVarV2.text.secondary,
});

export const facts = style({ margin: 0, border, borderRadius: 12 });
export const fact = style({
  display: 'flex',
  gap: 16,
  padding: '12px',
  selectors: { '& + &': { borderTop: border } },
});
globalStyle(`${fact} > dt`, {
  flexShrink: 0,
  width: 72,
  color: cssVarV2.text.secondary,
});
globalStyle(`${fact} > dd`, {
  margin: 0,
  minWidth: 0,
  overflowWrap: 'anywhere',
  whiteSpace: 'pre-wrap',
});
