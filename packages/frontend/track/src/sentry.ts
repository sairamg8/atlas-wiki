// Atlas fork: Sentry REMOVED (no SDK, no DSN). No-op object keeps the old API.
// Keeps 'react' in this package's program so auto.ts can augment it.
import type {} from 'react';

export const sentry = {
  init() {},
  enable() {},
  disable() {},
};
