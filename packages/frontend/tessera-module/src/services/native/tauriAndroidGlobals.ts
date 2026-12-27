import type {
  LoreweftAndroidCompat,
  TauriAndroidJavascriptBridge,
  TauriInvokeFn,
} from './types.ts';

/** Native bridges the Android/desktop shells put on window (re-exported by tauriAndroidAdapter.ts). */

export function getLoreweftAndroidCompat(): LoreweftAndroidCompat | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { LoreweftAndroid?: LoreweftAndroidCompat };
  return w.LoreweftAndroid ?? null;
}

export function getTauriAndroidRaw(): TauriAndroidJavascriptBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    TesseraAndroid?: TauriAndroidJavascriptBridge;
  };
  return w.TesseraAndroid ?? null;
}

export function getTauriInvoke(): TauriInvokeFn | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    __TAURI__?: { core?: { invoke?: TauriInvokeFn } };
    __TAURI_INTERNALS__?: { invoke?: TauriInvokeFn };
  };
  return w.__TAURI__?.core?.invoke ?? w.__TAURI_INTERNALS__?.invoke ?? null;
}
