import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActiveBreakState,
  ActiveFocusState,
  ToneSettings,
} from '@tessera/core';
import {
  createBreakTimer,
  extendBreakTimer,
  tickBreakTimer,
  toggleBreakPause,
} from '@tessera/core';
import { playInOneTab } from '../services/alarmTabs';
import { AudioEngine } from '../services/audio';
import { BREAK_STORAGE_KEY, loadPersistedBreak } from './breakTimerStorage';
import { showWebFocusNotification } from '../services/webNotifications';
import {
  isAndroidNative,
  hasDesktopAlarmBridge,
  isDesktopNative,
  previewAndroidFocusAlarm,
  sendDesktopNotification,
  syncAndroidBreakAlarm,
  syncDesktopBreakAlarm,
} from '../services/storage';

export interface BreakPromptState {
  taskKey: string;
  taskTitle: string;
  suggestedMin: number;
}

export function useBreakTimer(
  activeFocus: ActiveFocusState | null,
  toneSettings: ToneSettings,
  showToast: (message: string) => void
) {
  const [activeBreak, setActiveBreak] = useState<ActiveBreakState | null>(() =>
    loadPersistedBreak()
  );
  const [breakPrompt, setBreakPrompt] = useState<BreakPromptState | null>(null);
  /** The break as it came from storage: never written back, another tab may have ended it. */
  const storedBreakRef = useRef(activeBreak);
  const desktopAlarmSetRef = useRef(false);
  const completedBeepedRef = useRef(Boolean(activeBreak?.completed));

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== BREAK_STORAGE_KEY) return;
      const next = loadPersistedBreak();
      storedBreakRef.current = next;
      setActiveBreak(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const breakRunning = Boolean(activeBreak?.running);
  const breakCompleted = Boolean(activeBreak?.completed);
  const breakPlannedSec = activeBreak?.plannedSec ?? 0;
  const breakAccumulatedMs = activeBreak?.accumulatedMs ?? 0;
  const breakLastResumedAt = activeBreak?.lastResumedAt ?? null;
  const breakLabel = activeBreak?.label ?? 'Recharge Break';

  // Persist active break state. Not on the 1s ticks: the stored times are enough to continue, and a
  // tick could bring back a break that another tab has just ended.
  useEffect(() => {
    if (activeBreak === storedBreakRef.current) return;
    storedBreakRef.current = activeBreak;
    try {
      if (activeBreak)
        window.localStorage.setItem(
          BREAK_STORAGE_KEY,
          JSON.stringify(activeBreak)
        );
      else window.localStorage.removeItem(BREAK_STORAGE_KEY);
    } catch {
      // Ignore storage quota errors
    }
  }, [
    Boolean(activeBreak),
    breakRunning,
    breakCompleted,
    breakPlannedSec,
    breakAccumulatedMs,
    breakLastResumedAt,
    breakLabel,
  ]);

  // Schedule or cancel native Android / Desktop break alarm only on structural break transitions (not 1s ticks)
  useEffect(() => {
    const remainingMs = Math.max(
      0,
      breakPlannedSec * 1000 - breakAccumulatedMs
    );
    if (isAndroidNative()) {
      if (breakRunning && !breakCompleted && remainingMs > 0) {
        const endsAt = (breakLastResumedAt ?? Date.now()) + remainingMs;
        syncAndroidBreakAlarm(
          endsAt,
          breakLabel,
          toneSettings.alarmVolume ?? 85,
          toneSettings.preset ?? 'chime'
        );
      } else if (!breakCompleted) {
        syncAndroidBreakAlarm(null);
      }
      return;
    }
    if (hasDesktopAlarmBridge()) {
      if (breakRunning && !breakCompleted && remainingMs > 0) {
        const endsAt = (breakLastResumedAt ?? Date.now()) + remainingMs;
        desktopAlarmSetRef.current = true;
        syncDesktopBreakAlarm(
          endsAt,
          breakLabel,
          toneSettings.alarmVolume ?? 85
        );
      } else if (!breakCompleted && desktopAlarmSetRef.current) {
        // The main process has one break alarm: it may be the one of another tab.
        desktopAlarmSetRef.current = false;
        syncDesktopBreakAlarm(null);
      }
    }
  }, [
    breakRunning,
    breakCompleted,
    breakPlannedSec,
    breakAccumulatedMs,
    breakLastResumedAt,
    breakLabel,
    toneSettings.alarmVolume,
    toneSettings.preset,
  ]);

  // Listen for Rust Desktop break-complete event in case WebView timers were throttled while hidden to tray
  useEffect(() => {
    if (!isDesktopNative()) return;
    type TauriEventApi = {
      listen: <T>(
        event: string,
        handler: (event: { payload: T }) => void
      ) => Promise<() => void>;
    };
    const tauriEvent = (
      window as unknown as { __TAURI__?: { event?: TauriEventApi } }
    ).__TAURI__?.event;
    if (!tauriEvent?.listen) return;
    let active = true;
    let unlisten: (() => void) | null = null;
    void tauriEvent
      .listen('tessera-break-complete', () => {
        if (!active) return;
        setActiveBreak(cur => {
          if (!cur || !cur.running || cur.completed) return cur;
          const remainingMs = Math.max(
            0,
            cur.plannedSec * 1000 - cur.accumulatedMs
          );
          const minCompleteTs = cur.lastResumedAt
            ? cur.lastResumedAt + remainingMs
            : Date.now();
          return tickBreakTimer(cur, Math.max(Date.now(), minCompleteTs)).next;
        });
      })
      .then(stop => {
        if (active) unlisten = stop;
        else stop();
      })
      .catch(() => {});
    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  // Starting any task focus clears an active break or prompt automatically
  const hasActiveFocus = Boolean(activeFocus);
  useEffect(() => {
    if (hasActiveFocus) {
      setActiveBreak(null);
      setBreakPrompt(null);
    }
  }, [hasActiveFocus]);

  // Wall-clock 1s tick while break is running (plus visibility catch-up)
  useEffect(() => {
    if (!activeBreak?.running) return;
    const tickNow = () => {
      setActiveBreak(cur =>
        cur && cur.running ? tickBreakTimer(cur, Date.now()).next : cur
      );
    };
    tickNow();
    const id = window.setInterval(tickNow, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tickNow();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeBreak?.running]);

  // Fire completion sound & notification once on 00:00
  useEffect(() => {
    if (!activeBreak) {
      completedBeepedRef.current = false;
      return;
    }
    if (activeBreak.completed && !completedBeepedRef.current) {
      completedBeepedRef.current = true;
      // On native Android, ACTION_BREAK_FIRED owns the break completion chime & notification
      if (!isAndroidNative()) {
        playInOneTab('break', () =>
          AudioEngine.playCompletionTone(toneSettings)
        );
      }
      const msg = 'Break complete — ready for your next focus block';
      showToast(msg);
      if (hasDesktopAlarmBridge() && isDesktopNative()) {
        sendDesktopNotification('Atlas Wiki — Break Complete', msg);
      } else if (!hasDesktopAlarmBridge()) {
        showWebFocusNotification({
          title: 'Atlas Wiki — Break Complete',
          body: msg,
          tag: 'tessera-break-complete',
        });
      }
    } else if (!activeBreak.completed) {
      completedBeepedRef.current = false;
    }
  }, [activeBreak?.completed, toneSettings, showToast]);

  const offerBreak = useCallback(
    (taskKey: string, taskTitle: string, elapsedMin = 25) => {
      const suggestedMin = elapsedMin >= 45 ? 10 : 5;
      setBreakPrompt({ taskKey, taskTitle, suggestedMin });
    },
    []
  );

  const startBreak = useCallback(
    (minutes: number) => {
      setBreakPrompt(null);
      setActiveBreak(
        createBreakTimer(minutes, Date.now(), `${minutes}m Recharge Break`)
      );
      AudioEngine.playPop(540, 0.06);
      showToast(`Started ${minutes}m break`);
    },
    [showToast]
  );

  const toggleBreak = useCallback(() => {
    setActiveBreak(cur => (cur ? toggleBreakPause(cur, Date.now()) : cur));
  }, []);

  const extendBreak = useCallback(
    (extraMin = 5) => {
      setActiveBreak(cur =>
        cur ? extendBreakTimer(cur, extraMin, Date.now()) : cur
      );
      showToast(`Extended break by +${extraMin}m`);
    },
    [showToast]
  );

  const dismissBreak = useCallback(() => {
    setActiveBreak(null);
    setBreakPrompt(null);
  }, []);

  const dismissBreakPrompt = useCallback(() => {
    setBreakPrompt(null);
  }, []);

  return {
    activeBreak,
    breakPrompt,
    offerBreak,
    startBreak,
    toggleBreak,
    extendBreak,
    dismissBreak,
    dismissBreakPrompt,
  };
}
