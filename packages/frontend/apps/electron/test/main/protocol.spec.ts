import { describe, expect, test, vi } from 'vitest';

const state = vi.hoisted(() => ({
  headersReceivedListener: null as
    | ((
        details: { url: string; responseHeaders: Record<string, string[]> },
        callback: (response: {
          responseHeaders: Record<string, string[]>;
        }) => void
      ) => void)
    | null,
}));

vi.mock('electron', () => ({
  app: {
    getPath: () => '/test-electron-path',
  },
  net: {
    fetch: vi.fn(),
  },
  protocol: {
    handle: vi.fn(),
  },
  session: {
    defaultSession: {
      webRequest: {
        onHeadersReceived: vi.fn(listener => {
          state.headersReceivedListener = listener;
        }),
        onBeforeSendHeaders: vi.fn(),
      },
    },
  },
}));

vi.mock('../../src/main/auth/auth-session', () => ({
  executeAuthSessionRequest: vi.fn(),
  getAccessTokenForUrl: vi.fn(async () => null),
  initializeAuthSessions: vi.fn(async () => {}),
  isManagedAuthEndpoint: vi.fn(() => false),
}));

vi.mock('../../src/main/config', () => ({
  buildType: 'canary',
  isDev: false,
}));

vi.mock('../../src/main/logger', () => ({
  logger: { error: vi.fn() },
}));

import { net, protocol } from 'electron';

import { registerProtocol } from '../../src/main/protocol';

describe('Electron protocol Google Drive headers', () => {
  test('allows PUT, which large uploads need', async () => {
    await registerProtocol();
    const { responseHeaders } = await new Promise<{
      responseHeaders: Record<string, string[]>;
    }>(resolve => {
      state.headersReceivedListener!(
        {
          url: 'https://www.googleapis.com/upload/drive/v3/files?upload_id=1',
          responseHeaders: { 'access-control-allow-methods': ['GET'] },
        },
        resolve
      );
    });
    const methods = Object.entries(responseHeaders)
      .filter(([name]) => name.toLowerCase() === 'access-control-allow-methods')
      .flatMap(([, values]) => values);
    expect(methods).toEqual(['GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS']);
  });
});

test('answers requests for a server itself: Atlas has none', async () => {
  await registerProtocol();
  const handler = vi.mocked(protocol.handle).mock.calls.at(-1)![1];
  for (const path of ['/api/worker/link-preview', '/graphql']) {
    const response = await handler(new Request(`assets://.${path}`));
    expect(response.status).toBe(404);
  }
  expect(net.fetch).not.toHaveBeenCalled();
});
