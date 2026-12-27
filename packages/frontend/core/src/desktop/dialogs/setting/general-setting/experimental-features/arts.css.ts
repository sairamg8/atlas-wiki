import { globalStyle, style } from '@vanilla-extract/css';
export const root = style({
  display: 'flex',
  justifyContent: 'center',
});

globalStyle(`${root} > svg`, {
  maxWidth: '100%',
  height: 'auto',
});
