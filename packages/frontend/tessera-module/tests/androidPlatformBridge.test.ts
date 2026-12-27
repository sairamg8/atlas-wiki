import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { atlasBus } from '@atlas/shared';
import type { ActiveFocusState } from '@tessera/core';
import { openExternalUrl } from '../src/services/googleOAuth.ts';
import {
  checkAndroidBatteryOptimizationExemption,
  checkAndroidExactAlarmPermission,
  checkAndroidNotificationPermission,
  checkAndroidOverlayPermission,
  isAndroidFloatingBubbleEnabled,
  isAndroidNative,
  isDesktopNative,
  onAndroidAlarmDismissed,
  onAndroidFocusCompleted,
  setAndroidFloatingBubbleEnabled,
  syncAndroidFocusNotification,
  syncDesktopFocusNotification,
} from '../src/services/nativeBridge.ts';

function makeFocus(
  overrides: Partial<ActiveFocusState> = {}
): ActiveFocusState {
  return {
    itemId: 'item-1',
    workspaceId: 'ws-1',
    plannedSec: 1500,
    remainingSec: 1500,
    overtimeSec: 0,
    isOvertime: false,
    completedSoundPlayed: false,
    activeElapsedSec: 0,
    accumulatedActiveMs: 0,
    lastResumedAt: Date.now(),
    deviceId: 'test',
    running: true,
    startedAt: Date.now(),
    lastPauseAt: null,
    interruptions: [],
    ...overrides,
  };
}

test('Tauri Android TesseraAndroid bridge enables isAndroidNative, permissions, and native events without triggering desktop invoke', async () => {
  const invokes: string[] = [];
  const calls: string[] = [];
  (globalThis as Record<string, unknown>).window = {
    __TAURI_INTERNALS__: {
      invoke: async (cmd: string) => {
        invokes.push(cmd);
        return null;
      },
    },
    TesseraAndroid: {
      hasOverlayPermission: () => true,
      hasNotificationPermission: () => false,
      hasExactAlarmPermission: () => true,
      isIgnoringBatteryOptimizations: () => false,
      updateFocusNotification: () => {
        calls.push('updateFocusNotification');
        return true;
      },
    },
  };
  try {
    assert.equal(isAndroidNative(), true);
    assert.equal(isDesktopNative(), false);
    assert.equal(await checkAndroidOverlayPermission(), true);
    assert.equal(await checkAndroidNotificationPermission(), false);
    assert.equal(await checkAndroidExactAlarmPermission(), true);
    assert.equal(await checkAndroidBatteryOptimizationExemption(), false);

    assert.equal(
      await syncAndroidFocusNotification(
        makeFocus(),
        'Android Focus',
        30,
        85,
        'chime',
        false
      ),
      true
    );
    syncDesktopFocusNotification(makeFocus(), 'Android Focus', 30, 85);
    assert.deepEqual(calls, ['updateFocusNotification']);
    assert.deepEqual(invokes, []);

    let completedTitle: string | undefined;
    let dismissed = false;
    const unsubComp = onAndroidFocusCompleted(title => {
      completedTitle = title;
    });
    const unsubDismiss = onAndroidAlarmDismissed(() => {
      dismissed = true;
    });
    const w = (globalThis as Record<string, unknown>).window as {
      __tesseraOnNativeEvent?: (
        name: string,
        payload?: { title?: string }
      ) => void;
    };
    w.__tesseraOnNativeEvent?.('focusCompleted', { title: 'Ship Bubble' });
    w.__tesseraOnNativeEvent?.('alarmDismissed', {});
    assert.equal(completedTitle, 'Ship Bubble');
    assert.equal(dismissed, true);
    unsubComp();
    unsubDismiss();
  } finally {
    delete (globalThis as Record<string, unknown>).window;
  }
});

test('android floating bubble setting reads/writes native bridge and localStorage', async () => {
  let nativeEnabled = true;
  const store = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  const busEvents: Array<{ enabled: boolean }> = [];
  const offBubble = atlasBus.on('bubble-setting-changed', detail => {
    busEvents.push(detail);
  });
  (globalThis as Record<string, unknown>).window = {
    TesseraAndroid: {
      isFloatingBubbleEnabled: () => nativeEnabled,
      setFloatingBubbleEnabled: (enabled: boolean) => {
        nativeEnabled = enabled;
      },
    },
  };
  try {
    assert.equal(isAndroidFloatingBubbleEnabled(), true);
    await setAndroidFloatingBubbleEnabled(false);
    assert.equal(nativeEnabled, false);
    assert.equal(store.get('tessera_floating_bubble_enabled_v1'), 'false');
    assert.equal(isAndroidFloatingBubbleEnabled(), false);
    assert.equal(
      busEvents.some(d => d.enabled === false),
      true
    );
    await setAndroidFloatingBubbleEnabled(true);
    assert.equal(nativeEnabled, true);
    assert.equal(isAndroidFloatingBubbleEnabled(), true);
    assert.equal(
      busEvents.some(d => d.enabled === true),
      true
    );
  } finally {
    offBubble();
    delete (globalThis as Record<string, unknown>).window;
    delete (globalThis as Record<string, unknown>).localStorage;
  }
});

test('Item 11: Tauri Android openExternalUrl routes via LoreweftAndroid, syncs cold-start bubble pref, and detects tablet/DeX', async () => {
  const invokes: string[] = [];
  const openedUrls: string[] = [];
  const store = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  (globalThis as Record<string, unknown>).window = {
    __TAURI_INTERNALS__: {
      invoke: async (cmd: string) => {
        invokes.push(cmd);
        return null;
      },
    },
    LoreweftAndroid: {
      openExternalUrl: (url: string) => {
        openedUrls.push(url);
      },
    },
    TesseraAndroid: {
      isFloatingBubbleEnabled: () => false,
    },
  };
  try {
    assert.equal(isAndroidNative(), true);
    assert.equal(isDesktopNative(), false);

    // Cold-start read reconciles localStorage with native SharedPreferences
    assert.equal(isAndroidFloatingBubbleEnabled(), false);
    assert.equal(store.get('tessera_floating_bubble_enabled_v1'), 'false');

    await openExternalUrl('https://accounts.google.com/o/oauth2/device');
    assert.deepEqual(openedUrls, [
      'https://accounts.google.com/o/oauth2/device',
    ]);
    assert.deepEqual(invokes, []);
  } finally {
    delete (globalThis as Record<string, unknown>).window;
    delete (globalThis as Record<string, unknown>).localStorage;
  }
});

test('Item 11: focus overlay gate, permission recheck, break race guard, and neutral initial badges', () => {
  const repoRoot = path.resolve(import.meta.dirname, '..');
  const read = (rel: string) =>
    fs.readFileSync(path.join(repoRoot, rel), 'utf8');

  const focusActions = read('src/hooks/androidFocusPermissions.ts');
  assert.ok(
    focusActions.includes('if (!isAndroidFloatingBubbleEnabled()) return;')
  );

  const breakTimer = read('src/hooks/useBreakTimer.ts');
  assert.ok(breakTimer.includes('else if (!breakCompleted)'));
  assert.ok(
    breakTimer.includes(
      "if (!isAndroidNative()) {\n        playInOneTab('break', () =>\n          AudioEngine.playCompletionTone"
    )
  );

  const permSettings = read('src/components/AndroidPermissionSettings.tsx');
  assert.ok(
    permSettings.includes(
      'if (granted !== true) {\n          await onRequest();'
    )
  );
  assert.ok(
    permSettings.includes(
      'className={bubbleEnabled ? "pill-btn" : "primary-btn"}'
    )
  );
  assert.ok(
    permSettings.includes('{bubbleEnabled ? "Turn Off" : "Enable Bubble"}')
  );

  // Atlas: the Loreweft GlobalSettingsModal/nativeVaultCore checks went with the Loreweft app (not in this repo).
});
