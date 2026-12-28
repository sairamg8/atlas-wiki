import { useEffect, useMemo, useRef, useState } from 'react';
import { useLatest } from '../hooks/useLatest';
import type { TesseraItem } from '@tessera/core';
import { useZenMediaHandlers } from './zen/useZenMediaHandlers';
import {
  canStatusAutoStart,
  getDefaultAutoStartOnCreate,
} from '../hooks/itemCreationPolicy';
import { runZenCommitSave } from './zenCommitSave';
import { useZenDraftReset } from './useZenDraftReset';
import type { ZenSheetProps } from './zenSheetTypes';
import { normalizeZenDraft, parseTagTokens, suggestTags } from './zenTagUtils';
import { useZenDraftPersistence } from './useZenDraftPersistence';

/**
 * Draft state and actions of the Zen editor (ZenSheet.tsx): draft, dirty and
 * tag state, media, reset on open, persistence, save/commit, the external
 * save signal, and the auto-start toggle. ZenSheet renders from it.
 */
export function useZenSheetDraft({
  isOpen,
  item,
  isNewDraft,
  openToken,
  allItems,
  mediaSettings,
  autoStartNewTasks,
  onPersistAutoStart,
  hasActiveFocus,
  saveSignal,
  onDirtyChange,
  onSaveDraft,
  onCreateTether,
}: ZenSheetProps) {
  const [draft, setDraft] = useState<TesseraItem | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [customMinMode, setCustomMinMode] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [stepInput, setStepInput] = useState('');
  const [pendingTetherIds, setPendingTetherIds] = useState<string[]>([]);
  const [autoStartOverride, setAutoStartOverride] = useState<boolean | null>(
    null
  );
  const tagInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLTextAreaElement>(null);
  const lastSaveSignalRef = useRef(saveSignal);
  const lastItemIdRef = useRef<string | null>(null);
  const lastOpenTokenRef = useRef<number | undefined>(openToken);
  const baseItemRef = useRef<TesseraItem | null>(
    item ? structuredClone(item) : null
  );
  const onDirtyChangeRef = useLatest(onDirtyChange);
  const draftRef = useLatest(draft);
  const isOpenRef = useLatest(isOpen);
  const hasPendingTag = Boolean(
    parseTagTokens(tagInput).some(t => !(draft?.tags ?? []).includes(t))
  );
  const tagInputValueRef = useLatest(tagInput);
  const stepInputRef = useLatest(stepInput);
  const isNewDraftRef = useLatest(isNewDraft);
  const savingCloseRef = useRef(false);
  const {
    activeMediaSettings,
    attachmentError,
    setAttachmentError,
    mediaBusy,
    waitingForFiles,
    afterFiles,
    sessionCapturedPathsRef,
    cleanupUnreferencedLocalPaths,
    cleanupAbortedSessionMedia,
    handleFilesSelected,
    handleCaptureMedia,
    handlePickFiles,
    handleRemoveAttachment,
  } = useZenMediaHandlers({
    allItems,
    mediaSettings,
    draftRef,
    baseItemRef,
    setDraft,
    setDirty,
  });
  const effectiveDirty =
    dirty ||
    hasPendingTag ||
    stepInput.trim().length > 0 ||
    mediaBusy ||
    pendingTetherIds.length > 0;
  const dirtyRef = useLatest(effectiveDirty);

  // Before the reset, which removes the journal of a draft that is left.
  useZenDraftPersistence({
    isOpen,
    draft,
    tagInput,
    stepInput,
    isNewDraft,
    effectiveDirty,
    refs: {
      isOpenRef,
      dirtyRef,
      draftRef,
      baseItemRef,
      isNewDraftRef,
      tagInputValueRef,
      stepInputRef,
    },
  });

  useZenDraftReset({
    isOpen,
    item,
    isNewDraft,
    openToken,
    cleanupAbortedSessionMedia,
    refs: {
      lastItemIdRef,
      savingCloseRef,
      lastOpenTokenRef,
      baseItemRef,
      onDirtyChangeRef,
      dirtyRef,
      draftRef,
      titleInputRef,
    },
    setters: {
      setDraft,
      setDirty,
      setAttachmentError,
      setPendingTetherIds,
      setCustomMinMode,
      setTagInput,
      setStepInput,
      setAutoStartOverride,
      setShowDetails,
    },
  });

  useEffect(() => {
    onDirtyChangeRef.current(effectiveDirty);
  }, [effectiveDirty]);

  const normalizeDraft = (src: TesseraItem) =>
    normalizeZenDraft(src, tagInputValueRef.current, stepInputRef.current);

  const effectiveAutoStartOnCreate =
    autoStartOverride !== null
      ? autoStartOverride
      : getDefaultAutoStartOnCreate({
          autoStartPref: autoStartNewTasks,
          hasActiveFocus,
          status: draft?.status,
        });

  const saveDraft = (
    draftItem: TesseraItem,
    isNew: boolean,
    options?: {
      closeAfter?: boolean;
      autoStart?: boolean;
      skipAutoStart?: boolean;
      hasExplicitTitle?: boolean;
    }
  ) => {
    const saved = onSaveDraft(draftItem, isNew, {
      ...options,
      baseItem: baseItemRef.current,
    });
    if (saved) baseItemRef.current = structuredClone(saved);
    return saved;
  };

  const commitNow = (
    closeAfter: boolean,
    saveOpts?: { skipAutoStart?: boolean }
  ): Promise<TesseraItem | null> =>
    runZenCommitSave(
      {
        draft,
        isNewDraft,
        effectiveAutoStartOnCreate,
        pendingTetherIds,
        refs: {
          savingCloseRef,
          baseItemRef,
          sessionCapturedPathsRef,
          lastItemIdRef,
          lastOpenTokenRef,
        },
        normalizeDraft,
        saveDraft,
        cleanupUnreferencedLocalPaths,
        setPendingTetherIds,
        setTagInput,
        setStepInput,
        setDraft,
        setDirty,
        onDirtyChange,
        onCreateTether,
      },
      closeAfter,
      saveOpts
    );

  const commitNowRef = useLatest(commitNow);
  const commitSave = async (
    closeAfter = !pinned,
    saveOpts?: { skipAutoStart?: boolean }
  ): Promise<TesseraItem | null> =>
    afterFiles(() => commitNowRef.current(closeAfter, saveOpts));

  const commitSaveRef = useLatest(commitSave);
  const pinnedRef = useLatest(pinned);

  useEffect(() => {
    if (saveSignal !== lastSaveSignalRef.current) {
      lastSaveSignalRef.current = saveSignal;
      if (draftRef.current) void commitSaveRef.current(!pinnedRef.current);
    }
  }, [saveSignal]);

  const patchDraft = (patch: Partial<TesseraItem>) => {
    setDraft(prev => (prev ? { ...prev, ...patch } : prev));
    if (
      isNewDraft &&
      patch.status !== undefined &&
      !canStatusAutoStart(patch.status)
    ) {
      setAutoStartOverride(false);
    }
    setDirty(true);
  };

  const handleToggleAutoStartOnCreate = () => {
    const next = !effectiveAutoStartOnCreate;
    if (next && draft && !canStatusAutoStart(draft.status)) {
      patchDraft({ status: 'inprogress' });
    }
    setAutoStartOverride(next);
    onPersistAutoStart?.(next);
  };

  const suggestedTags = useMemo(
    () => suggestTags(allItems, draft?.tags ?? []),
    [allItems, draft?.tags]
  );

  return {
    draft,
    setDraft,
    setDirty,
    pinned,
    setPinned,
    customMinMode,
    setCustomMinMode,
    showDetails,
    setShowDetails,
    tagInput,
    setTagInput,
    stepInput,
    setStepInput,
    pendingTetherIds,
    setPendingTetherIds,
    draftRef,
    tagInputRef,
    titleInputRef,
    lastItemIdRef,
    baseItemRef,
    effectiveDirty,
    activeMediaSettings,
    attachmentError,
    mediaBusy,
    waitingForFiles,
    afterFiles,
    handleFilesSelected,
    handleCaptureMedia,
    handlePickFiles,
    handleRemoveAttachment,
    normalizeDraft,
    effectiveAutoStartOnCreate,
    commitSave,
    patchDraft,
    handleToggleAutoStartOnCreate,
    suggestedTags,
  };
}
