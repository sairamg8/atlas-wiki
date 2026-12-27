import { type GDriveApis, getGDriveApis } from './api';

/**
 * Host signals the Drive connection reacts to: whether the app is on screen
 * and whether the network just came back. Each returns an unsubscribe, or
 * null when this host cannot provide the signal (yet).
 */

/** The app is in the background (or, in a worker, the host says so). */
export function isHostHidden(scope?: string) {
  return (
    getGDriveApis(scope).hidden$?.value ??
    (typeof document !== 'undefined' && document.visibilityState === 'hidden')
  );
}

/** Calls `fn` whenever visibility may have changed. */
export function onHostVisibility(scope: string | undefined, fn: () => void) {
  const hidden = getGDriveApis(scope).hidden$;
  if (hidden) {
    const sub = hidden.subscribe(fn);
    return () => sub.unsubscribe();
  }
  if (typeof document === 'undefined') return null;
  document.addEventListener('visibilitychange', fn);
  return () => document.removeEventListener('visibilitychange', fn);
}

/** The browser's own `online` event (window, or a worker's `self`). */
export function onGlobalOnline(fn: () => void) {
  const target = globalThis as Partial<
    Pick<typeof globalThis, 'addEventListener' | 'removeEventListener'>
  >;
  if (!target.addEventListener || !target.removeEventListener) return null;
  const { addEventListener: add, removeEventListener: remove } = target;
  add.call(target, 'online', fn);
  return () => remove.call(target, 'online', fn);
}

/**
 * The host's own "network is back" signal. Android's WebView never fires
 * `online`, so its native shell reports network changes instead.
 */
export function onHostOnline(scope: string | undefined, fn: () => void) {
  let online: GDriveApis['online$'];
  try {
    online = getGDriveApis(scope).online$;
  } catch {
    return null; // Host not bound yet; the caller retries on connect.
  }
  if (!online) return null;
  const sub = online.subscribe(fn);
  return () => sub.unsubscribe();
}
