import { FontFamily, FontStyle, FontWeight } from '@blocksuite/affine-model';
import type { TFontDictionary } from 'pdfmake/interfaces';

import type { FontConfig } from '../../services/font-loader/config.js';

export type PdfFonts = {
  fonts: TFontDictionary;
  vfs: Record<string, string>;
};

/** The PDF uses the Inter files that the editor has, nothing from a server. */
export function createPdfFontLoader(fetcher: typeof fetch = fetch) {
  const cache = new Map<string, Promise<string>>();

  const fetchFont = (url: string) => {
    let data = cache.get(url);
    if (!data) {
      data = fetcher(url).then(async response => {
        if (!response.ok) {
          throw new Error(`Failed to load font ${url}: ${response.status}`);
        }
        return bytesToBase64(new Uint8Array(await response.arrayBuffer()));
      });
      cache.set(url, data);
      data.catch(() => cache.delete(url));
    }
    return data;
  };

  return async (fontConfig: FontConfig[] = []): Promise<PdfFonts> => {
    const vfs: Record<string, string> = {};
    const inter = async (weight: FontWeight, style: FontStyle) => {
      const url = fontConfig.find(
        config =>
          config.font === FontFamily.Inter &&
          config.weight === weight &&
          config.style === style
      )?.url;
      if (!url) throw new Error(`No Inter font of ${weight} ${style}`);
      const name = url.split('/').pop() ?? url;
      vfs[name] = await fetchFont(url);
      return name;
    };
    const [normal, bold, italics, bolditalics] = await Promise.all([
      inter(FontWeight.Regular, FontStyle.Normal),
      inter(FontWeight.SemiBold, FontStyle.Normal),
      inter(FontWeight.Regular, FontStyle.Italic),
      inter(FontWeight.SemiBold, FontStyle.Italic),
    ]);
    return {
      fonts: { Inter: { normal, bold, italics, bolditalics } },
      vfs,
    };
  };
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}
