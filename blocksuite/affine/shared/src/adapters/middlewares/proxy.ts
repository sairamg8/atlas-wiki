import type { TransformerMiddleware } from '@blocksuite/store';
import { StoreExtension } from '@blocksuite/store';
import { signal } from '@preact/signals-core';

import { DEFAULT_IMAGE_PROXY_ENDPOINT } from '../../consts';

export const customImageProxyMiddleware = (
  imageProxyURL: string
): TransformerMiddleware => {
  return ({ adapterConfigs }) => {
    adapterConfigs.set('imageProxy', imageProxyURL);
  };
};

const imageProxyMiddlewareBuilder = () => {
  let middleware = customImageProxyMiddleware(DEFAULT_IMAGE_PROXY_ENDPOINT);
  return {
    get: () => middleware,
    set: (url: string) => {
      middleware = customImageProxyMiddleware(url);
    },
  };
};

const IMAGE_PROXY_PATH = '/api/worker/image-proxy';

/** The picture itself, for an address that went through the proxy of AFFiNE. */
export const originalImageURL = (imageUrl: string) => {
  if (!URL.canParse(imageUrl)) return imageUrl;
  const url = new URL(imageUrl);
  const original = url.searchParams.get('url');
  return url.pathname === IMAGE_PROXY_PATH && original ? original : imageUrl;
};

const defaultImageProxyMiddlewarBuilder = imageProxyMiddlewareBuilder();

export const setImageProxyMiddlewareURL = defaultImageProxyMiddlewarBuilder.set;

export const defaultImageProxyMiddleware: TransformerMiddleware = args => {
  return defaultImageProxyMiddlewarBuilder.get()(args);
};

// TODO(@mirone): this should be configured when setup instead of runtime
export class ImageProxyService extends StoreExtension {
  static override key = 'image-proxy';

  private readonly _imageProxyURL$ = signal(DEFAULT_IMAGE_PROXY_ENDPOINT);

  setImageProxyURL(url: string) {
    this._imageProxyURL$.value = url;
    setImageProxyMiddlewareURL(url);
  }

  buildUrl(imageUrl: string) {
    const url = originalImageURL(imageUrl);
    const proxy = this.imageProxyURL;
    if (!proxy || !/^https?:/.test(url) || url.startsWith(proxy)) return url;
    return proxy + encodeURIComponent(url);
  }

  get imageProxyURL() {
    return this._imageProxyURL$.value;
  }
}
