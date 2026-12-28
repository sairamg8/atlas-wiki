import {
  useCallback,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type {
  ActiveFocusState,
  TesseraItem,
  TesseraSnapshot,
  ToneSettings,
  TaskStatus,
} from '@tessera/core';
import {
  computeActiveElapsedMs,
  createActiveFocus,
  enterOvertime,
  finalizeFocusSession,
  formatFocusDisplay,
  toggleFocusPause,
} from '@tessera/core';
import { AudioEngine } from '../services/audio';
import { requestWebNotificationPermissionOnce } from '../services/webNotifications';
import type { DialogConfig, DialogResult } from '../components/modalTypes';
import {
  createFocusStopActions,
  type FocusStopDependencies,
} from './focusStopActions';
import { useFocusExtend } from './useFocusExtend';
import { useTetherActions } from './useTetherActions';

interface FocusActionDependencies {
  snapshot: TesseraSnapshot;
  snapshotRef: MutableRefObject<TesseraSnapshot>;
  activeFocusRef: MutableRefObject<ActiveFocusState | null>;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  askDialog: (config: DialogConfig) => Promise<DialogResult | null>;
  applyItemUpdateWithWip: FocusStopDependencies['applyItemUpdateWithWip'];
  showToast: (message: string) => void;
  toneSettings: ToneSettings;
  singleWipMode?: boolean;
  deviceId?: string;
  onFocusFinished?: (
    taskKey: string,
    taskTitle: string,
    elapsedMin: number
  ) => void;
}

export function useFocusActions({
  snapshot,
  snapshotRef,
  activeFocusRef,
  setActiveFocus,
  setSnapshot,
  askDialog,
  applyItemUpdateWithWip,
  showToast,
  toneSettings,
  singleWipMode = true,
  deviceId = 'web',
  onFocusFinished,
}: FocusActionDependencies) {
  // FlexPomo Single-Active-Task Focus Lock (accepts id or fresh item object, enforces Auto-Hold)
  const handleStartFocus = useCallback(
    async (itemOrId: string | TesseraItem) => {
      let target =
        typeof itemOrId === 'string'
          ? snapshotRef.current.items.find(
              i => i.id === itemOrId && !i.deletedAt
            )
          : itemOrId;
      if (!target) return;
      const requestedTarget = target;

      const curFocus = activeFocusRef.current;
      if (curFocus?.itemId === requestedTarget.id) {
        const now = Date.now();
        if (!curFocus.running && requestedTarget.status !== 'inprogress') {
          applyItemUpdateWithWip(requestedTarget.id, { status: 'inprogress' });
        }
        const isTimeUp =
          !curFocus.running &&
          curFocus.completedSoundPlayed &&
          curFocus.remainingSec === 0 &&
          !curFocus.isOvertime;
        setActiveFocus(cur =>
          cur
            ? {
                ...(isTimeUp
                  ? enterOvertime(cur, now)
                  : toggleFocusPause(cur, now)),
                deviceId,
              }
            : cur
        );
        AudioEngine.playPop(curFocus.running ? 420 : 600, 0.05);
        return;
      }

      if (curFocus && curFocus.itemId !== requestedTarget.id) {
        const curItem = snapshotRef.current.items.find(
          i => i.id === curFocus.itemId && !i.deletedAt
        );
        if (curItem) {
          const isTimeUp =
            !curFocus.running &&
            curFocus.completedSoundPlayed &&
            curFocus.remainingSec === 0 &&
            !curFocus.isOvertime;
          const res = await askDialog({
            title: 'Switch Active Focus?',
            message: curFocus.running
              ? `Currently focusing on "${curItem.title}" (${formatFocusDisplay(curFocus)}). Put "${curItem.key}" On Hold and start "${requestedTarget.title}"?`
              : isTimeUp
                ? `Time is up on "${curItem.title}". Log & hold "${curItem.key}" and start "${requestedTarget.title}"?`
                : `Focus on "${curItem.title}" is paused. Switch to "${requestedTarget.title}"?`,
            confirmText: curFocus.running ? 'Hold & Switch' : 'Switch Focus',
            cancelText: 'Keep Current',
          });
          if (!res) return;

          const latestTarget = snapshotRef.current.items.find(
            i => i.id === requestedTarget.id && !i.deletedAt
          );
          if (!latestTarget) return;
          target = latestTarget;
          const latestFocus = activeFocusRef.current;
          const latestCurItem = latestFocus
            ? (snapshotRef.current.items.find(
                i => i.id === latestFocus.itemId && !i.deletedAt
              ) ?? null)
            : null;
          if (latestFocus && latestCurItem) {
            if (latestFocus.itemId === latestTarget.id) return;
            const now = Date.now();
            const elapsedSec = Math.floor(
              computeActiveElapsedMs(latestFocus, now) / 1000
            );
            const sess =
              elapsedSec >= 15
                ? finalizeFocusSession(latestFocus, latestCurItem, false, now)
                : null;
            setSnapshot(prev => ({
              ...prev,
              updatedAt: now,
              sessions: sess ? [sess, ...prev.sessions] : prev.sessions,
              items: prev.items.map(it => {
                if (it.id === latestCurItem.id) {
                  return {
                    ...it,
                    loggedMin: it.loggedMin + (sess?.actualMinutes ?? 0),
                    status:
                      it.status === 'inprogress'
                        ? ('on_hold' as TaskStatus)
                        : it.status,
                    updatedAt: now,
                  };
                }
                if (it.id === latestTarget.id && it.status !== 'inprogress') {
                  return {
                    ...it,
                    status: 'inprogress' as TaskStatus,
                    updatedAt: now,
                  };
                }
                if (
                  singleWipMode &&
                  !it.deletedAt &&
                  it.id !== latestTarget.id &&
                  it.status === 'inprogress'
                ) {
                  return {
                    ...it,
                    status: 'on_hold' as TaskStatus,
                    updatedAt: now,
                  };
                }
                return it;
              }),
            }));
            setActiveFocus(createActiveFocus(target, Date.now(), deviceId));
            AudioEngine.playPop(620, 0.07);
            showToast(`Focusing on ${target.key}: ${target.title}`);
            return;
          }
        }
      }

      if (target.status !== 'inprogress') {
        applyItemUpdateWithWip(target.id, { status: 'inprogress' });
      }
      setActiveFocus(createActiveFocus(target, Date.now(), deviceId));
      AudioEngine.playPop(620, 0.07);
      showToast(`Focusing on ${target.key}: ${target.title}`);
      requestWebNotificationPermissionOnce();
    },
    [
      snapshot.items,
      snapshotRef,
      askDialog,
      applyItemUpdateWithWip,
      showToast,
      singleWipMode,
      deviceId,
    ]
  );

  const {
    handleHoldOrBlockFocus,
    handleCompleteFocus,
    handleStopFocus,
    handleLogAndHoldFocus,
    handleLogAndSwitchFocus,
  } = createFocusStopActions({
    snapshotRef,
    activeFocusRef,
    setActiveFocus,
    setSnapshot,
    applyItemUpdateWithWip,
    showToast,
    toneSettings,
    singleWipMode,
    deviceId,
    onFocusFinished,
  });

  const { handleExtendFocus, handleQuickExtendFocus, handleContinueOvertime } =
    useFocusExtend({
      activeFocusRef,
      snapshotRef,
      setActiveFocus,
      setSnapshot,
      askDialog,
      showToast,
      deviceId,
    });

  const { handleCreateTether, handleEditTether, handleDeleteTether } =
    useTetherActions({
      snapshotRef,
      setSnapshot,
      askDialog,
      showToast,
    });

  return {
    handleStartFocus,
    handleHoldOrBlockFocus,
    handleCompleteFocus,
    handleExtendFocus,
    handleQuickExtendFocus,
    handleContinueOvertime,
    handleLogAndHoldFocus,
    handleLogAndSwitchFocus,
    handleStopFocus,
    handleCreateTether,
    handleEditTether,
    handleDeleteTether,
  };
}
