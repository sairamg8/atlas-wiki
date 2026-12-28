import { cssVar } from '@toeverything/theme';
import { cssVarV2 } from '@toeverything/theme/v2';
import { style, styleVariants } from '@vanilla-extract/css';

// "AFFiNE updates" panel (upstream.tsx).

export const actions = style({
  display: 'flex',
  gap: 8,
  alignItems: 'center',
  flexShrink: 0,
});

export const versions = style({
  maxHeight: 320,
  overflowY: 'auto',
});

export const statusLine = style({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  minWidth: 0,
});

export const dot = style({
  width: 8,
  height: 8,
  borderRadius: '50%',
  flexShrink: 0,
});

export const dotColor = styleVariants({
  running: { background: cssVarV2('button/primary') },
  ok: { background: cssVarV2('status/success') },
  neutral: { background: cssVarV2('text/tertiary') },
  failed: { background: cssVarV2('status/error') },
});

export const textColor = styleVariants({
  running: { color: cssVarV2('button/primary') },
  ok: { color: cssVarV2('text/secondary') },
  neutral: { color: cssVarV2('text/secondary') },
  failed: { color: cssVarV2('status/error') },
});

export const steps = style({
  listStyle: 'none',
  margin: '8px 0 0',
  padding: 0,
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
  gap: '2px 12px',
  fontSize: cssVar('fontXs'),
});

export const muted = style({
  opacity: 0.7,
});

export const problems = style({
  margin: '6px 0 0',
  paddingLeft: 18,
  fontSize: cssVar('fontXs'),
  wordBreak: 'break-all',
});

export const historyToggle = style({
  marginTop: 8,
  padding: 0,
  border: 'none',
  background: 'none',
  cursor: 'pointer',
  color: cssVarV2('text/secondary'),
  fontSize: cssVar('fontXs'),
  textDecoration: 'underline',
});

export const history = style({
  listStyle: 'none',
  margin: '6px 0 0',
  padding: 0,
  display: 'grid',
  gap: 2,
  fontSize: cssVar('fontXs'),
  color: cssVarV2('text/secondary'),
});
