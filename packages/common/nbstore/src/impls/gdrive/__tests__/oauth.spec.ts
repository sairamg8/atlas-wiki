import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pollDeviceToken, refreshAccessToken } from '../oauth';

const cfg = { clientId: 'id', clientSecret: 'secret' };
const code = {
  deviceCode: 'dev',
  userCode: 'ABC',
  verificationUrl: 'https://google.com/device',
  expiresAt: 0,
  intervalMs: 5000,
};
const never = () => new Promise<Response>(() => {});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Google sign-in', () => {
  it('gives up when Google never answers a refresh', async () => {
    const refresh = refreshAccessToken(cfg, 'token', never).catch(e => e.name);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(
      await Promise.race([refresh, Promise.resolve('still waiting')])
    ).toBe('TimeoutError');
  });

  it.each([
    ['is lost', never],
    ['fails', () => Promise.reject(new Error('Could not reach Google'))],
  ])('keeps waiting for the approval when one answer %s', async (_, first) => {
    let calls = 0;
    const token = pollDeviceToken(
      cfg,
      { ...code, expiresAt: Date.now() + 600_000 },
      new AbortController().signal,
      () =>
        ++calls === 1
          ? first()
          : Promise.resolve(Response.json({ access_token: 'a' }))
    ).then(tokens => tokens.accessToken);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(await Promise.race([token, Promise.resolve('still waiting')])).toBe(
      'a'
    );
  });
});
