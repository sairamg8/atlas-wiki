import { cssVarV2 } from '@toeverything/theme/v2';
import { globalStyle, style } from '@vanilla-extract/css';

import { flameColor } from './colors.css';

const border = `1px solid ${cssVarV2.layer.insideBorder.border}`;

export const header = style({
  width: '100%',
  height: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
});
export const headerTitle = style({
  paddingLeft: 4,
  fontSize: 18,
  lineHeight: '26px',
  fontWeight: 600,
  color: cssVarV2.text.primary,
});

export const body = style({
  height: '100%',
  width: '100%',
  overflowY: 'auto',
  color: cssVarV2.text.primary,
  fontSize: 14,
  lineHeight: 1.4,
});
export const page = style({
  boxSizing: 'border-box',
  width: '100%',
  maxWidth: 1320,
  margin: '0 auto',
  padding: '16px clamp(12px, 2vw, 22px) 28px',
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
});
export const message = style({
  minHeight: '60%',
  padding: 24,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  textAlign: 'center',
  color: cssVarV2.text.secondary,
});

export const title = style({
  margin: 0,
  fontSize: 16,
  fontWeight: 700,
  color: cssVarV2.text.primary,
});
export const badge = style({
  padding: '2px 8px',
  borderRadius: 6,
  background: cssVarV2.layer.background.secondary,
  fontSize: 12,
  fontWeight: 600,
  whiteSpace: 'nowrap',
});
export const card = style({ border, borderRadius: 12, overflow: 'hidden' });

export const weekHeader = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '6px 8px',
  padding: '8px 0',
  selectors: {
    [`${card} > &`]: { padding: '10px 14px', borderBottom: border },
  },
});
export const weekSwitch = style({
  marginLeft: 'auto',
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  fontSize: 13,
  fontWeight: 500,
});

export const tableScroll = style({ overflowX: 'auto' });
export const table = style({
  width: '100%',
  minWidth: 700,
  borderCollapse: 'collapse',
  tableLayout: 'fixed',
  fontVariantNumeric: 'tabular-nums',
});
globalStyle(`${table} :is(th, td)`, {
  padding: '4px',
  borderBottom: border,
  textAlign: 'center',
  fontWeight: 500,
});
globalStyle(`${table} :is(thead, tfoot) :is(th, td)`, {
  padding: '8px 4px',
  fontSize: 12,
  color: cssVarV2.text.secondary,
});
globalStyle(`${table} tfoot :is(th, td)`, { borderBottom: 'none' });
export const nameColumn = style({ width: '27%' });
globalStyle(`${table} ${nameColumn}`, { paddingLeft: 14, textAlign: 'left' });
export const columnDay = style({
  display: 'inline-flex',
  flexDirection: 'column',
  alignItems: 'center',
  padding: '2px 10px',
  borderRadius: 6,
  selectors: {
    '&[data-today]': {
      color: cssVarV2.button.primary,
      background: `color-mix(in srgb, ${cssVarV2.button.primary} 10%, transparent)`,
    },
  },
});
export const habitLink = style({
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  color: 'inherit',
});
export const habitName = style({
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  selectors: { [`${habitLink}:hover &`]: { color: cssVarV2.button.primary } },
});
export const habitSchedule = style([
  {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    fontSize: 12,
    fontWeight: 400,
    color: cssVarV2.text.secondary,
  },
]);

export const streak = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
});
globalStyle(`${streak} > svg`, { color: flameColor });
globalStyle(`${streak}[data-none] > svg`, { color: cssVarV2.text.secondary });

export const year = style([
  card,
  { padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 },
]);
export const yearHeader = style({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
});
export const yearScroll = style({ overflowX: 'auto' });
export const yearGrid = style({
  minWidth: 700,
  display: 'grid',
  gridTemplateColumns: 'repeat(53, minmax(0, 1fr))',
  gap: 3,
});
export const yearDay = style({ aspectRatio: '1', borderRadius: 3 });
export const yearMonth = style({
  gridRow: 1,
  // The name is wider than its column.
  width: 0,
  whiteSpace: 'nowrap',
  fontSize: 11,
  color: cssVarV2.text.secondary,
});
export const yearLegend = style({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 4,
  fontSize: 11,
  color: cssVarV2.text.secondary,
});
globalStyle(`${yearLegend} > span`, { width: 11, height: 11, borderRadius: 3 });
