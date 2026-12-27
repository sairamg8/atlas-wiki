import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

export const root = style({
  height: '100%',
  width: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 32,
  padding: 24,
});

export const quote = style({
  maxWidth: 560,
  margin: 0,
  textAlign: 'center',
  cursor: 'pointer',
  userSelect: 'none',
});

export const text = style({
  margin: 0,
  fontFamily: cssVar('fontSerifFamily'),
  fontSize: 26,
  lineHeight: 1.4,
  color: cssVarV2.text.primary,
});

export const author = style({
  marginTop: 12,
  fontSize: cssVar('fontSm'),
  color: cssVarV2.text.secondary,
});

export const actions = style({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: 8,
});
