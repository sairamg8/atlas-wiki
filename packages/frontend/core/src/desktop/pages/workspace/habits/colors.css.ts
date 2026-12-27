import { createVar, style } from '@vanilla-extract/css';

export const doneColor = createVar();
export const onDoneColor = createVar();
export const flameColor = createVar();

/** Green and amber of Todos (atlas-theme palettes). */
export const colors = style({
  vars: {
    [doneColor]: '#047857',
    [onDoneColor]: '#ffffff',
    [flameColor]: '#d97706',
  },
  selectors: {
    '[data-theme="dark"] &': {
      vars: {
        [doneColor]: '#4fbf93',
        [onDoneColor]: '#141414',
        [flameColor]: '#eba94a',
      },
    },
  },
});
