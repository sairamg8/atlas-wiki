import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATLAS_ACTION_BLOB_PREFIX,
  ATLAS_ACTION_SYNC_FILENAME,
  ATLAS_DRIVE_FOLDER_NAME,
  ATLAS_KNOWLEDGE_BLOB_PREFIX,
  ATLAS_KNOWLEDGE_REGISTRY_FILENAME,
  ATLAS_KNOWLEDGE_WS_PREFIX,
  GOOGLE_DRIVE_FILES_API,
  GOOGLE_DRIVE_UPLOAD_API,
  buildAppDataDriveNameQuery,
  buildDriveMultipartBody,
  buildParentedDriveNameQuery,
  createAtlasBus,
  createDriveAuthedFetch,
  ensureAtlasDriveFolderId,
  escapeDriveQueryValue,
} from '../src/index.ts';

test('@atlas/shared Drive primitives handle 401 refresh retry, multipart payload, and query escaping', async () => {
  assert.equal(
    GOOGLE_DRIVE_FILES_API,
    'https://www.googleapis.com/drive/v3/files'
  );
  assert.equal(
    GOOGLE_DRIVE_UPLOAD_API,
    'https://www.googleapis.com/upload/drive/v3/files'
  );
  assert.equal(escapeDriveQueryValue("O'Reilly\\notes"), "O\\'Reilly\\\\notes");

  const mp = buildDriveMultipartBody(
    { name: 'test.json', parents: ['appDataFolder'] },
    '{"ok":true}',
    { boundaryPrefix: 'tessera' }
  );
  assert.ok(mp.boundary.startsWith('tessera_'));
  assert.equal(
    mp.contentTypeHeader,
    `multipart/related; boundary=${mp.boundary}`
  );
  assert.ok(
    mp.body.includes(
      `--${mp.boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`
    )
  );
  assert.ok(
    mp.body.includes('{"name":"test.json","parents":["appDataFolder"]}')
  );
  assert.ok(mp.body.endsWith(`\r\n{"ok":true}\r\n--${mp.boundary}--`));

  const origFetch = globalThis.fetch;
  const authHeaders: string[] = [];
  let refreshCount = 0;
  try {
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      authHeaders.push(headers.Authorization ?? '');
      if (authHeaders.length === 1) {
        return new Response('unauthorized', { status: 401 });
      }
      return new Response('ok', { status: 200 });
    }) as typeof fetch;

    const authedFetch = createDriveAuthedFetch('tok-1', async () => {
      refreshCount++;
      return 'tok-2';
    });
    const res = await authedFetch('https://www.googleapis.com/drive/v3/files');
    assert.equal(res.status, 200);
    assert.equal(refreshCount, 1);
    assert.deepEqual(authHeaders, ['Bearer tok-1', 'Bearer tok-2']);

    // Verify 401 only retries once even if refreshed token also returns 401
    authHeaders.length = 0;
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      authHeaders.push(headers.Authorization ?? '');
      return new Response('unauthorized', { status: 401 });
    }) as typeof fetch;

    const authedFetch2 = createDriveAuthedFetch('tok-a', async () => 'tok-b');
    const res2 = await authedFetch2(
      'https://www.googleapis.com/drive/v3/files'
    );
    assert.equal(res2.status, 401);
    assert.deepEqual(authHeaders, ['Bearer tok-a', 'Bearer tok-b']);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('@atlas/shared bus offline state and Atlas Drive folder isolation helpers', async () => {
  const bus = createAtlasBus();
  const events: boolean[] = [];
  assert.equal(bus.isOffline(), false);

  const off = bus.on('offline-changed', p => events.push(p.offline));
  bus.setOffline(true);
  bus.setOffline(true); // no-op when unchanged
  bus.setOffline(false);
  off();
  assert.deepEqual(events, [true, false]);

  bus.setOffline(true);
  bus.reset();
  assert.equal(bus.isOffline(), false);

  assert.equal(ATLAS_DRIVE_FOLDER_NAME, 'Atlas Wiki Sync');
  assert.equal(ATLAS_ACTION_SYNC_FILENAME, 'atlas_action_v1.json');
  assert.equal(ATLAS_ACTION_BLOB_PREFIX, 'atlas-action-blob-');
  assert.equal(
    ATLAS_KNOWLEDGE_REGISTRY_FILENAME,
    'atlas-knowledge-registry.enc.json'
  );
  assert.equal(ATLAS_KNOWLEDGE_WS_PREFIX, 'atlas-knowledge-ws-');
  assert.equal(ATLAS_KNOWLEDGE_BLOB_PREFIX, 'atlas-knowledge-blob-');

  assert.equal(
    buildParentedDriveNameQuery("foo'bar.json", 'folder_123'),
    "name='foo\\'bar.json' and 'folder_123' in parents and trashed=false"
  );
  assert.equal(
    buildAppDataDriveNameQuery("foo'bar.json"),
    "name='foo\\'bar.json' and 'appDataFolder' in parents and trashed=false"
  );

  // ensureAtlasDriveFolderId creates folder if missing, reuses existing folder if found
  let callIndex = 0;
  const mockFetch = async (
    url: string,
    init?: RequestInit
  ): Promise<Response> => {
    callIndex++;
    if (callIndex === 1) {
      assert.ok(
        url.includes("mimeType%3D'application%2Fvnd.google-apps.folder'")
      );
      // Both names: a folder that version 1.0.2 made stays in use.
      const query = new URL(url).searchParams.get('q') ?? '';
      assert.ok(query.includes("name='Atlas Wiki Sync'"));
      assert.ok(query.includes("name='Tessera Atlas Sync'"));
      return new Response(JSON.stringify({ files: [] }), { status: 200 });
    }
    if (callIndex === 2) {
      assert.equal(init?.method, 'POST');
      return new Response(JSON.stringify({ id: 'atlas-folder-99' }), {
        status: 200,
      });
    }
    return new Response(
      JSON.stringify({ files: [{ id: 'atlas-folder-99' }] }),
      { status: 200 }
    );
  };
  const createdId = await ensureAtlasDriveFolderId(mockFetch);
  assert.equal(createdId, 'atlas-folder-99');

  const existingId = await ensureAtlasDriveFolderId(async () => {
    return new Response(
      JSON.stringify({ files: [{ id: 'existing-atlas-folder' }] }),
      { status: 200 }
    );
  });
  assert.equal(existingId, 'existing-atlas-folder');

  // A device with version 1.0.2 sees only the old name, so that folder wins.
  const sharedId = await ensureAtlasDriveFolderId(async () => {
    const files = [
      { id: 'new', name: 'Atlas Wiki Sync', createdTime: '2026-12-26' },
      { id: 'old', name: 'Tessera Atlas Sync', createdTime: '2026-12-27' },
    ];
    return new Response(JSON.stringify({ files }), { status: 200 });
  });
  assert.equal(sharedId, 'old');

  await assert.rejects(
    () =>
      ensureAtlasDriveFolderId(
        async () => new Response('unauthorized', { status: 401 })
      ),
    /Drive folder lookup failed \(401\)/
  );
});

test('@atlas/shared bus manages autoSyncEnabled, sync logs, and per-source live progress', () => {
  const bus = createAtlasBus();
  assert.equal(bus.isAutoSyncEnabled(), true);

  const autoEvents: boolean[] = [];
  const offAuto = bus.on('auto-sync-changed', p => autoEvents.push(p.enabled));
  bus.setAutoSyncEnabled(false);
  bus.setAutoSyncEnabled(false); // no-op when unchanged
  bus.setAutoSyncEnabled(true);
  offAuto();
  assert.deepEqual(autoEvents, [false, true]);

  let logUpdateCount = 0;
  const offLog = bus.on('sync-log-updated', () => {
    logUpdateCount++;
  });

  bus.setSyncProgress('action', {
    phase: 'Uploading Action snapshot',
    currentItem: '4 tasks',
    processed: 1,
    total: 2,
  });
  bus.setSyncProgress('knowledge', {
    phase: 'Downloading attachments',
    currentItem: 'diagram.png',
    processed: 1,
    total: 3,
  });
  assert.equal(bus.getSyncProgress().length, 2);

  bus.setSyncProgress('knowledge', null);
  assert.equal(bus.getSyncProgress().length, 1);
  assert.equal(bus.getSyncProgress()[0].source, 'action');

  for (let i = 0; i < 260; i++) {
    bus.appendSyncLog({
      source: i % 2 === 0 ? 'action' : 'knowledge',
      level: i === 259 ? 'error' : 'item',
      message: `Log line ${i}`,
      ...(i === 259 ? { detail: 'HTTP 503' } : {}),
    });
  }
  const logs = bus.getSyncLogs();
  assert.equal(logs.length, 250);
  assert.equal(logs[0].message, 'Log line 10');
  assert.equal(logs[logs.length - 1].level, 'error');
  assert.equal(logs[logs.length - 1].detail, 'HTTP 503');
  assert.ok(logUpdateCount > 0);

  bus.clearSyncLogs();
  assert.equal(bus.getSyncLogs().length, 0);

  offLog();
  bus.setAutoSyncEnabled(false);
  bus.setSyncProgress('action', { phase: 'Testing' });
  bus.appendSyncLog({
    source: 'atlas',
    level: 'info',
    message: 'before reset',
  });
  bus.reset();

  assert.equal(bus.isAutoSyncEnabled(), true);
  assert.equal(bus.getSyncLogs().length, 0);
  assert.equal(bus.getSyncProgress().length, 0);
});
