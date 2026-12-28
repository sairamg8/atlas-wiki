import test from 'node:test';
import assert from 'node:assert/strict';
import { syncWithGoogleDrive } from '../src/services/driveSync.ts';
import {
  fixtures,
  listFiles,
  metadata,
  okJson,
  withFetch,
} from './driveSyncFixtures.ts';

for (const status of [403, 500, 503]) {
  test(`failed Drive download (${status}) never uploads local data`, async () => {
    const { local, syncState } = fixtures();
    const calls: string[] = [];
    const restore = withFetch(url => {
      calls.push(url);
      if (url.includes('/files?')) return listFiles();
      if (url.includes('alt=media'))
        return new Response('unavailable', { status });
      return metadata();
    });
    try {
      await assert.rejects(
        syncWithGoogleDrive({ local, syncState, accessToken: 'token' }),
        (error: Error) => error.message === `Drive download failed (${status})`
      );
      assert.equal(
        calls.some(url => url.includes('upload/drive')),
        false
      );
    } finally {
      restore();
    }
  });
}

test('failed live revision check never uploads local data', async () => {
  const { base, local, syncState } = fixtures();
  let uploads = 0;
  let fileReads = 0;
  const restore = withFetch(url => {
    if (url.includes('/files?')) return listFiles();
    if (url.includes('alt=media')) return okJson(base, { etag: 'etag-1' });
    if (url.includes('upload/drive')) {
      uploads += 1;
      return okJson({ id: 'drive-file' });
    }
    fileReads += 1;
    return fileReads === 1
      ? metadata()
      : new Response('unavailable', { status: 503 });
  });
  try {
    await assert.rejects(
      syncWithGoogleDrive({ local, syncState, accessToken: 'token' }),
      /Drive revision check failed \(503\)/
    );
    assert.equal(uploads, 0);
  } finally {
    restore();
  }
});

test('a file deleted during download requests a conflict retry without uploading', async () => {
  const { local, syncState } = fixtures();
  let uploads = 0;
  const restore = withFetch(url => {
    if (url.includes('/files?')) return listFiles();
    if (url.includes('alt=media'))
      return new Response('missing', { status: 404 });
    if (url.includes('upload/drive')) uploads += 1;
    return metadata();
  });
  try {
    const result = await syncWithGoogleDrive({
      local,
      syncState,
      accessToken: 'token',
    });
    assert.equal(result.status, 'retry_conflict');
    assert.equal(uploads, 0);
  } finally {
    restore();
  }
});

test('failed Drive metadata read never uploads local data', async () => {
  const { local, syncState } = fixtures();
  let uploads = 0;
  const restore = withFetch(url => {
    if (url.includes('/files?')) return listFiles();
    if (url.includes('upload/drive')) uploads += 1;
    return new Response('unavailable', { status: 500 });
  });
  try {
    await assert.rejects(
      syncWithGoogleDrive({ local, syncState, accessToken: 'token' }),
      /Drive metadata read failed \(500\)/
    );
    assert.equal(uploads, 0);
  } finally {
    restore();
  }
});

test('a file deleted during revision check requests a retry without uploading', async () => {
  const { base, local, syncState } = fixtures();
  let revisionReads = 0;
  let uploads = 0;
  const restore = withFetch(url => {
    if (url.includes('/files?')) return listFiles();
    if (url.includes('alt=media')) return okJson(base, { etag: 'etag-1' });
    if (url.includes('upload/drive')) {
      uploads += 1;
      return okJson({ id: 'drive-file' });
    }
    revisionReads += 1;
    return revisionReads === 1
      ? metadata()
      : new Response('missing', { status: 404 });
  });
  try {
    const result = await syncWithGoogleDrive({
      local,
      syncState,
      accessToken: 'token',
    });
    assert.equal(result.status, 'retry_conflict');
    assert.equal(uploads, 0);
  } finally {
    restore();
  }
});

test('malformed or unsupported cloud snapshots never get overwritten by a local merge', async () => {
  const { local, syncState } = fixtures();
  for (const invalid of [
    null,
    {},
    { items: 'bad' },
    { items: [null] },
    { schemaVersion: 2, items: [] },
  ]) {
    let uploads = 0;
    const restore = withFetch(url => {
      if (url.includes('/files?')) return listFiles();
      if (url.includes('alt=media')) return okJson(invalid);
      if (url.includes('upload/drive')) uploads++;
      return metadata();
    });
    try {
      await assert.rejects(
        syncWithGoogleDrive({ local, syncState, accessToken: 'token' }),
        /invalid|unsupported/i
      );
      assert.equal(uploads, 0);
    } finally {
      restore();
    }
  }
});

test('an older local snapshot cannot roll back an already acknowledged Drive edit', async () => {
  const { base, local: newer, syncState } = fixtures();
  const [workspace, ...others] = newer.workspaces;
  newer.workspaces = [
    { ...workspace!, name: 'Renamed', updatedAt: workspace!.updatedAt + 1 },
    ...others,
  ];
  let uploads = 0;
  const restore = withFetch(url => {
    if (url.includes('parents'))
      return okJson({
        name: 'atlas_action_v1.json',
        headRevisionId: 'rev-1',
        parents: ['folder'],
      });
    if (url.includes('alt=media')) return okJson(newer);
    if (url.includes('/upload/')) uploads++;
    return metadata();
  });
  try {
    const result = await syncWithGoogleDrive({
      local: base,
      syncState: {
        ...syncState,
        baseSnapshot: newer,
        lastSyncedSeq: syncState.localSeq,
      },
      accessToken: 'token',
      metadataOnlyCheck: true,
    });
    assert.equal(
      result.merged.items.find(item => item.id === newer.items[0].id)?.title,
      newer.items[0].title
    );
    assert.equal(result.merged.workspaces[0]?.name, 'Renamed');
    assert.equal(uploads, 0);
  } finally {
    restore();
  }
});

test('a pending edit still merges and uploads on a metadata poll', async () => {
  const { base, local, syncState } = fixtures();
  let calls = 0;
  const restore = withFetch((url, init) => {
    calls++;
    assert.ok(!url.includes('/files?'), 'reuse the verified parent');
    if (url.includes('parents'))
      return okJson({
        name: 'atlas_action_v1.json',
        headRevisionId: 'rev-1',
        parents: ['folder'],
      });
    if (url.includes('alt=media')) return okJson(base, { etag: 'etag-1' });
    if (url.includes('upload/drive')) {
      assert.equal(init?.method, 'PATCH');
      assert.equal(new Headers(init?.headers).get('If-Match'), 'etag-1');
      return okJson({ id: 'drive-file', headRevisionId: 'rev-2' });
    }
    return metadata();
  });
  try {
    const result = await syncWithGoogleDrive({
      local,
      syncState,
      accessToken: 'token',
      metadataOnlyCheck: true,
    });
    assert.equal(calls, 4);
    assert.equal(result.uploaded, true);
    assert.equal(result.remoteRevId, 'rev-2');
  } finally {
    restore();
  }
});
