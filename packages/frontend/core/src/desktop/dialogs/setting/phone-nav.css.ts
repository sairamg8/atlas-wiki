import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

export const bar = style({
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  padding: '6px 56px 6px 4px',
  minHeight: 52,
  flexShrink: 0,
  borderBottom: `1px solid ${cssVarV2('layer/insideBorder/border')}`,
});
export const back = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 44,
  height: 44,
  flexShrink: 0,
  borderRadius: 8,
  color: cssVarV2('icon/primary'),
  background: 'transparent',
  border: 'none',
  cursor: 'pointer',
});
export const title = style({
  fontSize: cssVar('fontH6'),
  fontWeight: 600,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});
/** The content column (back bar + page) on phones. */
export const page = style({
  display: 'flex',
  flexDirection: 'column',
  width: '100%',
  height: '100%',
  minWidth: 0,
});
/** Desktop: the wrapper adds no box, so the modal layout is unchanged. */
export const contents = style({ display: 'contents' });
