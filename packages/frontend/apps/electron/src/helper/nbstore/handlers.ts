import path from 'node:path';

import { DocStoragePool } from '@affine/native';
import { parseUniversalId } from '@affine/nbstore';
import type { NativeDBApis } from '@affine/nbstore/sqlite';
import fs from 'fs-extra';

import { getSpaceDBPath } from '../workspace/meta';

const POOL = new DocStoragePool();

export function getDocStoragePool() {
  return POOL;
}

const connecting = new Map<string, Promise<void>>();

async function connect(universalId: string) {
  const { peer, type, id } = parseUniversalId(universalId);
  const dbPath = await getSpaceDBPath(peer, type, id);
  await fs.ensureDir(path.dirname(dbPath));
  await POOL.connect(universalId, dbPath);
  await POOL.setSpaceId(universalId, id);
}

export const nbstoreHandlers: NativeDBApis = {
  // The pool refuses a second connect while the first one runs, and the page
  // would try again only seconds later: both wait for the same one.
  connect: (universalId: string) => {
    let running = connecting.get(universalId);
    if (!running) {
      running = connect(universalId).finally(() =>
        connecting.delete(universalId)
      );
      connecting.set(universalId, running);
    }
    return running;
  },
  disconnect: POOL.disconnect.bind(POOL),
  pushUpdate: POOL.pushUpdate.bind(POOL),
  getPeerWorkspaceState: POOL.getPeerWorkspaceState.bind(POOL),
  invalidatePeerWorkspaceState: POOL.invalidatePeerWorkspaceState.bind(POOL),
  installPeerWorkspaceState: POOL.installPeerWorkspaceState.bind(POOL),
  confirmPeerDocCreate: POOL.confirmPeerDocCreate.bind(POOL),
  getDoc: POOL.getDoc.bind(POOL),
  getDocDiff: POOL.getDocDiff.bind(POOL),
  mergeUpdates: async (updates: Uint8Array[]) => POOL.mergeUpdates(updates),
  deleteDoc: POOL.deleteDoc.bind(POOL),
  getDocClocks: POOL.getDocClocks.bind(POOL),
  getDocClock: POOL.getDocClock.bind(POOL),
  getDocIndexedClock: POOL.getDocIndexedClock.bind(POOL),
  setDocIndexedClock: POOL.setDocIndexedClock.bind(POOL),
  clearDocIndexedClock: POOL.clearDocIndexedClock.bind(POOL),
  getBlob: POOL.getBlob.bind(POOL),
  setBlob: POOL.setBlob.bind(POOL),
  deleteBlob: POOL.deleteBlob.bind(POOL),
  releaseBlobs: POOL.releaseBlobs.bind(POOL),
  listBlobs: POOL.listBlobs.bind(POOL),
  getPeerRemoteClocks: POOL.getPeerRemoteClocks.bind(POOL),
  getPeerRemoteClock: POOL.getPeerRemoteClock.bind(POOL),
  setPeerRemoteClock: POOL.setPeerRemoteClock.bind(POOL),
  getPeerPulledRemoteClocks: POOL.getPeerPulledRemoteClocks.bind(POOL),
  getPeerPulledRemoteClock: POOL.getPeerPulledRemoteClock.bind(POOL),
  setPeerPulledRemoteClock: POOL.setPeerPulledRemoteClock.bind(POOL),
  getPeerPushedClocks: POOL.getPeerPushedClocks.bind(POOL),
  getPeerPushedClock: POOL.getPeerPushedClock.bind(POOL),
  setPeerPushedClock: POOL.setPeerPushedClock.bind(POOL),
  clearClocks: POOL.clearClocks.bind(POOL),
  setBlobUploadedAt: POOL.setBlobUploadedAt.bind(POOL),
  getBlobUploadedAt: POOL.getBlobUploadedAt.bind(POOL),
  crawlDocData: POOL.crawlDocData.bind(POOL),
  setDocIndexedClocks: POOL.setDocIndexedClocks.bind(POOL),
  indexUpsert: POOL.indexUpsert.bind(POOL),
  indexDelete: POOL.indexDelete.bind(POOL),
  indexSearch: POOL.indexSearch.bind(POOL),
  indexAggregate: POOL.indexAggregate.bind(POOL),
  indexDeleteByQuery: POOL.indexDeleteByQuery.bind(POOL),
  indexFlush: POOL.indexFlush.bind(POOL),
  indexVersion: POOL.indexVersion.bind(POOL),
};
