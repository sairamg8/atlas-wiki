import { cardViewRoot } from '@affine/core/components/explorer/docs-view/doc-list-item.css';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

const ring = `inset 0 0 0 1px ${cssVarV2.layer.insideBorder.primaryBorder}`;

/** A folder something is dragged over; stronger than the card's own shadow. */
export const dropTarget = style({
  selectors: {
    '&&[data-dragged-over="true"]': {
      backgroundColor: cssVarV2.layer.background.hoverOverlay,
      boxShadow: ring,
    },
  },
});

/** Turns the doc card (a column) into a low card: link, then options. */
export const card = style({
  selectors: {
    '&&': { flexDirection: 'row', alignItems: 'center' },
  },
});

/** Covers the whole row or card, so every part of it opens the folder. */
export const link = style({
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  flex: 1,
  minWidth: 0,
  height: '100%',
  '::after': {
    content: '""',
    position: 'absolute',
    inset: 0,
    borderRadius: 4,
  },
  selectors: {
    [`${cardViewRoot} &::after`]: { borderRadius: 12 },
    '&:focus-visible': { outline: 'none' },
    '&:focus-visible::after': { boxShadow: ring },
  },
});

export const listText = style({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
});

export const cardText = style({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
});

export const count = style({ flexShrink: 0 });

/** Above the link, which covers the whole row. */
export const options = style({ zIndex: 1 });
