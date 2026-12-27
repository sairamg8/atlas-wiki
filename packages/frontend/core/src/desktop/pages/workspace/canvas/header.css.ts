import { cssVarV2 } from '@toeverything/theme/v2';
import { globalStyle, style } from '@vanilla-extract/css';

// The header's own width decides, not the window's: the sidebar and split
// views can leave it narrow on a wide screen.
const container = 'canvas-header';
const narrow = `${container} (width <= 560px)`;
const phone = `${container} (width <= 400px)`;

export const root = style({
  width: '100%',
  height: '100%',
  containerName: container,
  containerType: 'inline-size',
});

export const header = style({
  height: '100%',
  display: 'flex',
  alignItems: 'center',
  gap: 16,
  '@container': { [narrow]: { gap: 4 } },
});

export const breadcrumb = style({
  flex: 1,
  minWidth: 0,
  display: 'flex',
  alignItems: 'center',
  paddingLeft: 4,
  fontSize: 18,
  lineHeight: '26px',
  fontWeight: 600,
  color: cssVarV2.text.secondary,
  '@container': { [narrow]: { paddingLeft: 0, fontSize: 14 } },
});

const name = style({
  minWidth: 0,
  padding: '0 4px',
  borderRadius: 4,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const openFolder = style([name, { color: cssVarV2.text.primary }]);

export const ancestor = style([
  name,
  {
    color: 'inherit',
    selectors: {
      '&:hover': { color: cssVarV2.text.primary },
      '&:focus-visible': {
        outline: `1px solid ${cssVarV2.layer.insideBorder.primaryBorder}`,
        outlineOffset: -1,
      },
      '&[data-dragged-over="true"]': {
        color: cssVarV2.text.primary,
        backgroundColor: cssVarV2.layer.background.hoverOverlay,
        boxShadow: `inset 0 0 0 1px ${cssVarV2.layer.insideBorder.primaryBorder}`,
      },
    },
  },
]);

/** An ancestor with the "/" after it. */
export const step = style({
  display: 'flex',
  alignItems: 'center',
  // Long names above the open folder give way first.
  flexShrink: 3,
  minWidth: 0,
  selectors: { '&:first-child': { flexShrink: 0 } },
});

export const separator = style({
  flexShrink: 0,
  color: cssVarV2.text.tertiary,
});

/** The folders between the first and the open one: on phones in a menu. */
export const middleStep = style({
  '@container': { [phone]: { display: 'none' } },
});
export const middleMenu = style({
  display: 'none',
  '@container': { [phone]: { display: 'flex' } },
});

export const actions = style({
  flexShrink: 0,
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  '@container': { [narrow]: { gap: 4 } },
});

export const viewToggle = style({
  '@container': { [phone]: { display: 'none' } },
});

/** Buttons show only their icon when there is no room for the label. */
export const actionLabel = style({
  '@container': { [narrow]: { display: 'none' } },
});
globalStyle(`${actions} > button`, {
  '@container': { [narrow]: { paddingLeft: 6, paddingRight: 6 } },
});
