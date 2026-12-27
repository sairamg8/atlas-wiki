import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

import { doneColor, onDoneColor } from './colors.css';

const box = style({
  width: 44,
  height: 44,
  padding: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  verticalAlign: 'middle',
});
export const still = style([box]);
export const button = style([
  box,
  {
    border: 'none',
    borderRadius: 8,
    background: 'transparent',
    cursor: 'pointer',
    selectors: {
      '&:hover': { background: cssVarV2.layer.background.hoverOverlay },
      '&:focus-visible': {
        outline: `2px solid ${cssVarV2.button.primary}`,
        outlineOffset: -2,
      },
    },
  },
]);

export const mark = style({
  boxSizing: 'border-box',
  minWidth: 24,
  height: 24,
  borderRadius: 12,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: 14,
  color: cssVarV2.text.secondary,
  selectors: {
    '&[data-state="done"]': { background: doneColor, color: onDoneColor },
    '&[data-state="open"]': {
      border: `2px solid ${cssVarV2.button.primary}`,
    },
    '&[data-state="part"]': {
      padding: '0 5px',
      border: `2px solid ${doneColor}`,
      color: cssVarV2.text.primary,
      fontSize: 11,
      fontWeight: 600,
      fontVariantNumeric: 'tabular-nums',
    },
    '&[data-state="missed"]': {
      background: cssVarV2.layer.background.secondary,
      fontSize: 12,
    },
    '&[data-state="later"]': {
      border: `1px solid ${cssVarV2.layer.insideBorder.border}`,
    },
    '&[data-state="none"]:not([data-number])': {
      minWidth: 8,
      height: 2,
      background: cssVarV2.layer.insideBorder.border,
    },
    '&[data-number]': {
      width: 34,
      height: 34,
      padding: 0,
      borderRadius: '50%',
      fontSize: 14,
      fontWeight: 400,
    },
    '&[data-number][data-state="later"]': { border: 'none' },
    '&[data-number][data-state="missed"]': { textDecoration: 'line-through' },
    '&[data-number][data-today]': { fontWeight: 700 },
  },
});
