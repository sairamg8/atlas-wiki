import { cssVarV2 } from '@toeverything/theme/v2';
import { globalStyle, style } from '@vanilla-extract/css';

// The room for the header, not the window: a docked sidebar takes 248 px of it.
const narrow = 'view-header (max-width: 500px)';

export const header = style({
  width: '100%',
  height: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  '@container': {
    // Keep both halves of the new-document button reachable on phones.
    [narrow]: {
      gap: 4,
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 1fr) auto',
    },
  },
});

globalStyle(`${header} > :first-child`, {
  '@container': {
    [narrow]: {
      overflowX: 'auto',
      scrollbarWidth: 'none',
      whiteSpace: 'nowrap',
    },
  },
  '@media': {
    'screen and (max-width: 400px)': { fontSize: 13 },
  },
});

export const actions = style({
  display: 'flex',
  alignItems: 'center',
  gap: 16,
  flexShrink: 0,
  '@container': { [narrow]: { gap: 4 } },
});

export const viewToggle = style({
  backgroundColor: 'transparent',
});
export const viewToggleItem = style({
  padding: 0,
  fontSize: 16,
  width: 24,
  color: cssVarV2.icon.primary,
  selectors: {
    '&[data-state=checked]': {
      color: cssVarV2.icon.primary,
    },
  },
});

export const newPageButtonLabel = style({
  fontSize: '12px',
  color: cssVarV2.text.primary,
  fontWeight: 500,
  // Atlas: phones show "+" in place of "New doc".
  '@container': { [narrow]: { fontSize: 0 } },
});
globalStyle(`${newPageButtonLabel}::before`, {
  '@container': { [narrow]: { content: '"+"', fontSize: 16 } },
});

// Atlas: phones keep the list view only; the grid/list toggle (first action)
// does not fit beside the tabs, Display and New doc.
globalStyle(`${actions} > :first-child`, {
  '@container': { [narrow]: { display: 'none' } },
});
globalStyle(`${actions} > button`, {
  '@container': { [narrow]: { paddingLeft: 6, paddingRight: 6 } },
});
