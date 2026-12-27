import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSnapshot } from '@tessera/core';
import { syncActionBlobs } from '../src/services/driveSyncBlobs.ts';
import { idbGetBlob, idbSaveBlob } from '../src/services/idbStore.ts';

test('one paginated Drive inventory, bounded parallel downloads, no duplicate transfers', async () => {
  const snapshot = createInitialSnapshot();
  const hashes = ['a', 'b', 'c', 'd', 'e', 'f', 'local', 'both', 'b'];
  snapshot.items[0].attachments = hashes.map(blobHash => ({
    blobHash,
  })) as (typeof snapshot.items)[0]['attachments'];
  await idbSaveBlob('both', 'cached');
  await idbSaveBlob('local', 'upload');
  let lists = 0,
    active = 0,
    peak = 0,
    uploads = 0;
  const downloaded: string[] = [];
  await syncActionBlobs(
    async (url, init) => {
      if (init?.method === 'POST') {
        uploads++;
        assert.match(String(init.body), /atlas-action-blob-local.json/);
        return Response.json({ id: 'new' });
      }
      const query = new URL(url).searchParams;
      if (query.has('q')) {
        lists++;
        assert.match(query.get('q')!, /'folder' in parents/);
        const first = !query.has('pageToken');
        const files = (first ? ['a', 'b', 'c'] : ['d', 'e', 'f', 'both']).map(
          id => ({ id, name: 'atlas-action-blob-' + id + '.json' })
        );
        return Response.json({
          files,
          nextPageToken: first ? 'next' : undefined,
        });
      }
      const hash = new URL(url).pathname.split('/').pop()!;
      downloaded.push(hash);
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setTimeout(resolve, 5));
      active--;
      return Response.json({ hash, dataUrl: 'data:' + hash });
    },
    snapshot,
    false,
    'folder'
  );
  assert.equal(lists, 2);
  assert.equal(peak, 3);
  assert.equal(uploads, 1);
  assert.deepEqual(downloaded.sort(), ['a', 'b', 'c', 'd', 'e', 'f']);
  assert.equal(await idbGetBlob('both'), 'cached');
  assert.equal(await idbGetBlob('f'), 'data:f');
});
