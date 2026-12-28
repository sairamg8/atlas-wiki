import test from 'node:test';
import assert from 'node:assert/strict';
import { type PersistedSyncState } from '@tessera/core';
import { syncWithGoogleDrive } from '../src/services/driveSync.ts';
import {
  fixtures,
  listFiles,
  metadata,
  okJson,
  withFetch,
} from './driveSyncFixtures.ts';

test('Action sync uses isolated Atlas Wiki Sync folder and atlas_action_v1.json filename', async () => {
  const { local, syncState } = fixtures();
  const urls: string[] = [];
  let createdFolderName: string | null = null;
  let uploadedFileMetaName: string | null = null;

  const restore = withFetch((url, init) => {
    urls.push(url);
    const method = (init?.method ?? 'GET').toUpperCase();
    if (url.includes('/upload/drive/v3/files') && method === 'POST') {
      const raw = String(init?.body ?? '');
      assert.ok(raw.includes('"name":"atlas_action_v1.json"'));
      assert.ok(raw.includes('"parents":["atlas-folder-1"]'));
      uploadedFileMetaName = 'atlas_action_v1.json';
      return okJson({ id: 'action-file-1', headRevisionId: 'rev-new' });
    }
    if (
      url.includes('/drive/v3/files?') &&
      url.includes('application%2Fvnd.google-apps.folder')
    ) {
      return okJson({ files: [] });
    }
    if (url.includes('/drive/v3/files?fields=id') && method === 'POST') {
      createdFolderName = JSON.parse(String(init?.body ?? '{}'))?.name ?? null;
      return okJson({ id: 'atlas-folder-1' });
    }
    if (url.includes('/drive/v3/files?')) {
      return okJson({ files: [] });
    }
    return new Response('unexpected', { status: 500 });
  });

  try {
    const res = await syncWithGoogleDrive({
      local,
      syncState: {
        ...syncState,
        lastSyncedFileId: null,
        lastSyncedRevId: null,
        baseSnapshot: null,
      },
      accessToken: 'tok',
    });
    assert.equal(res.status, 'synced');
    assert.equal(res.uploaded, true);
    assert.equal(createdFolderName, 'Atlas Wiki Sync');
    assert.equal(uploadedFileMetaName, 'atlas_action_v1.json');
    assert.ok(urls.some(u => u.includes('atlas-folder-1')));
    assert.equal(
      urls.some(u => u.includes('tessera_sync_v1.json')),
      false
    );
  } finally {
    restore();
  }
});

test('Action sync ignores 403 on legacy appDataFolder probe when Android Device Flow only grants drive.file', async () => {
  const { local, syncState } = fixtures();
  let uploadedToFolder = false;

  const restore = withFetch((url, init) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    if (url.includes('/upload/drive/v3/files') && method === 'POST') {
      uploadedToFolder = String(init?.body ?? '').includes(
        '"parents":["atlas-folder-android"]'
      );
      return okJson({
        id: 'action-file-android',
        headRevisionId: 'rev-android-1',
      });
    }
    if (url.includes('spaces=appDataFolder')) {
      return new Response(
        JSON.stringify({
          error: { code: 403, message: 'Insufficient Permission' },
        }),
        { status: 403 }
      );
    }
    if (url.includes('application%2Fvnd.google-apps.folder')) {
      return okJson({ files: [{ id: 'atlas-folder-android' }] });
    }
    if (url.includes('/drive/v3/files?')) {
      return okJson({ files: [] });
    }
    return new Response('unexpected', { status: 500 });
  });

  try {
    const res = await syncWithGoogleDrive({
      local,
      syncState: {
        ...syncState,
        lastSyncedFileId: null,
        lastSyncedRevId: null,
        baseSnapshot: null,
      },
      accessToken: 'device-flow-token',
    });
    assert.equal(res.status, 'synced');
    assert.equal(res.uploaded, true);
    assert.equal(uploadedToFolder, true);
    assert.equal(res.remoteFileId, 'action-file-android');
  } finally {
    restore();
  }
});

test('Action sync emits onProgress events for folder check and snapshot upload', async () => {
  const { local, syncState } = fixtures();
  const events: Array<{ phase: string; message?: string }> = [];

  const restore = withFetch((url, init) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    if (url.includes('/upload/drive/v3/files') && method === 'POST') {
      return okJson({
        id: 'action-file-progress',
        headRevisionId: 'rev-progress-1',
      });
    }
    if (url.includes('application%2Fvnd.google-apps.folder')) {
      return okJson({ files: [{ id: 'atlas-folder-progress' }] });
    }
    if (url.includes('/drive/v3/files?')) {
      return okJson({ files: [] });
    }
    return new Response('unexpected', { status: 500 });
  });

  try {
    const res = await syncWithGoogleDrive({
      local,
      syncState: {
        ...syncState,
        lastSyncedFileId: null,
        lastSyncedRevId: null,
        baseSnapshot: null,
      },
      accessToken: 'progress-token',
      onProgress: ev => events.push({ phase: ev.phase, message: ev.message }),
    });
    assert.equal(res.status, 'synced');
    assert.ok(events.some(e => e.phase === 'Locating Drive folder'));
    assert.ok(events.some(e => e.phase === 'Uploading Action snapshot'));
  } finally {
    restore();
  }
});

test('metadataOnlyCheck skips snapshot download and upload when remote revision matches', async () => {
  const { base } = fixtures();
  const cleanState: PersistedSyncState = {
    deviceId: 'test-device',
    localSeq: 3,
    lastSyncedSeq: 3,
    lastSyncedFileId: 'drive-file',
    lastSyncedRevId: 'rev-1',
    baseSnapshot: base,
  };
  const urls: string[] = [];
  const restore = withFetch(url => {
    urls.push(url);
    if (url.includes('application%2Fvnd.google-apps.folder')) {
      return okJson({ files: [{ id: 'atlas-folder-1' }] });
    }
    if (url.includes('/files?')) return listFiles();
    if (url.includes('/files/drive-file?fields='))
      return okJson({ name: 'atlas_action_v1.json', headRevisionId: 'rev-1' });
    return new Response('should not download or upload', { status: 500 });
  });
  try {
    const res = await syncWithGoogleDrive({
      local: base,
      syncState: cleanState,
      accessToken: 'token',
      metadataOnlyCheck: true,
    });
    assert.equal(urls.length, 1);
    assert.equal(res.status, 'synced');
    assert.equal(res.uploaded, false);
    assert.equal(res.remoteSnapshot, null);
    assert.equal(
      urls.some(u => u.includes('alt=media')),
      false
    );
    assert.equal(
      urls.some(u => u.includes('upload/drive')),
      false
    );
  } finally {
    restore();
  }
});

test('a missing cached file is rediscovered and the replacement downloaded', async () => {
  const { base, syncState } = fixtures();
  const restore = withFetch(url => {
    if (url.includes('/drive-file?'))
      return new Response(null, { status: 404 });
    if (url.includes('/files?'))
      return okJson({ files: [{ id: 'replacement' }] });
    if (url.includes('alt=media')) return okJson(base);
    return okJson({ headRevisionId: 'rev-2' });
  });
  try {
    const result = await syncWithGoogleDrive({
      local: base,
      syncState: { ...syncState, localSeq: 1 },
      accessToken: 'token',
      metadataOnlyCheck: true,
    });
    assert.equal(result.remoteFileId, 'replacement');
    assert.equal(result.remoteRevId, 'rev-2');
    assert.ok(result.remoteSnapshot);
    assert.equal(result.uploaded, false);
  } finally {
    restore();
  }
});

test('a checkpoint saved separately from the task list cannot hide a same-count edit', async () => {
  const { local, base, syncState } = fixtures();
  const restore = withFetch(url => {
    if (url.includes('parents'))
      return okJson({
        name: 'atlas_action_v1.json',
        headRevisionId: 'rev-1',
        parents: ['folder'],
      });
    if (url.includes('alt=media')) return okJson(base);
    if (url.includes('upload/drive'))
      return okJson({ id: 'drive-file', headRevisionId: 'rev-2' });
    return metadata();
  });
  try {
    const result = await syncWithGoogleDrive({
      local,
      syncState: { ...syncState, lastSyncedSeq: syncState.localSeq },
      accessToken: 'token',
      metadataOnlyCheck: true,
    });
    assert.equal(result.uploaded, true);
    assert.equal(result.merged.items[0].title, local.items[0].title);
  } finally {
    restore();
  }
});

test('old todos in a new file do not replace newer ones after the first file was trashed', async () => {
  const { base, syncState } = fixtures();
  const [todo] = base.items;
  const newer = {
    ...base,
    items: [{ ...todo!, title: 'newer', updatedAt: todo!.updatedAt + 1000 }],
  };
  const gone: PersistedSyncState = {
    ...syncState,
    lastSyncedSeq: syncState.localSeq,
    // What a poll leaves that found no file.
    lastSyncedFileId: null,
    lastSyncedRevId: null,
    baseSnapshot: newer,
  };
  const restore = withFetch(url => {
    if (url.includes('alt=media')) return okJson({ ...base, items: [todo] });
    if (url.includes('upload/drive'))
      return okJson({ id: 'drive-file', headRevisionId: 'rev-2' });
    return url.includes('/files?') ? listFiles() : metadata();
  });
  try {
    const { merged } = await syncWithGoogleDrive({
      local: newer,
      syncState: gone,
      accessToken: 'token',
    });
    assert.equal(merged.items[0]?.title, 'newer');
  } finally {
    restore();
  }
});
