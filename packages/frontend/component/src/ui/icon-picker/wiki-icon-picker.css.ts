import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

export const container = style({
  width: 248,
  maxWidth: '100%',
  padding: 8,
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
});

export const header = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  paddingLeft: 4,
  borderBottom: `0.5px solid ${cssVarV2.layer.insideBorder.border}`,
  paddingBottom: 4,
});

export const title = style({
  fontSize: 12,
  fontWeight: 500,
  color: cssVarV2.text.secondary,
});

export const grid = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(6, 1fr)',
  gap: 4,
});

export const item = style({
  width: 36,
  height: 36,
  fontSize: 24,
});
