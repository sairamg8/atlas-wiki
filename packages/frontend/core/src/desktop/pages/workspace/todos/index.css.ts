import { style } from '@vanilla-extract/css';

/** The Tessera Todos screen fills the view and scrolls on its own. */
export const root = style({
  position: 'relative',
  height: '100%',
  width: '100%',
  overflow: 'hidden',
  // Tessera's page colour, from its own theme tokens (scoped to this root).
  backgroundColor: 'var(--atlas-shell-bg)',
  color: 'var(--atlas-shell-fg)',
});

export const group = style({
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  fontWeight: 500,
});

export const status = style({
  color: 'var(--affine-text-secondary-color)',
  fontSize: 12,
});
