import { cssVarV2 } from '@toeverything/theme/v2';
import { createVar, globalStyle, style } from '@vanilla-extract/css';

import { doneColor, onDoneColor } from './colors.css';
import { focus } from './habit-form.css';

const border = `1px solid ${cssVarV2.layer.insideBorder.border}`;

export const root = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
});
export const days = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
  gap: 2,
});
export const day = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 5,
  padding: '6px 0 7px',
  border: 'none',
  borderRadius: 10,
  background: 'transparent',
  color: cssVarV2.text.secondary,
  fontFamily: 'inherit',
  fontSize: 11,
  fontWeight: 600,
  cursor: 'pointer',
  selectors: {
    '&[aria-pressed="true"]': {
      background: `color-mix(in srgb, ${cssVarV2.button.primary} 10%, transparent)`,
      color: cssVarV2.button.primary,
    },
    '&:disabled': { cursor: 'default' },
    '&:focus-visible': focus,
  },
});

/** Percentage of the day that is done. */
export const share = createVar();
export const ring = style({
  width: 34,
  height: 34,
  borderRadius: '50%',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: `conic-gradient(${doneColor} ${share}, ${cssVarV2.layer.insideBorder.border} 0)`,
});
export const date = style({
  width: 28,
  height: 28,
  borderRadius: '50%',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: cssVarV2.layer.background.primary,
  color: cssVarV2.text.primary,
  fontSize: 13,
  selectors: {
    [`${day}:disabled &`]: { color: cssVarV2.text.secondary },
  },
});

export const group = style({ border, borderRadius: 12, overflow: 'hidden' });
export const groupTitle = style({
  margin: 0,
  padding: '8px 12px',
  display: 'flex',
  justifyContent: 'space-between',
  fontSize: 13,
  fontWeight: 700,
});
globalStyle(`${groupTitle} > span`, {
  fontWeight: 600,
  color: cssVarV2.text.secondary,
});
export const row = style({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  minHeight: 60,
  boxSizing: 'border-box',
  padding: '6px 12px 6px 4px',
  borderTop: border,
});
export const tick = style({
  flexShrink: 0,
  width: 48,
  height: 48,
  padding: 0,
  border: 'none',
  borderRadius: 10,
  background: 'transparent',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  selectors: { '&:focus-visible': focus },
});
globalStyle(`${tick} > span`, {
  boxSizing: 'border-box',
  width: 26,
  height: 26,
  borderRadius: '50%',
  border: `2px solid ${cssVarV2.button.primary}`,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 16,
});
globalStyle(`${tick} > span[data-done]`, {
  borderColor: doneColor,
  background: doneColor,
  color: onDoneColor,
});
export const link = style({
  flex: 1,
  minWidth: 0,
  minHeight: 48,
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  color: 'inherit',
});
export const name = style({
  fontSize: 15,
  fontWeight: 500,
  overflowWrap: 'anywhere',
});
export const about = style({ fontSize: 12, color: cssVarV2.text.secondary });
export const free = style({
  margin: 0,
  padding: '0 4px',
  fontSize: 13,
  color: cssVarV2.text.secondary,
  overflowWrap: 'anywhere',
});
