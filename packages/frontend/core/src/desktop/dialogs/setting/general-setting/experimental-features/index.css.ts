import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';
export const promptRoot = style({
  width: '100%',
  minHeight: 'calc(var(--setting-modal-height) - 124px)',
  display: 'flex',
  flexDirection: 'column',
});
export const promptTitle = style({
  fontSize: cssVar('fontH4'),
  fontWeight: '600',
  marginBottom: 'clamp(16px, 5vh, 48px)',
});
export const promptArt = style({
  marginBottom: 'clamp(16px, 7vh, 68px)',
});
export const promptWarning = style({
  backgroundColor: cssVar('backgroundTertiaryColor'),
  fontSize: cssVar('fontXs'),
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'center',
  gap: 14,
  padding: 10,
  borderRadius: 8,
});
export const promptWarningTitle = style({
  color: cssVarV2('text/highlight/fg/red'),
  fontWeight: 600,
});
export const spacer = style({
  flexGrow: 1,
  minHeight: 12,
});
export const promptDisclaimer = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  marginBottom: 32,
  gap: 4,
});

export const settingsContainer = style({
  display: 'flex',
  flexDirection: 'column',
  gap: 24,
});

export const promptDisclaimerConfirm = style({
  display: 'flex',
  justifyContent: 'center',
});
export const switchRow = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  width: '100%',
});
export const subHeader = style({
  fontWeight: '600',
  color: cssVar('textSecondaryColor'),
  marginBottom: 8,
});

export const rowContainer = style({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 10,
});
export const description = style({
  color: cssVar('textSecondaryColor'),
  fontSize: cssVar('fontXs'),
  // 2 lines
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  width: '100%',
});
export const feedback = style({
  width: '100%',
  display: 'flex',
  alignItems: 'center',
  fontSize: cssVar('fontXs'),
  color: cssVar('textSecondaryColor'),
  gap: 8,
});

export const arrowRightIcon = style({
  marginLeft: 'auto',
  marginRight: 0,
});
