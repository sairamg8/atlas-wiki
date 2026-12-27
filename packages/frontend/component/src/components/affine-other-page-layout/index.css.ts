import { cssVar } from '@toeverything/theme';
import { style } from '@vanilla-extract/css';
export const root = style({
  height: '100%',
  width: '100%',
  display: 'flex',
  flexDirection: 'column',
  fontSize: cssVar('fontBase'),
  position: 'relative',
  backgroundColor: cssVar('backgroundPrimaryColor'),
  backgroundSize: 'cover',
});
export const draggableHeader = style({
  height: '52px',
  width: '100%',
  position: 'fixed',
  ['WebkitAppRegion' as string]: 'drag',
});
