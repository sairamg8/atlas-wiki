import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

export const section = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  padding: '8px 24px 12px',
  borderBottom: `0.5px solid ${cssVarV2.layer.insideBorder.border}`,
  containerName: 'trashed-folders',
  containerType: 'inline-size',
  // The docs below scroll by themselves, so the folders do too.
  flexShrink: 0,
  maxHeight: '50%',
  overflowY: 'auto',
  selectors: { '&:only-child': { maxHeight: '100%' } },
});

export const heading = style({
  fontSize: cssVar('fontXs'),
  fontWeight: 500,
  color: cssVarV2.text.secondary,
  padding: '4px 0',
});

export const folder = style({
  display: 'flex',
  flexDirection: 'column',
});

export const row = style({
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  minWidth: 0,
});

const itemBase = style({
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  minWidth: 0,
  height: 30,
  padding: '0 6px',
  borderRadius: 4,
  fontSize: cssVar('fontSm'),
  color: cssVarV2.text.primary,
  background: 'transparent',
  cursor: 'pointer',
  textAlign: 'left',
  selectors: {
    '&:hover': { background: cssVarV2.layer.background.hoverOverlay },
  },
});

export const toggle = style([itemBase, { flex: 1 }]);

export const doc = style([itemBase, { width: '100%', paddingLeft: 26 }]);

export const icon = style({
  flexShrink: 0,
  fontSize: 16,
  color: cssVarV2.icon.primary,
});

export const name = style({
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const meta = style({
  marginLeft: 8,
  flexShrink: 0,
  fontSize: cssVar('fontXs'),
  color: cssVarV2.text.tertiary,
});

/** On a phone the name of the folder needs this room. */
export const date = style({
  '@container': {
    'trashed-folders (width <= 480px)': { display: 'none' },
  },
});

export const children = style({
  display: 'flex',
  flexDirection: 'column',
  paddingLeft: 18,
});

export const empty = style({
  paddingLeft: 44,
  height: 28,
  lineHeight: '28px',
  fontSize: cssVar('fontXs'),
  color: cssVarV2.text.tertiary,
});
