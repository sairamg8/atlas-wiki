import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { globalStyle, style } from '@vanilla-extract/css';
export const settingHeader = style({
  borderBottom: `1px solid ${cssVar('borderColor')}`,
  paddingBottom: '16px',
  marginBottom: '24px',
  whiteSpace: 'pre-wrap',
});
globalStyle(`${settingHeader} .title`, {
  fontSize: cssVar('fontBase'),
  fontWeight: 600,
  lineHeight: '24px',
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  position: 'relative',
});
globalStyle(`${settingHeader} .subtitle`, {
  paddingTop: '4px',
  paddingBottom: '8px',
  fontSize: cssVar('fontXs'),
  lineHeight: '20px',
  color: cssVar('textSecondaryColor'),
});
export const wrapper = style({
  borderBottom: `1px solid ${cssVar('borderColor')}`,
  paddingBottom: '24px',
  marginBottom: '24px',
  selectors: {
    '&:last-of-type': {
      borderBottom: 'none',
      paddingBottom: '0',
      marginBottom: '0',
    },
  },
});
export const wrapperDisabled = style({
  opacity: 0.5,
  pointerEvents: 'none',
});
globalStyle(`${wrapper} .title`, {
  fontSize: cssVar('fontSm'),
  fontWeight: 600,
  lineHeight: '18px',
  color: cssVar('textSecondaryColor'),
  marginBottom: '16px',
});
export const settingRow = style({
  marginBottom: '25px',
  color: cssVar('textPrimaryColor'),
  borderRadius: '8px',
  selectors: {
    '&.two-col': {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    '&:last-of-type': {
      marginBottom: '0',
    },
    '&.disabled': {
      position: 'relative',
    },
    '&.disabled::after': {
      content: '',
      position: 'absolute',
      left: 0,
      top: 0,
      width: '100%',
      height: '100%',
      backgroundColor: 'rgba(255,255,255,0.5)',
    },
  },
});
globalStyle(`${settingRow} .left-col`, {
  flex: 1,
  maxWidth: '100%',
});
globalStyle(`${settingRow}.two-col .left-col`, {
  flexShrink: 0,
  maxWidth: '80%',
});
globalStyle(`${settingRow} .name`, {
  marginBottom: '2px',
  fontSize: cssVar('fontSm'),
  fontWeight: 600,
});
globalStyle(`${settingRow} .desc`, {
  fontSize: cssVar('fontXs'),
  color: cssVar('textSecondaryColor'),
});
globalStyle(`${settingRow} .right-col`, {
  display: 'flex',
  justifyContent: 'flex-end',
  paddingLeft: '15px',
  flexShrink: 0,
});

// Atlas: on phones a two-column row stacks: text first, control below.
globalStyle(`${settingRow}.two-col`, {
  '@media': {
    'screen and (max-width: 640px)': {
      flexDirection: 'column',
      alignItems: 'stretch',
      gap: '8px',
    },
  },
});
globalStyle(`${settingRow}.two-col .left-col`, {
  '@media': { 'screen and (max-width: 640px)': { maxWidth: '100%' } },
});
globalStyle(`${settingRow} .right-col`, {
  '@media': {
    'screen and (max-width: 640px)': {
      paddingLeft: 0,
      justifyContent: 'flex-start',
      flexShrink: 1,
      maxWidth: '100%',
      flexWrap: 'wrap',
    },
  },
});

export const settingHeaderBeta = style({
  fontSize: cssVar('fontXs'),
  background: cssVarV2('chip/label/blue'),
  padding: '0 8px',
  borderRadius: '4px',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  height: 20,
});
