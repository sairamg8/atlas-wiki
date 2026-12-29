import { $typst, type BeforeBuildFn, loadFonts } from '@myriaddreamin/typst.ts';

import type { TypstRenderOptions } from './types';

/** The Inter files of the app itself, also from inside a worker in /js/. */
function appFontUrls() {
  if (typeof location === 'undefined') return [];
  const { origin, pathname } = new URL(location.href);
  const base = pathname.slice(0, pathname.lastIndexOf('/js/') + 1) || '/';
  return ['Regular', 'SemiBold', 'Italic', 'SemiBoldItalic'].map(
    face => `${origin}${base}fonts/Inter-${face}.woff2`
  );
}

export const DEFAULT_TYPST_RENDER_OPTIONS: TypstRenderOptions = {
  fontUrls: appFontUrls(),
};

const compilerWasmUrl = new URL(
  '@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm',
  import.meta.url
).toString();

const rendererWasmUrl = new URL(
  '@myriaddreamin/typst-ts-renderer/pkg/typst_ts_renderer_bg.wasm',
  import.meta.url
).toString();

type TypstWasmModuleUrls = {
  compilerWasmUrl?: string;
  rendererWasmUrl?: string;
};

type TypstInitState = {
  key: string;
  promise: Promise<void>;
};

let typstInitState: TypstInitState | null = null;
let typstRenderQueue: Promise<void> = Promise.resolve();

export function mergeTypstRenderOptions(
  base: TypstRenderOptions,
  override: TypstRenderOptions | undefined
): TypstRenderOptions {
  return {
    ...base,
    ...override,
    fontUrls: override?.fontUrls ?? base.fontUrls,
  };
}

function getBeforeBuildHooks(fontUrls: string[]): BeforeBuildFn[] {
  return [loadFonts([...fontUrls], { assets: ['text'] })];
}

function createTypstInitKey(
  fontUrls: string[],
  wasmModuleUrls: TypstWasmModuleUrls
) {
  return JSON.stringify({
    fontUrls,
    compilerWasmUrl: wasmModuleUrls.compilerWasmUrl ?? compilerWasmUrl,
    rendererWasmUrl: wasmModuleUrls.rendererWasmUrl ?? rendererWasmUrl,
  });
}

function enqueueTypstRender<T>(task: () => Promise<T>): Promise<T> {
  const run = typstRenderQueue.then(task, task);
  typstRenderQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function ensureTypstReady(
  fontUrls: string[],
  wasmModuleUrls: TypstWasmModuleUrls = {}
) {
  const key = createTypstInitKey(fontUrls, wasmModuleUrls);
  if (typstInitState?.key === key) {
    return typstInitState.promise;
  }

  const promise = Promise.resolve()
    .then(() => {
      const compilerBeforeBuild = getBeforeBuildHooks(fontUrls);

      $typst.setCompilerInitOptions({
        beforeBuild: compilerBeforeBuild,
        getModule: () => wasmModuleUrls.compilerWasmUrl ?? compilerWasmUrl,
      });
      $typst.setRendererInitOptions({
        getModule: () => wasmModuleUrls.rendererWasmUrl ?? rendererWasmUrl,
      });
    })
    .catch(error => {
      if (typstInitState?.key === key) {
        typstInitState = null;
      }
      throw error;
    });

  typstInitState = { key, promise };
  return promise;
}

export async function renderTypstSvgWithOptions(
  code: string,
  options: TypstRenderOptions | undefined,
  wasmModuleUrls?: TypstWasmModuleUrls
) {
  const resolvedOptions = mergeTypstRenderOptions(
    DEFAULT_TYPST_RENDER_OPTIONS,
    options
  );
  return enqueueTypstRender(async () => {
    await ensureTypstReady(resolvedOptions.fontUrls ?? [], wasmModuleUrls);
    const svg = await $typst.svg({
      mainContent: code,
    });
    return { svg };
  });
}
