import { ResourceController } from '@blocksuite/affine-components/resource';
import type { BlobEngine, BlobState } from '@blocksuite/sync';
import { signal } from '@preact/signals-core';
import { Subject } from 'rxjs';
import { expect, test, vi } from 'vitest';

const idle: BlobState = {
  uploading: false,
  downloading: false,
  overSize: false,
  needDownload: false,
  needUpload: false,
};

test('a picture that arrives later from another device shows itself', async () => {
  const state$ = new Subject<BlobState>();
  let stored: Blob | null = null;
  const get = vi.fn(async () => stored);
  const controller = new ResourceController(signal('photo'), 'Image').setEngine(
    {
      get,
      blobState$: () => state$,
    } as unknown as BlobEngine
  );
  controller.subscribe();

  await controller.refreshUrlWith('image/png');
  state$.next({ ...idle, needDownload: true });
  expect(controller.blobUrl$.value).toBeNull();

  stored = new Blob(['x']);
  state$.next({ ...idle, needDownload: true, downloading: true });
  expect(get).toHaveBeenCalledTimes(1);
  state$.next(idle);
  await vi.waitFor(() => expect(controller.blobUrl$.value).toBeTruthy());

  // One that is here already is not loaded again.
  state$.next(idle);
  expect(get).toHaveBeenCalledTimes(2);
  controller.dispose();
});

test('a picture that is nowhere asks once, not again and again', async () => {
  const state$ = new Subject<BlobState>();
  const get = vi.fn(async () => {
    state$.next(idle);
    return null;
  });
  const controller = new ResourceController(signal('photo'), 'Image').setEngine(
    {
      get,
      blobState$: () => state$,
    } as unknown as BlobEngine
  );
  controller.subscribe();
  await controller.refreshUrlWith();
  await new Promise(resolve => setTimeout(resolve, 50));
  expect(get).toHaveBeenCalledTimes(1);
  expect(controller.state$.value.errorMessage).toBe('Image not found');
});
