import { effect } from '@preact/signals-core';
import { describe, expect, it } from 'vitest';

import { ImageProxyService } from '../../../adapters/middlewares/proxy';

const picture = 'https://example.com/icon.png';
const reader = 'assets://./web-reader?u=';

describe('ImageProxyService', () => {
  it('notifies signal observers when setImageProxyURL updates the endpoint', () => {
    const service = new ImageProxyService({} as never);
    const urls: string[] = [];

    const dispose = effect(() => {
      urls.push(service.buildUrl(picture));
    });

    service.setImageProxyURL(reader);
    dispose();

    // Nothing in between before the app has set it: no server of anyone.
    expect(urls).toEqual([picture, reader + encodeURIComponent(picture)]);
  });

  it('takes the picture itself, also from a doc that names the proxy of AFFiNE', () => {
    const service = new ImageProxyService({} as never);
    service.setImageProxyURL(reader);
    const once = service.buildUrl(picture);
    expect(service.buildUrl(once)).toBe(once);
    expect(
      service.buildUrl(
        `https://app.affine.pro/api/worker/image-proxy?url=${encodeURIComponent(picture)}`
      )
    ).toBe(once);
    expect(service.buildUrl('data:image/png;base64,AA==')).toBe(
      'data:image/png;base64,AA=='
    );
  });
});
