import { formatTimeAgo } from '@tessera/core';
import { ZenSheetFields } from './ZenSheetFields';
import { ZenSheetHeader } from './ZenSheetHeader';
import { ZenSheetDetails } from './ZenSheetDetails';
import { runDraftRecovery } from './runDraftRecovery';
import { ZenDeletedBanner } from './ZenDeletedBanner';
import type { ZenSheetProps } from './zenSheetTypes';
import { parseTagTokens } from './zenTagUtils';
import { useZenSheetDraft } from './useZenSheetDraft';

export function ZenSheet(props: ZenSheetProps) {
  const {
    isOpen,
    item,
    isNewDraft,
    allItems,
    workspaces,
    clusters,
    tethers,
    whiteboards,
    boardTabs,
    hasActiveFocus,
    onDirtyChange,
    onClose,
    onDuplicate,
    onRecoverDraft,
    onDelete,
    onCreateTether,
    onEditTether,
    onDeleteTether,
    onOpenLinkedWhiteboard,
    onPreviewAttachment,
    onSelectItem,
  } = props;
  const {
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
  } = useZenSheetDraft(props);

  if (!isOpen || !draft) return null;

  const itemWasDeleted = isOpen && !isNewDraft && !item;
  const linkedTethers = isNewDraft
    ? []
    : tethers.filter(
        t => !t.deletedAt && (t.from === draft.id || t.to === draft.id)
      );
  const linkedBoards = whiteboards.filter(
    b =>
      !b.deletedAt &&
      ((b.taskId && b.taskId === draft.id) ||
        (b.taskKey && b.taskKey === draft.key))
  );
  const itemMap = new Map(allItems.map(i => [i.id, i]));
  const attachments = draft.attachments ?? [];

  const addTag = (raw: string) => {
    const incoming = parseTagTokens(raw);
    if (incoming.length > 0) {
      setDraft(prev => {
        if (!prev) return prev;
        const additions = incoming.filter(clean => !prev.tags.includes(clean));
        return additions.length > 0
          ? { ...prev, tags: [...prev.tags, ...additions] }
          : prev;
      });
      setDirty(true);
    }
    setTagInput('');
  };

  return (
    <aside className="zen-sheet" aria-label="Zen Editor">
      {itemWasDeleted && (
        <ZenDeletedBanner
          onRecover={() =>
            void afterFiles(() =>
              runDraftRecovery(
                normalizeDraft(draftRef.current ?? draft),
                onRecoverDraft,
                () => {
                  setDraft(null);
                  setDirty(false);
                  setTagInput('');
                  setStepInput('');
                  lastItemIdRef.current = null;
                  baseItemRef.current = null;
                  onDirtyChange(false);
                }
              )
            )
          }
        />
      )}
      <ZenSheetHeader
        draft={draft}
        workspaces={workspaces}
        isNewDraft={isNewDraft}
        autoStartOnCreate={effectiveAutoStartOnCreate}
        hasActiveFocus={hasActiveFocus}
        onToggleAutoStartOnCreate={handleToggleAutoStartOnCreate}
        dirty={effectiveDirty}
        waitingForFiles={waitingForFiles}
        pinned={pinned}
        setPinned={setPinned}
        patchDraft={patchDraft}
        commitSave={commitSave}
        onClose={onClose}
        onDuplicate={currentDraft =>
          void afterFiles(() =>
            onDuplicate(normalizeDraft(draftRef.current ?? currentDraft))
          )
        }
        onDelete={onDelete}
      />

      <div className="zen-sheet-content">
        <ZenSheetFields
          draft={draft}
          isNewDraft={isNewDraft}
          dirty={effectiveDirty}
          customMinMode={customMinMode}
          setCustomMinMode={setCustomMinMode}
          linkedBoards={linkedBoards}
          boardTabs={boardTabs}
          titleInputRef={titleInputRef}
          patchDraft={patchDraft}
          stepInput={stepInput}
          setStepInput={setStepInput}
          onCommitForWhiteboard={() =>
            commitSave(false, { skipAutoStart: true })
          }
          onOpenLinkedWhiteboard={onOpenLinkedWhiteboard}
        />

        <ZenSheetDetails
          draft={draft}
          isNewDraft={isNewDraft}
          showDetails={showDetails}
          attachments={attachments}
          linkedTethers={linkedTethers}
          pendingTetherIds={pendingTetherIds}
          clusters={clusters}
          allItems={allItems}
          itemMap={itemMap}
          tagInput={tagInput}
          setTagInput={setTagInput}
          tagInputRef={tagInputRef}
          suggestedTags={suggestedTags}
          addTag={addTag}
          patchDraft={patchDraft}
          mediaSettings={activeMediaSettings}
          mediaBusy={mediaBusy}
          handleFilesSelected={handleFilesSelected}
          onCaptureMedia={(mode, fallbackInput) =>
            void handleCaptureMedia(mode, fallbackInput)
          }
          onPickFiles={fallbackInput => void handlePickFiles(fallbackInput)}
          attachmentError={attachmentError}
          onToggleDetails={() => setShowDetails(value => !value)}
          onPreviewAttachment={onPreviewAttachment}
          onRemoveAttachment={att =>
            handleRemoveAttachment(att, attachments, patchDraft)
          }
          onCreateTether={(fromId, toId) => {
            if (isNewDraft) {
              setPendingTetherIds(prev =>
                prev.includes(toId) ? prev : [...prev, toId]
              );
              setDirty(true);
            } else {
              void onCreateTether(fromId, toId);
            }
          }}
          onRemovePendingTether={targetId => {
            setPendingTetherIds(prev => prev.filter(id => id !== targetId));
            setDirty(true);
          }}
          onEditTether={onEditTether}
          onDeleteTether={onDeleteTether}
          onSelectItem={onSelectItem}
        />

        <div
          className="zen-draft-meta"
          style={{
            fontSize: 'var(--text-micro)',
            fontFamily: 'var(--font-mono)',
            color: 'var(--text-muted)',
            marginTop: 'auto',
          }}
        >
          {isNewDraft
            ? `Draft ${draft.key} · Save auto-closes unless 📌 pinned (right-click header)`
            : `${draft.key} · Created ${formatTimeAgo(draft.createdAt)} · Updated ${formatTimeAgo(draft.updatedAt)}`}
        </div>
      </div>
    </aside>
  );
}
