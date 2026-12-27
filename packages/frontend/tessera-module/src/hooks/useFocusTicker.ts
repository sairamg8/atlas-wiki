import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { ActiveFocusState, ToneSettings } from '@tessera/core';
import { tickActiveFocus } from '@tessera/core';
import { useFocusAlarmUi } from './useFocusAlarmUi';
import { useTauriFocusEvents } from './useTauriFocusEvents';
import { ringInOneTab } from '../services/alarmTabs';
import { AudioEngine } from '../services/audio';
import { isFocusTimeUp } from '../services/focusRemote';
import { showWebFocusNotification } from '../services/webNotifications';
import { isAndroidNative, sendDesktopNotification } from '../services/storage';

export function useFocusTicker(
  activeFocus: ActiveFocusState | null,
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>,
  toneSettings: ToneSettings,
  showToast: (message: string) => void,
  activeFocusRef: MutableRefObject<ActiveFocusState | null>,
  localDeviceId = 'web',
  onRemoteFocusCompleted?: (info: {
    itemId: string;
    plannedSec: number;
  }) => void,
  onBeforeTick?: () => void
) {
  const initialCompletedKey =
    activeFocus &&
    activeFocus.completedSoundPlayed &&
    !activeFocus.running &&
    activeFocus.remainingSec === 0 &&
    !activeFocus.isOvertime
      ? `${activeFocus.itemId}:${activeFocus.startedAt}:${activeFocus.plannedSec}`
      : null;
  const initialBucket = activeFocus?.isOvertime
    ? Math.floor(activeFocus.overtimeSec / 900)
    : 0;

  const lastOvertimeBeepedItemRef = useRef<string | null>(initialCompletedKey);
  const lastCheckpointBucketRef = useRef<number>(initialBucket);
  const lastTargetEndEpochMsRef = useRef<number | null>(null);
  const timeUpRef = useRef(initialCompletedKey !== null);
  const androidAlarmTimerRef = useRef<number | null>(null);
  const androidJitterTimeoutRef = useRef<number | null>(null);
  const toneSettingsRef = useRef<ToneSettings>(toneSettings);
  toneSettingsRef.current = toneSettings;
  const onBeforeTickRef = useRef(onBeforeTick);
  onBeforeTickRef.current = onBeforeTick;

  const {
    alarmState,
    clearAlarmTimersAndState,
    startCountdownUi,
    syncAndroidAlarmUiFromNative,
    stopAllAlarms,
  } = useFocusAlarmUi({
    toneSettingsRef,
    activeFocusRef,
    androidAlarmTimerRef,
    androidJitterTimeoutRef,
    initialCompletedKey,
  });

  // Pure wall-clock ticker (side effects separated into effect below for StrictMode safety)
  useEffect(() => {
    if (!activeFocus?.running) return;
    const tickNow = () => {
      const now = Date.now();
      setActiveFocus(cur => {
        if (!cur || !cur.running) return cur;
        if (!cur.isOvertime && !cur.completedSoundPlayed && cur.lastResumedAt) {
          const remainingMs = Math.max(
            0,
            cur.plannedSec * 1000 - cur.accumulatedActiveMs
          );
          lastTargetEndEpochMsRef.current = cur.lastResumedAt + remainingMs;
        }
        return tickActiveFocus(cur, now).next;
      });
    };
    tickNow();
    const id = window.setInterval(tickNow, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        onBeforeTickRef.current?.();
        tickNow();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeFocus?.running, setActiveFocus]);

  // Silence alarm whenever focus is cleared or resumed. A focus that ends before its time is up has
  // no alarm: what plays then is the tone of Complete.
  useEffect(() => {
    if (!activeFocus || activeFocus.running) {
      if (activeFocus || timeUpRef.current) AudioEngine.stopCompletionAlarm();
      clearAlarmTimersAndState();
    }
  }, [
    activeFocus?.itemId,
    activeFocus?.running,
    Boolean(activeFocus),
    clearAlarmTimersAndState,
  ]);

  useEffect(() => {
    timeUpRef.current = activeFocus !== null && isFocusTimeUp(activeFocus);
    if (!activeFocus) {
      lastOvertimeBeepedItemRef.current = null;
      lastCheckpointBucketRef.current = 0;
      lastTargetEndEpochMsRef.current = null;
      return;
    }
    const key = `${activeFocus.itemId}:${activeFocus.startedAt}:${activeFocus.plannedSec}`;
    const isRemoteOwned = Boolean(
      activeFocus.deviceId && activeFocus.deviceId !== localDeviceId
    );
    if (
      activeFocus.completedSoundPlayed &&
      !activeFocus.running &&
      activeFocus.remainingSec === 0 &&
      !activeFocus.isOvertime &&
      lastOvertimeBeepedItemRef.current !== key
    ) {
      lastOvertimeBeepedItemRef.current = key;
      if (isRemoteOwned) {
        onRemoteFocusCompleted?.({
          itemId: activeFocus.itemId,
          plannedSec: activeFocus.plannedSec,
        });
      } else {
        const durationSec = Math.min(
          120,
          Math.max(5, toneSettings.alarmDurationSec ?? 45)
        );
        const targetEndMs = lastTargetEndEpochMsRef.current;
        const msSinceTargetEnd =
          targetEndMs !== null
            ? Date.now() - targetEndMs
            : Number.POSITIVE_INFINITY;

        if (isAndroidNative()) {
          // Query native TesseraFocusService instead of blindly starting a fake 30s UI countdown
          void syncAndroidAlarmUiFromNative().then(isRinging => {
            if (
              !isRinging &&
              msSinceTargetEnd >= -1000 &&
              msSinceTargetEnd <= 2500
            ) {
              androidJitterTimeoutRef.current = window.setTimeout(() => {
                androidJitterTimeoutRef.current = null;
                void syncAndroidAlarmUiFromNative();
              }, 550);
            }
          });
        } else if (msSinceTargetEnd <= durationSec * 1000) {
          ringInOneTab(
            AudioEngine,
            () => AudioEngine.startCompletionAlarm(toneSettings),
            () => startCountdownUi(durationSec)
          );
        } else {
          AudioEngine.playCompletionTone(toneSettings);
        }
        const completionMsg =
          'Target reached — choose Complete, Extend, or Continue in Overtime (OT).';
        showToast('Focus target reached — choose your next step');
        showWebFocusNotification({
          title: 'Focus Target Reached — Atlas Wiki',
          body: completionMsg,
          tag: 'tessera-focus-complete',
          requireInteraction: true,
        });
      }
    }
    const bucket = activeFocus.isOvertime
      ? Math.floor(activeFocus.overtimeSec / 900)
      : 0;
    if (bucket === 0) {
      lastCheckpointBucketRef.current = 0;
    } else if (bucket !== lastCheckpointBucketRef.current) {
      lastCheckpointBucketRef.current = bucket;
      if (toneSettings.overtimeNudge15m && !isRemoteOwned) {
        if (!isAndroidNative()) {
          AudioEngine.playCompletionTone(toneSettings);
        }
        const msg = `Overtime checkpoint: +${bucket * 15}m extra focused (OT)`;
        showToast(msg);
        sendDesktopNotification('Atlas Wiki — Overtime', msg);
        showWebFocusNotification({
          title: 'Atlas Wiki — Overtime (OT)',
          body: msg,
          tag: 'tessera-focus-ot',
        });
      }
    }
  }, [
    activeFocus?.itemId,
    activeFocus?.startedAt,
    activeFocus?.plannedSec,
    activeFocus?.completedSoundPlayed,
    activeFocus?.running,
    activeFocus?.remainingSec,
    activeFocus?.isOvertime,
    activeFocus?.overtimeSec,
    activeFocus?.deviceId,
    localDeviceId,
    onRemoteFocusCompleted,
    toneSettings,
    showToast,
    startCountdownUi,
    syncAndroidAlarmUiFromNative,
  ]);

  useTauriFocusEvents({
    toneSettingsRef,
    activeFocusRef,
    lastOvertimeBeepedItemRef,
    setActiveFocus,
    showToast,
    clearAlarmTimersAndState,
    startCountdownUi,
  });

  // Clean up on unmount
  useEffect(
    () => () => {
      AudioEngine.stopCompletionAlarm();
      clearAlarmTimersAndState();
    },
    [clearAlarmTimersAndState]
  );

  return { alarmState, stopAllAlarms };
}
