import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { globalStyle, style } from '@vanilla-extract/css';

export const root = style({
  // Stay inside the Android shell's safe-area padding, including on rotation.
  height: '100%',
  minHeight: 0,
  display: 'flex',
  background: cssVarV2.layer.background.primary,
  color: cssVarV2.text.primary,
  '@media': {
    'screen and (max-width: 640px)': { flexDirection: 'column' },
  },
});

export const sidebar = style({
  width: 248,
  boxSizing: 'border-box',
  overflowY: 'auto',
  flexShrink: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  padding: '12px 8px',
  background: cssVarV2.layer.background.secondary,
  borderRight: `1px solid ${cssVarV2.layer.insideBorder.border}`,
  '@media': {
    'screen and (max-width: 640px)': {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '8px 12px',
      borderRight: 'none',
      borderBottom: `1px solid ${cssVarV2.layer.insideBorder.border}`,
    },
  },
});

export const createButton = style({
  justifyContent: 'flex-start',
  marginBottom: 8,
  '@media': {
    'screen and (max-width: 640px)': { marginBottom: 0, minHeight: 44 },
  },
});

export const navItem = style({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  height: 30,
  padding: '0 8px',
  borderRadius: 4,
  border: 'none',
  background: 'transparent',
  color: cssVarV2.text.primary,
  fontSize: cssVar('fontSm'),
  textAlign: 'left',
  cursor: 'pointer',
  '@media': {
    'screen and (max-width: 640px)': {
      height: 44,
      selectors: { '&[aria-disabled="true"]': { display: 'none' } },
    },
  },
  selectors: {
    '&:hover:not([aria-disabled="true"])': {
      background: cssVarV2.layer.background.hoverOverlay,
    },
    '&[aria-disabled="true"]': { opacity: 0.45, cursor: 'not-allowed' },
    '&[aria-current="page"]': {
      background: cssVarV2.layer.background.hoverOverlay,
    },
  },
});

export const navIcon = style({
  fontSize: 20,
  display: 'flex',
  color: cssVarV2.icon.primary,
});

export const main = style({
  flex: 1,
  minHeight: 0,
  minWidth: 0,
  overflowY: 'auto',
  display: 'flex',
  padding: 24,
  '@media': {
    'screen and (max-height: 420px)': { padding: '10px 20px' },
  },
});

export const card = style({
  width: '100%',
  margin: 'auto',
  flexShrink: 0,
  overflowWrap: 'anywhere',
  maxWidth: 420,
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  '@media': {
    'screen and (max-height: 420px)': { gap: 8 },
  },
});

globalStyle(`${card} button`, {
  '@media': {
    'screen and (max-width: 640px)': { minHeight: 44 },
  },
});

export const title = style({
  fontSize: cssVar('fontH5'),
  fontWeight: 600,
});

export const hint = style({
  fontSize: cssVar('fontSm'),
  color: cssVarV2.text.secondary,
  lineHeight: 1.5,
});

export const input = style({
  fontSize: 15,
  lineHeight: '24px',
  padding: '8px 10px',
  borderRadius: 6,
  color: cssVarV2.text.primary,
  border: `1px solid ${cssVarV2.layer.insideBorder.blackBorder}`,
});

export const actions = style({
  display: 'flex',
  gap: 8,
  flexWrap: 'wrap',
});

export const error = style({
  fontSize: cssVar('fontSm'),
  color: cssVarV2('status/error'),
  wordBreak: 'break-word',
});
