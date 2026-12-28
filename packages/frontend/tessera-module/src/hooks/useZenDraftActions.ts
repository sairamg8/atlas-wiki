import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { useCallback, useRef } from 'react';
import type {
  ActiveFocusState,
  AppPreferences,
  TesseraItem,
  TesseraSnapshot,
  TaskStatus,
} from '@tessera/core';
import {
  completeRepeating,
  computeActiveElapsedMs,
  createActiveFocus,
  finalizeFocusSession,
  loggedTowardEstimate,
  pauseActiveFocus,
  toLocalIsoDate,
  updateActiveFocusDuration,
} from '@tessera/core';
import { AudioEngine } from '../services/audio';
import type { DialogConfig, DialogResult } from '../components/modalTypes';
import type { ItemDraftInput } from './useItemCreation';
import { resolveTaskCreationAutoStart } from './itemCreationPolicy';
import {
  hasNewAlert,
  keepFirstAlert,
  withDefaultReminder,
} from '../services/defaultReminder';
import { promptAndroidFocusPermissions } from './androidFocusPermissions';
import { useZenDraftOpeners } from './useZenDraftOpeners';
import { normalizeSavedDraft, toDraftInput } from './zenDraftNormalize';

interface ZenDraftDependencies {
  snapshot: TesseraSnapshot;
  snapshotRef: MutableRefObject<TesseraSnapshot>;
  prefs: AppPreferences;
  activeFocusRef: MutableRefObject<ActiveFocusState | null>;
  zenDirtyRef: MutableRefObject<boolean>;
  setActiveFocus: Dispatch<SetStateAction<ActiveFocusState | null>>;
  setPrefs: Dispatch<SetStateAction<AppPreferences>>;
  setSnapshot: Dispatch<SetStateAction<TesseraSnapshot>>;
  setZenTarget: Dispatch<
    SetStateAction<{
      item: TesseraItem;
      isNew: boolean;
      openToken?: number;
    } | null>
  >;
  askDialog: (config: DialogConfig) => Promise<DialogResult | null>;
  showToast: (message: string) => void;
  allocateNextKeyNum: (items: TesseraItem[], currentNext: number) => number;
  buildItemObject: (partial: ItemDraftInput) => TesseraItem;
  deviceId?: string;
  onRequestStartFocus?: (item: TesseraItem) => void;
}

export function useZenDraftActions({
  snapshot,
  snapshotRef,
  prefs,
  activeFocusRef,
  zenDirtyRef,
  setActiveFocus,
  setPrefs,
  setSnapshot,
  setZenTarget,
  askDialog,
  showToast,
  allocateNextKeyNum,
  buildItemObject,
  deviceId = 'web',
  onRequestStartFocus,
}: ZenDraftDependencies) {
  const openTokenRef = useRef(0);
  const latestKeyRef = useRef(prefs.nextKeyNum);
  if (prefs.nextKeyNum > latestKeyRef.current) {
    latestKeyRef.current = prefs.nextKeyNum;
  }

  const { openItemInZen, openNewDraftInZen, duplicateDraftInZen } =
    useZenDraftOpeners({
      snapshotRef,
      zenDirtyRef,
      openTokenRef,
      setZenTarget,
      askDialog,
      buildItemObject,
    });

  const handleSaveZenDraft = useCallback(
    (
      draft: TesseraItem,
      isNew: boolean,
      opts?: {
        closeAfter?: boolean;
        autoStart?: boolean;
        skipAutoStart?: boolean;
        baseItem?: TesseraItem | null;
        hasExplicitTitle?: boolean;
      }
    ): TesseraItem | null => {
      const now = Date.now();
      const todayIso = toLocalIsoDate(now);
      const singleWip = prefs.singleWipMode !== false;
      const latestItems = snapshotRef.current.items;
      const latest = isNew
        ? null
        : latestItems.find(it => it.id === draft.id && !it.deletedAt);
      if (!isNew && !latest) {
        showToast(
          'This task was deleted elsewhere. Duplicate the draft to keep your edits.'
        );
        return null;
      }
      let saved = normalizeSavedDraft(
        draft,
        latest,
        isNew,
        opts?.baseItem ?? null,
        now,
        todayIso
      );
      const curFocus = activeFocusRef.current;
      const autoStartPlan = isNew
        ? resolveTaskCreationAutoStart({
            autoStartPref: prefs.autoStartNewTasks,
            autoStartOverride: opts?.autoStart,
            skipAutoStart: opts?.skipAutoStart,
            hasActiveFocus: Boolean(curFocus),
            hasExplicitTitle:
              opts?.hasExplicitTitle ?? Boolean(draft.title.trim()),
            requestedStatus: draft.status,
          })
        : {
            startImmediately: false,
            requestFocusSwitch: false,
            nextStatus: saved.status,
          };
      if (isNew)
        saved = withDefaultReminder(
          { ...saved, status: autoStartPlan.nextStatus },
          now,
          draft.alertBeforeMin === null ? null : prefs.defaultReminderMin
        );
      if (hasNewAlert(saved, latest, now)) {
        // A snooze of the alert before this edit would delay the new one.
        saved = {
          ...saved,
          snoozedUntil: null,
          ...keepFirstAlert(saved, now),
        };
        if (!autoStartPlan.startImmediately)
          promptAndroidFocusPermissions(showToast, true);
      }
      let loggedSession: ReturnType<typeof finalizeFocusSession> | null = null;
      let extraLoggedMin = 0;
      const autoHeld =
        singleWip && saved.status === 'inprogress'
          ? latestItems.filter(
              it =>
                it.id !== saved.id &&
                !it.deletedAt &&
                it.status === 'inprogress'
            )
          : [];
      const autoHeldIds = new Set(autoHeld.map(it => it.id));
      if (curFocus?.itemId === saved.id) {
        if (saved.status === 'done') {
          const elapsedSec = Math.floor(
            computeActiveElapsedMs(curFocus, now) / 1000
          );
          if (latest && elapsedSec >= 15) {
            loggedSession = finalizeFocusSession(curFocus, latest, true, now);
            extraLoggedMin = loggedSession.actualMinutes;
          }
          setActiveFocus(null);
        } else {
          if (latest && saved.estimatedMin !== latest.estimatedMin)
            setActiveFocus(cur =>
              cur
                ? updateActiveFocusDuration(
                    cur,
                    saved.estimatedMin,
                    loggedTowardEstimate(latest),
                    now
                  )
                : cur
            );
          if (
            saved.status === 'on_hold' ||
            saved.status === 'blocked' ||
            saved.status === 'todo'
          )
            setActiveFocus(cur => (cur ? pauseActiveFocus(cur, now) : cur));
        }
      } else if (
        curFocus &&
        autoHeldIds.has(curFocus.itemId) &&
        curFocus.running
      )
        setActiveFocus(cur => (cur ? pauseActiveFocus(cur, now) : cur));
      if (saved.status === 'done' && latest?.status !== 'done')
        saved = { ...saved, ...completeRepeating(saved, todayIso) };
      if (isNew) {
        const nextNum = allocateNextKeyNum(
          latestItems,
          Math.max(prefs.nextKeyNum, latestKeyRef.current)
        );
        latestKeyRef.current = nextNum + 1;
        saved = { ...saved, key: `TES-${nextNum}` };
        setPrefs(p => ({
          ...p,
          nextKeyNum: Math.max(p.nextKeyNum, nextNum + 1),
        }));
        setSnapshot(prev => ({
          ...prev,
          updatedAt: now,
          items: [
            saved,
            ...prev.items.map(it =>
              autoHeldIds.has(it.id)
                ? { ...it, status: 'on_hold' as TaskStatus, updatedAt: now }
                : it
            ),
          ],
        }));
        if (autoStartPlan.startImmediately)
          setActiveFocus(createActiveFocus(saved, now, deviceId));
        else if (autoStartPlan.requestFocusSwitch) onRequestStartFocus?.(saved);
        showToast(`Created ${saved.key}: "${saved.title}"`);
      } else {
        setSnapshot(prev => ({
          ...prev,
          updatedAt: now,
          sessions: loggedSession
            ? [loggedSession, ...prev.sessions]
            : prev.sessions,
          items: prev.items.map(it =>
            it.id === saved.id
              ? { ...saved, loggedMin: it.loggedMin + extraLoggedMin }
              : autoHeldIds.has(it.id)
                ? { ...it, status: 'on_hold' as TaskStatus, updatedAt: now }
                : it
          ),
        }));
        showToast(`Saved ${saved.key}`);
      }
      AudioEngine.playPop(640, 0.06);
      if (opts?.closeAfter) {
        zenDirtyRef.current = false;
        setZenTarget(null);
      } else
        setZenTarget(prev => ({
          item: saved,
          isNew: false,
          openToken: prev?.openToken ?? openTokenRef.current,
        }));
      return saved;
    },
    [
      prefs.autoStartNewTasks,
      prefs.singleWipMode,
      prefs.defaultReminderMin,
      prefs.nextKeyNum,
      snapshotRef,
      activeFocusRef,
      allocateNextKeyNum,
      deviceId,
      onRequestStartFocus,
      showToast,
    ]
  );

  const recoverDeletedDraft = useCallback(
    (draft: TesseraItem) => {
      const recovered = buildItemObject(
        toDraftInput(
          draft,
          draft.title || 'Untitled',
          toLocalIsoDate(Date.now())
        )
      );
      return handleSaveZenDraft(recovered, true, {
        closeAfter: true,
        skipAutoStart: true,
      });
    },
    [buildItemObject, handleSaveZenDraft]
  );

  return {
    openItemInZen,
    openNewDraftInZen,
    handleSaveZenDraft,
    duplicateDraftInZen,
    recoverDeletedDraft,
  };
}
