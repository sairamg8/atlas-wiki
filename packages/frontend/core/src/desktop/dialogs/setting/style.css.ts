import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';
export const wrapper = style({
  height: '100%',
  padding: '40px 15px 20px 15px',
  display: 'flex',
  selectors: {
    '[data-phone] &': { padding: '16px 12px 24px' },
  },
});

/** Settings modal box; full screen on phones (Atlas: Android desktop UI). */
export const settingModal = style({
  maxHeight: '85vh',
  maxWidth: 'calc(100dvw - 100px)',
  selectors: {
    '&[data-phone]': {
      width: '100%',
      height: '100%',
      maxHeight: '100%',
      maxWidth: '100%',
      borderRadius: 0,
    },
  },
});
// Atlas: on phones the close button is a visible round button.
export const settingClose = style({
  selectors: {
    [`${settingModal}[data-phone] &`]: {
      width: 44,
      height: 44,
      top: '6px !important',
      insetInlineEnd: '6px !important',
      borderRadius: '50%',
      backgroundColor: cssVarV2('layer/background/tertiary'),
      border: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
      color: cssVarV2('icon/primary'),
      boxShadow: cssVar('shadow1'),
    },
  },
});
export const centerContainer = style({
  width: '100%',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  height: 'fit-content',
});
export const content = style({
  position: 'relative',
  width: '100%',
  marginBottom: '24px',
  minHeight: 'calc(var(--setting-modal-height) - 124px)',
  maxWidth: '560px',
});
export const suggestionLink = style({
  fontSize: cssVar('fontSm'),
  color: cssVar('textPrimaryColor'),
  display: 'flex',
  alignItems: 'start',
  lineHeight: '22px',
  gap: '12px',
});
export const suggestionLinkIcon = style({
  color: cssVar('iconColor'),
  marginRight: '12px',
  display: 'flex',
  margin: '3px 0',
});
export const footer = style({
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  paddingBottom: '20px',
  gap: '4px',
  fontSize: cssVar('fontXs'),
  flexWrap: 'wrap',
  maxWidth: '560px',
});

export const link = style({
  color: cssVar('linkColor'),
  cursor: 'pointer',
});

export const centeredLoading = style({
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  height: '100%',
  width: '100%',
});
