import { cssVarV2 } from '@toeverything/theme/v2';
import { globalStyle } from '@vanilla-extract/css';

// Scope the host palette to Todos, its portals and the settings panel.
// Custom themes can change these variables while the view stays mounted.
globalStyle(
  'html:root .atlas-scope-tessera, html:root[data-atlas-theme] .atlas-scope-tessera',
  {
    colorScheme: 'inherit',
    fontFamily: 'var(--affine-font-family)',
    vars: {
      '--font-sans': 'var(--affine-font-family)',
      '--font-display': 'var(--affine-font-family)',
      '--atlas-shell-bg': cssVarV2.layer.background.primary,
      '--atlas-shell-fg': cssVarV2.text.primary,
      '--bg-canvas': cssVarV2.layer.background.primary,
      '--surface-1': cssVarV2.layer.background.primary,
      '--surface-2': cssVarV2.layer.background.secondary,
      '--surface-card': cssVarV2.layer.background.primary,
      '--surface-solid': cssVarV2.layer.background.overlayPanel,
      '--surface-hover': cssVarV2.layer.background.hoverOverlay,
      '--border-subtle': cssVarV2.layer.insideBorder.border,
      '--border-strong': 'var(--affine-border-color)',
      '--text-primary': cssVarV2.text.primary,
      '--text-secondary': cssVarV2.text.secondary,
      '--text-muted': cssVarV2.text.secondary,
      '--accent-primary': cssVarV2.button.primary,
      '--on-accent': cssVarV2.button.pureWhiteText,
      '--accent-glow':
        'color-mix(in srgb, var(--accent-primary) 10%, transparent)',
      '--shadow-card': 'none',
      '--btn-radius': '6px',
      '--btn-radius-sm': '4px',
      '--card-radius': '8px',
    },
  }
);
