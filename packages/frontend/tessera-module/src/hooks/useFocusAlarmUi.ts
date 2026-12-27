import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import type { ActiveFocusState, ToneSettings } from '@tessera/core';
import { onSilencedInOtherTab, silenceOtherTabs } from '../services/alarmTabs';
import { AudioEngine } from '../services/audio';
import {
  dismissAndroidFocusAlarm,
  dismissDesktopFocusAlarm,
  getAndroidFocusAlarmState,
  isAndroidNative,
  onAndroidAlarmDismissed,
  onAndroidFocusCompleted,
} from '../services/storage';

/**
 * Completion-alarm banner state of useFocusTicker: the countdown UI, its
 * sync with the native Android alarm service (on mount, foreground and
 * native events), the Web Audio alarm state, and the global silence hook.
 * The refs are created by useFocusTicker, which also reads them.
 */
export function useFocusAlarmUi({
  toneSettingsRef,
  activeFocusRef,
  androidAlarmTimerRef,
  androidJitterTimeoutRef,
  initialCompletedKey,
}: {
  toneSettingsRef: MutableRefObject<ToneSettings>;
  activeFocusRef: MutableRefObject<ActiveFocusState | null>;
  androidAlarmTimerRef: MutableRefObject<number | null>;
  androidJitterTimeoutRef: MutableRefObject<number | null>;
  initialCompletedKey: string | null;
}) {
  const [alarmState, setAlarmState] = useState<{
    ringing: boolean;
    remainingSec: number;
  }>({
    ringing: false,
    remainingSec: 0,
  });
  const alarmRingingRef = useRef(false);
  alarmRingingRef.current = alarmState.ringing;
  const alarmPollGenRef = useRef(0);

  const clearAlarmTimersAndState = useCallback(() => {
    alarmPollGenRef.current += 1;
    if (androidAlarmTimerRef.current !== null) {
      window.clearInterval(androidAlarmTimerRef.current);
      androidAlarmTimerRef.current = null;
    }
    if (androidJitterTimeoutRef.current !== null) {
      window.clearTimeout(androidJitterTimeoutRef.current);
      androidJitterTimeoutRef.current = null;
    }
    setAlarmState({ ringing: false, remainingSec: 0 });
  }, []);

  const startCountdownUi = useCallback(
    (durationSec: number) => {
      if (androidAlarmTimerRef.current !== null) {
        window.clearInterval(androidAlarmTimerRef.current);
        androidAlarmTimerRef.current = null;
      }
      const gen = ++alarmPollGenRef.current;
      const safeSec = Math.max(1, Math.ceil(durationSec));
      const endsAt = Date.now() + safeSec * 1000;
      setAlarmState({ ringing: true, remainingSec: safeSec });
      let ticks = 0;
      androidAlarmTimerRef.current = window.setInterval(() => {
        ticks += 1;
        const rem = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
        if (rem <= 0) {
          clearAlarmTimersAndState();
          return;
        }
        setAlarmState({ ringing: true, remainingSec: rem });
        if (isAndroidNative() && ticks % 2 === 0) {
          void getAndroidFocusAlarmState().then(nativeState => {
            if (alarmPollGenRef.current !== gen) return;
            if (!nativeState.ringing) {
              clearAlarmTimersAndState();
            }
          });
        }
      }, 500);
    },
    [clearAlarmTimersAndState]
  );

  const syncAndroidAlarmUiFromNative =
    useCallback(async (): Promise<boolean> => {
      if (!isAndroidNative()) return false;
      const nativeState = await getAndroidFocusAlarmState();
      if (!nativeState.ringing) {
        clearAlarmTimersAndState();
        return false;
      }
      const fallbackSec = Math.min(
        120,
        Math.max(5, toneSettingsRef.current.alarmDurationSec ?? 45)
      );
      startCountdownUi(
        nativeState.remainingSec > 0 ? nativeState.remainingSec : fallbackSec
      );
      return true;
    }, [clearAlarmTimersAndState, startCountdownUi]);

  const stopAllAlarms = useCallback(() => {
    AudioEngine.stopCompletionAlarm();
    silenceOtherTabs();
    dismissDesktopFocusAlarm();
    dismissAndroidFocusAlarm();
    clearAlarmTimersAndState();
  }, [clearAlarmTimersAndState]);

  // Sync UI alarm banner with native Android service on mount and whenever app returns to foreground
  useEffect(() => {
    if (!isAndroidNative()) return;
    if (initialCompletedKey) {
      void syncAndroidAlarmUiFromNative();
    }
    const onForeground = () => {
      if (document.visibilityState === 'hidden') return;
      const cur = activeFocusRef.current;
      if (cur?.completedSoundPlayed || alarmRingingRef.current) {
        void syncAndroidAlarmUiFromNative();
      }
    };
    document.addEventListener('visibilitychange', onForeground);
    window.addEventListener('focus', onForeground);
    const unsubCompleted = onAndroidFocusCompleted(() => {
      void syncAndroidAlarmUiFromNative();
    });
    return () => {
      document.removeEventListener('visibilitychange', onForeground);
      window.removeEventListener('focus', onForeground);
      unsubCompleted();
    };
  }, [activeFocusRef, initialCompletedKey, syncAndroidAlarmUiFromNative]);

  // Subscribe to Web Audio continuous alarm state
  useEffect(() => AudioEngine.subscribeAlarmState(setAlarmState), []);

  // Expose global silence hook for Android MainActivity notification taps and hardware buttons
  useEffect(() => {
    const clearAlarmUi = () => {
      AudioEngine.stopCompletionAlarm();
      clearAlarmTimersAndState();
    };
    const win = window as unknown as { __tesseraSilenceAlarm?: () => void };
    win.__tesseraSilenceAlarm = clearAlarmUi;
    const unsubAndroidDismiss = onAndroidAlarmDismissed(clearAlarmUi);
    const unsubOtherTabs = onSilencedInOtherTab(clearAlarmUi);
    return () => {
      delete win.__tesseraSilenceAlarm;
      unsubOtherTabs();
      unsubAndroidDismiss();
    };
  }, [clearAlarmTimersAndState]);

  return {
    alarmState,
    clearAlarmTimersAndState,
    startCountdownUi,
    syncAndroidAlarmUiFromNative,
    stopAllAlarms,
  };
}
