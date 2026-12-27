import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

const phone = 'screen and (max-width: 400px)';

export const displayIcon = style({
  display: 'none',
  '@media': { [phone]: { display: 'block', fontSize: 16 } },
});

export const displayLabel = style({
  '@media': { [phone]: { display: 'none' } },
});

export const displayMenuContainer = style({
  width: '280px',
});

export const subMenuSelectorContainer = style({
  display: 'flex',
  justifyContent: 'space-between',
});

export const subMenuSelectorSelected = style({
  color: cssVarV2('text/secondary'),
});
