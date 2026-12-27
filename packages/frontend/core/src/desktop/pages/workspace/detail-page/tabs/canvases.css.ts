import { style } from '@vanilla-extract/css';

export const root = style({
  padding: '8px 8px 16px',
});

export const actions = style({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '4px 4px 12px',
});

export const newCanvas = style({
  flex: 1,
});
