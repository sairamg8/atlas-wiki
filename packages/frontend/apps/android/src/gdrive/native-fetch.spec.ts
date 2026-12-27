import { pollDeviceToken } from '@affine/nbstore/gdrive-oauth';
import { CapacitorHttp } from '@capacitor/core';
import { afterEach, expect, it, vi } from 'vitest';

import { nativeFetch } from './native-fetch';

vi.mock('@capacitor/core', () => ({ CapacitorHttp: { request: vi.fn() } }));
const request = vi.mocked(CapacitorHttp.request);
const url = 'https://oauth2.googleapis.com/token';

afterEach(() => {
  request.mockReset();
  vi.useRealTimers();
});

it('retries OAuth after a temporary DNS failure before transmission', async () => {
  vi.useFakeTimers();
  request
    .mockRejectedValueOnce(new Error('Unable to resolve host'))
    .mockResolvedValueOnce({ status: 200, data: 'ok', headers: {}, url });
  const response = nativeFetch(url, { method: 'POST' });
  await vi.advanceTimersByTimeAsync(800);
  expect((await response).status).toBe(200);
  expect(request).toHaveBeenCalledTimes(2);
});

it('does not replay a POST when the server may have received it', async () => {
  request.mockRejectedValue(new Error('Read timed out'));
  await expect(nativeFetch(url, { method: 'POST' })).rejects.toThrow(
    'Read timed out'
  );
  expect(request).toHaveBeenCalledTimes(1);
});

it('stops DNS retries on cancellation', async () => {
  vi.useFakeTimers();
  const controller = new AbortController();
  request.mockRejectedValue(new Error('UnknownHostException'));
  const response = nativeFetch(url, {
    method: 'POST',
    signal: controller.signal,
  });
  await vi.advanceTimersByTimeAsync(100);
  controller.abort();
  await expect(response).rejects.toMatchObject({ name: 'AbortError' });
  await vi.runAllTimersAsync();
  expect(request).toHaveBeenCalledTimes(1);
});

it('limits repeated DNS failures and identifies the affected host', async () => {
  vi.useFakeTimers();
  request.mockRejectedValue(new Error('No address associated with hostname'));
  const failure = expect(nativeFetch(url, { method: 'POST' })).rejects.toThrow(
    'oauth2.googleapis.com'
  );
  await vi.runAllTimersAsync();
  await failure;
  expect(request).toHaveBeenCalledTimes(4);
});

it('keeps a pending device code after a DNS outage longer than one poll', async () => {
  vi.useFakeTimers();
  for (let i = 0; i < 4; i++)
    request.mockRejectedValueOnce(new Error('UnknownHostException'));
  request.mockResolvedValueOnce({
    status: 200,
    data: { access_token: 'ok' },
    headers: {},
    url,
  });
  const token = pollDeviceToken(
    { clientId: 'test', clientSecret: 'test' },
    {
      deviceCode: 'test',
      userCode: 'test',
      verificationUrl: url,
      intervalMs: 5000,
      expiresAt: Date.now() + 60000,
    },
    new AbortController().signal,
    nativeFetch
  );
  await vi.runAllTimersAsync();
  expect((await token).accessToken).toBe('ok');
  expect(request).toHaveBeenCalledTimes(5);
});
