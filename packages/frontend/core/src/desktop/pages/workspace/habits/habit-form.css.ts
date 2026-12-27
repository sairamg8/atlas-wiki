import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

const border = `1px solid ${cssVarV2.layer.insideBorder.border}`;
export const focus = {
  outline: `2px solid ${cssVarV2.button.primary}`,
  outlineOffset: -1,
};

export const form = style({
  // The dialog stays inside the window; the fields scroll.
  maxHeight: 'calc(100dvh - 120px)',
  overflowY: 'auto',
  margin: '0 -8px',
  padding: '4px 8px',
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  fontSize: 14,
  lineHeight: 1.4,
  color: cssVarV2.text.primary,
});
export const field = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
});
export const labels = style({
  display: 'flex',
  justifyContent: 'space-between',
  marginBottom: 8,
  fontSize: 13,
  color: cssVarV2.text.secondary,
});
export const label = style({
  fontSize: 13,
  fontWeight: 600,
  color: cssVarV2.text.primary,
});
export const input = style({
  boxSizing: 'border-box',
  width: '100%',
  padding: '10px 12px',
  border,
  borderRadius: 8,
  background: 'transparent',
  color: 'inherit',
  fontFamily: 'inherit',
  // Smaller text makes phones zoom in.
  fontSize: 16,
  resize: 'none',
  selectors: { '&:focus-visible': focus },
});

export const days = style({
  display: 'grid',
  gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
  gap: 6,
});
export const day = style({
  height: 44,
  padding: 0,
  border,
  borderRadius: 8,
  background: 'transparent',
  color: cssVarV2.text.secondary,
  fontFamily: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  selectors: {
    '&[aria-pressed="true"]': {
      borderColor: cssVarV2.button.primary,
      background: `color-mix(in srgb, ${cssVarV2.button.primary} 10%, transparent)`,
      color: cssVarV2.text.primary,
    },
    '&:focus-visible': focus,
  },
});

export const times = style({ display: 'flex', flexWrap: 'wrap', gap: 8 });
export const time = style({
  height: 44,
  boxSizing: 'border-box',
  paddingRight: 8,
  border,
  borderRadius: 8,
  display: 'inline-flex',
  alignItems: 'center',
});
export const timeInput = style({
  height: '100%',
  padding: '0 8px 0 12px',
  border: 'none',
  borderRadius: 8,
  background: 'transparent',
  color: 'inherit',
  colorScheme: 'light',
  fontFamily: 'inherit',
  fontSize: 16,
  fontWeight: 600,
  selectors: {
    '[data-theme="dark"] &': { colorScheme: 'dark' },
    '&:focus-visible': focus,
  },
});
export const addTime = style({
  height: 44,
  padding: '0 14px',
  border: `1px dashed ${cssVarV2.text.secondary}`,
  borderRadius: 8,
  background: 'transparent',
  color: 'inherit',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  fontFamily: 'inherit',
  fontSize: 14,
  fontWeight: 500,
  cursor: 'pointer',
  selectors: { '&:focus-visible': focus },
});

export const choices = style({ border, borderRadius: 12 });
export const choice = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 10,
  minHeight: 52,
  padding: '0 8px 0 12px',
  selectors: { '& + &': { borderTop: border } },
});
export const select = style({
  height: 40,
  minWidth: 0,
  padding: '0 8px',
  border,
  borderRadius: 6,
  background: cssVarV2.layer.background.primary,
  color: 'inherit',
  fontFamily: 'inherit',
  fontSize: 14,
  fontWeight: 500,
  selectors: { '&:focus-visible': focus },
});

export const summary = style({
  margin: 0,
  padding: '10px 12px',
  borderRadius: 8,
  background: `color-mix(in srgb, ${cssVarV2.button.primary} 10%, transparent)`,
  fontSize: 13,
});
export const buttons = style({
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 10,
});
