import { beforeEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  fetch: vi.fn(),
  clearAccount: vi.fn(),
  saveAccount: vi.fn(async () => true),
  openExternal: vi.fn(async () => {}),
  notify: vi.fn(),
  loadAccount: vi.fn(),
}));
vi.mock('electron', () => ({
  clipboard: { writeText: () => {} },
  shell: { openExternal: h.openExternal },
  net: { fetch: h.fetch },
}));
vi.mock('../../src/main/logger', () => ({ logger: console }));
vi.mock('../../src/main/gdrive/visibility', () => ({}));
vi.mock('../../src/main/tessera-focus/notify', () => ({
  showTesseraNotification: h.notify,
}));
vi.mock('../../src/main/gdrive/config', () => ({
  getGoogleClientConfig: () => ({ clientId: 'id', clientSecret: 'secret' }),
}));
vi.mock('../../src/main/gdrive/store', () => ({
  loadAccount: h.loadAccount,
  clearAccount: h.clearAccount,
  saveAccount: h.saveAccount,
}));

beforeEach(() => {
  vi.resetModules();
  h.clearAccount.mockReset().mockResolvedValue(undefined);
  h.notify.mockReset();
  h.loadAccount.mockReset().mockResolvedValue({
    email: 'a@example.com',
    refreshToken: 'refresh',
    encrypted: true,
  });
});

async function refresh(status: number, answer: object) {
  h.fetch.mockResolvedValue(Response.json(answer, { status }));
  const { gdriveHandlers, initGDriveAccount } =
    await import('../../src/main/gdrive');
  await initGDriveAccount();
  await expect(gdriveHandlers.getAccessToken(undefined)).rejects.toThrow(
    'token refresh'
  );
  return gdriveHandlers.getStatus();
}

it('asks for a new sign-in when Google ended the old one', async () => {
  const status = await refresh(400, {
    error: 'invalid_grant',
    error_description: 'Token has been expired or revoked.',
  });
  expect(status.state).toBe('signed-out');
  expect(status.error).toContain('expired or revoked');
  expect(h.clearAccount).toHaveBeenCalled();
  expect(h.notify).toHaveBeenCalledExactlyOnceWith(
    'Google Drive sync is off',
    status.error
  );
});

it('keeps the account and says why when the keyring does not open', async () => {
  h.loadAccount.mockRejectedValue(new Error('the keyring did not open'));
  const { gdriveHandlers, initGDriveAccount } =
    await import('../../src/main/gdrive');
  await initGDriveAccount();
  expect(await gdriveHandlers.getStatus()).toEqual({
    state: 'signed-out',
    error: 'the keyring did not open',
  });
  expect(h.notify).toHaveBeenCalledOnce();
  expect(h.clearAccount).not.toHaveBeenCalled();
  // Signing out still removes it.
  await gdriveHandlers.signOut();
  expect(h.clearAccount).toHaveBeenCalledOnce();
});

it('stays signed in when Google only has a problem', async () => {
  const status = await refresh(500, { error: 'internal_failure' });
  expect(status.state).toBe('signed-in');
  expect(h.clearAccount).not.toHaveBeenCalled();
});

it('does not sign in when Google does not say which account it is', async () => {
  h.fetch.mockImplementation(async (url: string) =>
    url.includes('/device/code')
      ? Response.json({ device_code: 'd', user_code: 'u', interval: 1 })
      : url.includes('/token')
        ? Response.json({ access_token: 'a', refresh_token: 'r' })
        : Response.json({ error: 'backend_error' }, { status: 503 })
  );
  const { gdriveHandlers } = await import('../../src/main/gdrive');
  await gdriveHandlers.startSignIn();
  await vi.waitFor(
    async () => {
      const status = await gdriveHandlers.getStatus();
      expect(status.state).toBe('signed-out');
      expect(status.error).toContain('which account this is (503)');
    },
    { timeout: 4000 }
  );
  expect(h.saveAccount).not.toHaveBeenCalled();
});

it('opens no browser and shows no code or error after a cancelled sign-in', async () => {
  h.openExternal.mockClear();
  const { gdriveHandlers, initGDriveAccount } =
    await import('../../src/main/gdrive');
  await initGDriveAccount();
  for (const answer of [
    Response.json({ device_code: 'd', user_code: 'u', interval: 1 }),
    new Response('no', { status: 500 }),
  ]) {
    let send = (_: Response) => {};
    h.fetch.mockReturnValue(new Promise(resolve => (send = resolve)));
    const cancelled = gdriveHandlers.startSignIn();
    await gdriveHandlers.cancelSignIn();
    send(answer);
    await cancelled;
    expect(await gdriveHandlers.getStatus()).toMatchObject({
      state: 'signed-in',
    });
  }
  expect(h.openExternal).not.toHaveBeenCalled();
});
