import type { Configuration as RspackDevServerConfiguration } from '@rspack/dev-server';

export const RSPACK_SUPPORTED_PACKAGES = [
  '@affine/web',
  '@affine/mobile',
  '@affine/android',
  '@affine/electron-renderer',
  '@affine/reader',
] as const;

const rspackSupportedPackageSet = new Set<string>(RSPACK_SUPPORTED_PACKAGES);

export function isRspackSupportedPackageName(name: string) {
  return rspackSupportedPackageSet.has(name);
}

export function assertRspackSupportedPackageName(name: string) {
  if (isRspackSupportedPackageName(name)) {
    return;
  }

  throw new Error(
    `Rspack bundling currently supports: ${Array.from(RSPACK_SUPPORTED_PACKAGES).join(', ')}. Unsupported package: ${name}.`
  );
}

// Atlas fork: DEV_SERVER_PORT lets the web app (browser debugging) run beside the
// Electron renderer dev server, which keeps the default 8080.
const DEV_SERVER_PORT = Number(process.env.DEV_SERVER_PORT) || 8080;

export const DEFAULT_DEV_SERVER_CONFIG: RspackDevServerConfiguration = {
  host: process.env.DEV_SERVER_HOST || '0.0.0.0',
  port: DEV_SERVER_PORT,
  allowedHosts: 'all',
  hot: false,
  // Atlas fork: DEV_NO_LIVE_RELOAD=1 stops the page reloading on every source change.
  // Used for the Electron window someone is testing while code is being edited: a burst
  // of file writes (formatter, refactor) otherwise reloads it dozens of times in a row,
  // which shows as flicker and black frames. Reload by hand (Ctrl+R) to pick up changes.
  liveReload: process.env.DEV_NO_LIVE_RELOAD !== '1',
  compress: !process.env.CI,
  setupExitSignals: true,
  client: {
    overlay: process.env.DISABLE_DEV_OVERLAY === 'true' ? false : undefined,
    logging: process.env.CI ? 'none' : 'error',
    // see: https://webpack.js.org/configuration/dev-server/#websocketurl
    // must be an explicit ws/wss URL because custom protocols (e.g. assets://)
    // cannot be used to construct WebSocket endpoints in Electron
    webSocketURL: `ws://0.0.0.0:${DEV_SERVER_PORT}/ws`,
  },
  historyApiFallback: {
    rewrites: [
      {
        from: /.*/,
        to: () => {
          return process.env.SELF_HOSTED === 'true'
            ? '/selfhost.html'
            : '/index.html';
        },
      },
    ],
  },
  proxy: [
    {
      context: '/api',
      target: 'http://localhost:3010',
    },
    {
      context: '/socket.io',
      target: 'http://localhost:3010',
      ws: true,
    },
    {
      context: '/graphql',
      target: 'http://localhost:3010',
    },
  ],
};
