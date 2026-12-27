import type { TesseraNativeCapacitorPlugin } from './types.ts';
import {
  getLoreweftAndroidCompat,
  getTauriAndroidRaw,
  getTauriInvoke,
} from './tauriAndroidGlobals.ts';
import { getTauriAndroidPlugin } from './tauriAndroidPlugin.ts';

export {
  getLoreweftAndroidCompat,
  getTauriAndroidRaw,
  getTauriInvoke,
} from './tauriAndroidGlobals.ts';

export function getCapacitorNativePlugin(): TesseraNativeCapacitorPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { TesseraNative?: TesseraNativeCapacitorPlugin };
      };
    }
  ).Capacitor;
  if (cap?.isNativePlatform?.()) {
    // Atlas uses Capacitor with a WebView interface, not a TesseraNative plugin.
    return cap.Plugins?.TesseraNative ?? getTauriAndroidPlugin();
  }
  return getTauriAndroidPlugin();
}

export function isAndroidNative(): boolean {
  if (getCapacitorNativePlugin() || getLoreweftAndroidCompat()) return true;
  return (
    Boolean(getTauriInvoke()) &&
    typeof navigator !== 'undefined' &&
    /android/i.test(navigator.userAgent)
  );
}

export function isDesktopNative(): boolean {
  return Boolean(getTauriInvoke()) && !isAndroidNative();
}

export interface PendingNativeFocusAction {
  action: string;
  atMs?: number;
}

export function consumePendingAndroidFocusActions(): PendingNativeFocusAction[] {
  const raw = getTauriAndroidRaw();
  if (!raw) return [];
  try {
    const json = raw.consumePendingFocusActionsJson?.();
    if (json) {
      const parsed = JSON.parse(json) as Array<{
        action?: unknown;
        atMs?: unknown;
      }>;
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            item => typeof item?.action === 'string' && item.action.length > 0
          )
          .map(item => ({
            action: String(item.action),
            ...(typeof item.atMs === 'number' && Number.isFinite(item.atMs)
              ? { atMs: item.atMs }
              : {}),
          }));
      }
    }
  } catch {
    // Fall back to single legacy action getter
  }
  const single = raw.consumePendingFocusAction?.();
  return single ? [{ action: single }] : [];
}
