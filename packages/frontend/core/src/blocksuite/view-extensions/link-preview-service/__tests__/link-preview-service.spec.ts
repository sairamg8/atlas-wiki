/**
 * @vitest-environment happy-dom
 */
import 'fake-indexeddb/auto';

import { getStoreManager } from '@affine/core/blocksuite/manager/store';
import { ViewExtensionManager } from '@blocksuite/affine/ext-loader';
import { ImageProxyService } from '@blocksuite/affine/shared/adapters';
import {
  LinkPreviewCache,
  LinkPreviewService,
  LinkPreviewServiceIdentifier,
} from '@blocksuite/affine/shared/services';
import { BlockStdScope } from '@blocksuite/affine/std';
import { TestWorkspace } from '@blocksuite/affine/store/test';
import { expect, test, vi } from 'vitest';

vi.hoisted(() => {
  // As in the desktop app.
  (globalThis as { BUILD_CONFIG?: object }).BUILD_CONFIG = {
    ...BUILD_CONFIG,
    isElectron: true,
  };
});

import { AffineLinkPreviewExtension } from '../index';

test('link cards and pictures come through the app, not from a server', async () => {
  const collection = new TestWorkspace({ id: 'test-workspace' });
  collection.meta.initialize();
  const store = collection.createDoc('test-doc').getStore({
    extensions: getStoreManager().config.init().value.get('store'),
  });
  const std = new BlockStdScope({
    store,
    extensions: [
      LinkPreviewCache,
      LinkPreviewService,
      ...new ViewExtensionManager([AffineLinkPreviewExtension]).get('page'),
    ],
  });
  const reader = `${location.origin}/web-reader?u=`;
  expect(store.get(ImageProxyService).imageProxyURL).toBe(reader);
  expect(std.clipboard.configs.get('imageProxy')).toBe(reader);

  const url = 'https://example.com/a?b=1&c=2';
  const fetch = vi.fn(
    async () =>
      new Response(
        `<head><title>Old title</title>
         <meta property="og:title" content="A &amp; B">
         <meta name="description" content="About it">
         <meta property="og:image" content="/pic.png">
         <link rel="shortcut icon" href="fav.png"></head>`,
        { headers: { 'content-type': 'text/html; charset=utf-8' } }
      )
  );
  vi.stubGlobal('fetch', fetch);
  const preview = await std.get(LinkPreviewServiceIdentifier).query(url);
  expect(fetch.mock.calls).toEqual([
    [reader + encodeURIComponent(url), expect.anything()],
  ]);
  expect(preview).toMatchObject({
    title: 'A & B',
    description: 'About it',
    image: 'https://example.com/pic.png',
    icon: 'https://example.com/fav.png',
  });
});
