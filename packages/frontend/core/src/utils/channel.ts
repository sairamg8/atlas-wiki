import { z } from 'zod';

export const appSchemes = z.enum([
  'atlas-wiki',
  'atlas-wiki-canary',
  'atlas-wiki-beta',
  'atlas-wiki-internal',
  'atlas-wiki-dev',
]);

export type Scheme = z.infer<typeof appSchemes>;
export type Channel = 'stable' | 'canary' | 'beta' | 'internal';

export const schemeToChannel = {
  'atlas-wiki': 'stable',
  'atlas-wiki-canary': 'canary',
  'atlas-wiki-beta': 'beta',
  'atlas-wiki-internal': 'internal',
  'atlas-wiki-dev': 'canary', // dev does not have a dedicated app. use canary as the placeholder.
} as Record<Scheme, Channel>;

export const channelToScheme = {
  stable: 'atlas-wiki',
  canary: BUILD_CONFIG.debug ? 'atlas-wiki-dev' : 'atlas-wiki-canary',
  beta: 'atlas-wiki-beta',
  internal: 'atlas-wiki-internal',
} as Record<Channel, Scheme>;

// Atlas: one icon for every channel (the .ico files were AFFiNE's).
export const appIconMap = {
  stable: '/favicon-192.png',
  canary: '/favicon-192.png',
  beta: '/favicon-192.png',
  internal: '/favicon-192.png',
} satisfies Record<Channel, string>;

export const appNames = {
  stable: 'Atlas Wiki',
  canary: 'Atlas Wiki Canary',
  beta: 'Atlas Wiki Beta',
  internal: 'Atlas Wiki Internal',
} satisfies Record<Channel, string>;

export const appSchemaUrl = z.custom<string>(
  (url: string) => {
    try {
      return appSchemes.safeParse(new URL(url).protocol.replace(':', ''))
        .success;
    } catch {
      return false;
    }
  },
  { message: 'Invalid URL or protocol' }
);
