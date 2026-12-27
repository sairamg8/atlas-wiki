import { cssVarV2 } from '@toeverything/theme/v2';
import { style } from '@vanilla-extract/css';

// The header's own width decides: panels can leave it narrow on a wide screen.
const narrow = 'detail-page-header (width <= 560px)';
/** Split views: no room for more than the title. */
const tiny = 'detail-page-header (width <= 220px)';

export const root = style({
  display: 'flex',
  alignItems: 'center',
  minWidth: 0,
  // Long folder names give way before the canvas title does.
  flexShrink: 3,
  // The title brings its own padding, so the header's full gap is too much.
  marginRight: -8,
  '@container': {
    [narrow]: { flexShrink: 1 },
    [tiny]: { display: 'none' },
  },
  color: cssVarV2.text.secondary,
  selectors: {
    // "Canvas /" and the start of the folder name.
    '&:has(> :nth-child(2))': {
      minWidth: 120,
      '@container': { [narrow]: { minWidth: 48 } },
    },
  },
});

/** A folder with the "/" after it. */
export const step = style({
  display: 'flex',
  alignItems: 'center',
  minWidth: 0,
  selectors: {
    '&:first-child:not(:last-child)': { flexShrink: 0 },
    '&:not(:last-child)': {
      '@container': { [narrow]: { display: 'none' } },
    },
  },
});

export const link = style({
  minWidth: 0,
  padding: '0 4px',
  borderRadius: 4,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  color: 'inherit',
  selectors: {
    '&:hover': { color: cssVarV2.text.primary },
    '&:focus-visible': {
      outline: `1px solid ${cssVarV2.layer.insideBorder.primaryBorder}`,
      outlineOffset: -1,
    },
  },
});

export const separator = style({
  flexShrink: 0,
  color: cssVarV2.text.tertiary,
});

/** Without room for the label it is an icon, close to the other buttons. */
export const panelButton = style({
  '@container': {
    [narrow]: {
      flexShrink: 0,
      marginLeft: -20,
      paddingLeft: 6,
      paddingRight: 6,
    },
  },
});
export const panelButtonLabel = style({
  '@container': { [narrow]: { display: 'none' } },
});
