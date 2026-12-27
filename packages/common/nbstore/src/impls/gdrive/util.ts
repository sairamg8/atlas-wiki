import { decodeStateVector, decodeUpdate } from 'yjs';

import { encodeStateVectorFromUpdate } from '../../utils/yjs-codec';
import { DriveRequestError } from './drive-client';

/**
 * Drive refused this transfer or it ran out of time, but Drive itself can be
 * reached: only this doc has to wait. No network and a rejected sign-in (401)
 * stop every doc and stay as they are.
 */
export function asDocError(
  error: unknown,
  name: 'DOC_UPLOAD_FAILED' | 'DOC_DOWNLOAD_FAILED'
) {
  const refused = error instanceof DriveRequestError && error.status !== 401;
  if (!refused && (error as Error | null)?.name !== 'TimeoutError')
    return error;
  return Object.assign(new Error((error as Error).message, { cause: error }), {
    name,
  });
}

/** Maps `items` with at most `limit` calls in flight; keeps input order. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const out: R[] = Array.from({ length: items.length });
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker)
  );
  return out;
}

export function sameBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function sameStateVectors(a: Uint8Array, b: Uint8Array) {
  if (sameBytes(a, b)) return true;
  const mapA = decodeStateVector(a);
  const mapB = decodeStateVector(b);
  if (mapA.size !== mapB.size) return false;
  for (const [client, clock] of mapA) {
    if (mapB.get(client) !== clock) return false;
  }
  return true;
}

function sameDeleteSets(a: Uint8Array, b: Uint8Array) {
  const dsA = decodeUpdate(a).ds.clients;
  const dsB = decodeUpdate(b).ds.clients;
  if (dsA.size !== dsB.size) return false;
  for (const [client, itemsA] of dsA) {
    const itemsB = dsB.get(client);
    if (!itemsB || itemsA.length !== itemsB.length) return false;
    for (let i = 0; i < itemsA.length; i++) {
      if (
        itemsA[i].clock !== itemsB[i].clock ||
        itemsA[i].len !== itemsB[i].len
      ) {
        return false;
      }
    }
  }
  return true;
}

/**
 * True when `current` and `next` hold the exact same Yjs struct state vector
 * and exact same per-client delete set, independent of map ordering.
 */
export function sameDocState(current: Uint8Array, next: Uint8Array) {
  if (sameBytes(current, next)) return true;
  return (
    sameStateVectors(
      encodeStateVectorFromUpdate(current),
      encodeStateVectorFromUpdate(next)
    ) && sameDeleteSets(current, next)
  );
}
