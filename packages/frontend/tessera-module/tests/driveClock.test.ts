import test from 'node:test';
import assert from 'node:assert/strict';
import type { TesseraSnapshot } from '@tessera/core';
import { syncWithGoogleDrive } from '../src/services/driveSync.ts';
import {
  fixtures,
  listFiles,
  metadata,
  okJson,
  withFetch,
} from './driveSyncFixtures.ts';

const MIN = 60_000;

/** This device's clock is `ahead`; Drive answers with the right time. */
async function sync(
  local: TesseraSnapshot,
  base: TesseraSnapshot,
  remote: TesseraSnapshot,
  ahead: number
) {
  const { syncState } = fixtures();
  const date = new Date(Date.now() - ahead).toUTCString();
  let uploaded: string | undefined;
  const restore = withFetch((url, init) => {
    if (url.includes('/files?')) return listFiles();
    if (url.includes('upload/drive')) {
      uploaded = String(init?.body);
      return okJson({ id: 'drive-file', headRevisionId: 'rev-2' });
    }
    if (url.includes('alt=media')) return okJson(remote, { etag: 'e', date });
    return metadata();
  });
  try {
    const { merged } = await syncWithGoogleDrive({
      local,
      syncState: { ...syncState, baseSnapshot: base },
      accessToken: 'token',
    });
    return { merged, uploaded };
  } finally {
    restore();
  }
}

const withTitle = (
  from: TesseraSnapshot,
  title: string,
  updatedAt: number
): TesseraSnapshot => ({
  ...from,
  updatedAt,
  items: from.items.map((it, i) =>
    i === 0 ? { ...it, title, updatedAt } : it
  ),
});

for (const ahead of [0, 60 * MIN, -60 * MIN, 24 * 60 * MIN])
  test(`the newest edit wins with a clock that is ${ahead / MIN} min ahead`, async () => {
    const { base } = fixtures();
    const now = Date.now() - ahead;
    for (const [here, there, winner] of [
      [now - 20 * MIN, now - 10 * MIN, 'there'],
      [now - 10 * MIN, now - 20 * MIN, 'here'],
    ] as const) {
      const { merged, uploaded } = await sync(
        withTitle(base, 'here', here + ahead),
        base,
        withTitle(base, 'there', there),
        ahead
      );
      assert.equal(merged.items[0]!.title, winner);
      // The other devices get the right time, so they decide the same.
      const stamp = merged.items[0]!.updatedAt;
      assert.ok(Math.abs(stamp - Math.max(here, there)) < 5000);
      if (winner === 'here') assert.match(uploaded!, /"title":"here"/);

      // Nothing was edited since: the time does not move again.
      const again = await sync(merged, merged, merged, ahead);
      assert.equal(again.merged.items[0]!.updatedAt, stamp);
      assert.equal(again.uploaded, undefined);
    }
  });

test('an answer without a time, or a slow one, changes no time stamp', async () => {
  const { base, local } = fixtures();
  const { merged } = await sync(local, base, base, 30_000);
  assert.equal(merged.items[0]!.updatedAt, local.items[0]!.updatedAt);
});

test('the newest edit of a workspace wins as well, whatever the clock says', async () => {
  const { base } = fixtures();
  const named = (name: string, updatedAt: number): TesseraSnapshot => ({
    ...base,
    updatedAt,
    workspaces: base.workspaces.map((w, i) =>
      i === 0 ? { ...w, name, updatedAt } : w
    ),
  });
  const ahead = 60 * MIN;
  const now = Date.now() - ahead;
  const { merged } = await sync(
    named('here', now - 20 * MIN + ahead),
    base,
    named('there', now - 10 * MIN),
    ahead
  );
  assert.equal(merged.workspaces[0]!.name, 'there');

  // The other way round, and the corrected time does not move again at the next sync.
  const later = await sync(
    named('here', now - 10 * MIN + ahead),
    base,
    named('there', now - 20 * MIN),
    ahead
  );
  const { name, updatedAt } = later.merged.workspaces[0]!;
  assert.equal(name, 'here');
  assert.ok(Math.abs(updatedAt - (now - 10 * MIN)) < 5000);
  const again = await sync(later.merged, later.merged, later.merged, ahead);
  assert.deepEqual(again.merged.workspaces, later.merged.workspaces);
  assert.equal(again.uploaded, undefined);
});
