import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSnapshot, type PersistedSyncState } from '@tessera/core';
import { syncWithGoogleDrive } from '../src/services/driveSync.ts';
import {
  isTerminalOAuthRefreshError,
  refreshLocalOAuthTokenWithStatus,
} from '../src/services/googleOAuth.ts';
import {
  fixtures,
  listFiles,
  metadata,
  okJson,
  withFetch,
} from './driveSyncFixtures.ts';

test('unedited fresh install adopts remote cloud snapshot directly without resurrecting seed items', async () => {
  const local = createInitialSnapshot();
  const remote = {
    ...createInitialSnapshot(new Date(2026, 2, 10, 10, 0, 0).getTime()),
    items: [
      {
        ...local.items[0]!,
        id: 'cloud-only-1',
        key: 'TES-100',
        title: 'Existing Cloud Task',
        updatedAt: new Date(2026, 2, 10, 10, 0, 0).getTime(),
      },
    ],
  };
  const syncState: PersistedSyncState = {
    deviceId: 'fresh-device',
    localSeq: 0,
    lastSyncedSeq: 0,
    lastSyncedFileId: null,
    lastSyncedRevId: null,
    baseSnapshot: null,
  };
  let uploads = 0;
  const restore = withFetch(url => {
    if (url.includes('/files?')) return listFiles();
    if (url.includes('alt=media'))
      return okJson(remote, { etag: 'etag-cloud' });
    if (url.includes('upload/drive')) {
      uploads += 1;
      return okJson({ id: 'drive-file' });
    }
    return metadata();
  });
  try {
    const result = await syncWithGoogleDrive({
      local,
      syncState,
      accessToken: 'token',
    });
    assert.equal(result.status, 'synced');
    assert.equal(result.uploaded, false);
    assert.equal(uploads, 0);
    assert.deepEqual(
      result.merged.items.map(i => i.id),
      ['cloud-only-1']
    );
  } finally {
    restore();
  }
});

test('refreshLocalOAuthTokenWithStatus flags invalid_grant and 401 as terminal revocations', async () => {
  assert.equal(isTerminalOAuthRefreshError('invalid_grant'), true);
  assert.equal(
    isTerminalOAuthRefreshError('Not signed in to Google Drive'),
    true
  );
  assert.equal(isTerminalOAuthRefreshError('network timeout'), false);

  const restoreRevoked = withFetch(
    () =>
      new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 })
  );
  try {
    const res = await refreshLocalOAuthTokenWithStatus();
    assert.deepEqual(res, { token: null, revoked: true });
  } finally {
    restoreRevoked();
  }

  const restoreTransient = withFetch(
    () =>
      new Response(JSON.stringify({ error: 'temporarily_unavailable' }), {
        status: 503,
      })
  );
  try {
    const res = await refreshLocalOAuthTokenWithStatus();
    assert.deepEqual(res, { token: null, revoked: false });
  } finally {
    restoreTransient();
  }
});

test('Action sync never discards unsynced local tasks when localSeq is 0 and baseSnapshot is null', async () => {
  const { local, syncState } = fixtures();
  const remoteOnly = createInitialSnapshot(1_700_000_000_000);
  const template = remoteOnly.items[0]!;
  remoteOnly.items = [
    {
      ...template,
      id: 'remote-task',
      key: 'TES-201',
      title: 'Remote Task',
      updatedAt: 1_700_000_000_100,
    },
  ];
  local.items = [
    {
      ...template,
      id: 'unsynced-local-task',
      key: 'TES-202',
      title: 'Unsynced Local Task',
      updatedAt: 1_700_000_000_200,
    },
  ];

  const restore = withFetch((url, init) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    if (url.includes('application%2Fvnd.google-apps.folder')) {
      return okJson({ files: [{ id: 'atlas-folder-merge' }] });
    }
    if (url.includes('/drive/v3/files?')) {
      return okJson({
        files: [
          {
            id: 'file-merge-1',
            headRevisionId: 'rev-m1',
            modifiedTime: '2026-12-09T00:00:00Z',
          },
        ],
      });
    }
    if (url.includes('/drive/v3/files/file-merge-1?fields=')) {
      return okJson({
        id: 'file-merge-1',
        headRevisionId: 'rev-m1',
        modifiedTime: '2026-12-09T00:00:00Z',
      });
    }
    if (url.includes('/drive/v3/files/file-merge-1?alt=media')) {
      return new Response(JSON.stringify(remoteOnly), {
        status: 200,
        headers: { etag: '"etag-m1"' },
      });
    }
    if (
      url.includes('/upload/drive/v3/files/file-merge-1') &&
      method === 'PATCH'
    ) {
      return okJson({ id: 'file-merge-1', headRevisionId: 'rev-m2' });
    }
    return new Response('unexpected', { status: 500 });
  });

  try {
    const res = await syncWithGoogleDrive({
      local,
      syncState: {
        ...syncState,
        localSeq: 0,
        lastSyncedSeq: 0,
        baseSnapshot: null,
      },
      accessToken: 'merge-token',
    });
    assert.equal(res.status, 'synced');
    const ids = res.merged.items.map(i => i.id);
    assert.ok(ids.includes('remote-task'));
    assert.ok(ids.includes('unsynced-local-task'));
    assert.equal(res.uploaded, true);
  } finally {
    restore();
  }
});

test('simultaneous first uploads converge on one file and retain both devices’ tasks', async () => {
  const { base, local, syncState } = fixtures();
  const phone = {
    ...local,
    items: [{ ...local.items[0], id: 'phone-task', key: 'TES-72' }],
  };
  const desktop = {
    ...base,
    items: [{ ...base.items[0], id: 'desktop-task', key: 'TES-73' }],
  };
  const clean = {
    ...syncState,
    lastSyncedFileId: null,
    lastSyncedRevId: null,
    baseSnapshot: null,
  };
  let created = false;
  const writes: string[] = [];
  const restore = withFetch((url, init) => {
    if (url.includes('application%2Fvnd.google-apps.folder'))
      return okJson({ files: [{ id: 'root' }] });
    if (url.includes('/upload/')) {
      writes.push(init?.method ?? '');
      if (init?.method === 'POST') {
        created = true;
        return okJson({ id: 'second', headRevisionId: 'phone-rev' });
      }
      assert.match(url, /files\/first\?/);
      assert.match(String(init?.body), /phone-task/);
      assert.match(String(init?.body), /desktop-task/);
      return okJson({ id: 'first', headRevisionId: 'merged-rev' });
    }
    if (url.includes('/files?'))
      return okJson({
        files: created
          ? [
              {
                id: 'second',
                createdTime: '2026-01-02',
                headRevisionId: 'phone-rev',
              },
              {
                id: 'first',
                createdTime: '2026-01-01',
                headRevisionId: 'desktop-rev',
              },
            ]
          : [],
      });
    if (url.includes('alt=media')) return okJson(desktop, { etag: 'desktop' });
    return okJson({ headRevisionId: 'desktop-rev' });
  });
  try {
    const params = { local: phone, syncState: clean, accessToken: 'token' };
    const first = await syncWithGoogleDrive(params);
    assert.equal(first.status, 'retry_conflict');
    const retry = await syncWithGoogleDrive(params);
    assert.equal(retry.remoteFileId, 'first');
    assert.deepEqual(writes, ['POST', 'PATCH']);
  } finally {
    restore();
  }
});
