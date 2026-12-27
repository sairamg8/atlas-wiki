import { CapacitorHttp } from '@capacitor/core';
import { beforeEach, expect, it, vi } from 'vitest';

const token = vi.hoisted(() => ({
  saved: null as string | null,
  save: vi.fn(async () => {}),
}));
vi.mock('@capacitor/core', () => ({
  registerPlugin: () => ({
    load: async () => ({ email: 'a@example.com', token: token.saved }),
    save: token.save,
    clear: async () => {
      token.saved = null;
    },
  }),
  CapacitorHttp: { request: vi.fn() },
}));
vi.mock('@capgo/inappbrowser', () => ({
  InAppBrowser: { open: async () => {}, close: async () => {} },
}));
vi.stubGlobal('__ATLAS_GOOGLE_CLIENT_ID__', 'id');
vi.stubGlobal('__ATLAS_GOOGLE_CLIENT_SECRET__', 'secret');

/** Google's answer to a refresh of the saved sign-in. */
function googleAnswers(status: number, data: object) {
  vi.mocked(CapacitorHttp.request).mockResolvedValue({
    status,
    data: JSON.stringify(data),
    headers: {},
    url: '',
  });
}

beforeEach(() => {
  vi.resetModules();
  token.saved = 'refresh';
});

async function refresh() {
  const { androidGDriveAccount: account } = await import('./account');
  await account.getStatus();
  await expect(account.getAccessToken()).rejects.toThrow('token refresh');
  return account.getStatus();
}

it('asks for a new sign-in when Google ended the old one', async () => {
  googleAnswers(400, {
    error: 'invalid_grant',
    error_description: 'Token has been expired or revoked.',
  });
  const status = await refresh();
  expect(status.state).toBe('signed-out');
  expect(status.error).toContain('expired or revoked');
  expect(token.saved).toBeNull();
});

it('stays signed in when Google only has a problem', async () => {
  googleAnswers(500, { error: 'internal_failure' });
  expect((await refresh()).state).toBe('signed-in');
  expect(token.saved).toBe('refresh');
});

it('does not sign in when Google does not say which account it is', async () => {
  token.saved = null;
  vi.mocked(CapacitorHttp.request).mockImplementation(async ({ url }) => {
    const [status, data] = url.includes('/device/code')
      ? [200, { device_code: 'd', user_code: 'u', interval: 1 }]
      : url.includes('/token')
        ? [200, { access_token: 'a', refresh_token: 'r' }]
        : [403, { error: 'no_scope' }];
    return { status, data: JSON.stringify(data), headers: {}, url };
  });
  const { androidGDriveAccount: account } = await import('./account');
  await account.startSignIn();
  await vi.waitFor(
    async () => {
      const status = await account.getStatus();
      expect(status.state).toBe('signed-out');
      expect(status.error).toContain('which account this is (403)');
    },
    { timeout: 4000 }
  );
  expect(token.save).not.toHaveBeenCalled();
});
