import type { ComponentType } from 'react';
import type { TodosModel } from '../hooks/useTodosModel';
import { AndroidBottomNav } from './AndroidBottomNav';
import { AndroidFab } from './AndroidFab';
import { AppChrome } from './AppChrome';
import { AppStage } from './AppStage';
import { AppToasts } from './AppToasts';
import { ConflictOverlay } from './ConflictOverlay';
import { SyncOverlays } from './SyncOverlays';
import { TodosModals } from './TodosModals';

export interface TodosToolbarProps {
  syncStatus: string;
  syncNow?: () => void;
  openStorage: () => void;
}

interface TodosScreenProps {
  m: TodosModel;
  Toolbar: ComponentType<TodosToolbarProps>;
  openStorage: () => void;
  createWorkspace: () => void;
}

/** Sync status shown in the host's toolbar. */
function syncStatusLabel(m: TodosModel) {
  const { driveMeta, isOnline, syncing, syncError, pendingSync } = m;
  return !driveMeta.connected
    ? 'Local only'
    : !isOnline
      ? 'Offline'
      : syncing
        ? 'Syncing…'
        : syncError
          ? 'Sync failed'
          : pendingSync
            ? 'Changes pending'
            : driveMeta.lastSyncedAt
              ? 'Synced'
              : 'Checking…';
}

/** The Todos screen: chrome, stage, Android shell, overlays and modals. */
export function TodosScreen({
  m,
  Toolbar,
  openStorage,
  createWorkspace,
}: TodosScreenProps) {
  const {
    appRootRef,
    androidUi,
    prefs,
    setPrefs,
    hasFloatingFocusBar,
    zenTarget,
    oauthStatusReady,
    driveMeta,
    isOnline,
    syncing,
    handleSyncNow,
    displaySnapshot,
    snapshot,
    filteredItems,
    workspaceItems,
    pendingSync,
    syncError,
    setCmdOpen,
    setSyncOpen,
    showToast,
    askDialog,
    setSnapshot,
    openNewDraftInZen,
    moreSheetOpen,
    setMoreSheetOpen,
    pendingConflicts,
  } = m;

  return (
    <div
      ref={appRootRef}
      className={`app-root ${androidUi ? 'is-android-ui' : ''} ${prefs.controlsHidden ? 'has-hidden-controls' : ''} ${hasFloatingFocusBar ? 'has-active-focus' : ''} ${zenTarget ? 'has-zen-editor' : ''}`}
    >
      <Toolbar
        syncStatus={syncStatusLabel(m)}
        syncNow={
          oauthStatusReady && driveMeta.connected && isOnline && !syncing
            ? () => void handleSyncNow()
            : undefined
        }
        openStorage={openStorage}
      />
      <AppChrome
        prefs={prefs}
        setPrefs={setPrefs}
        androidUi={androidUi}
        workspaces={displaySnapshot.workspaces}
        createWorkspace={createWorkspace}
        items={snapshot.items}
        filteredCount={filteredItems.length}
        totalInWorkspace={workspaceItems.length}
        isOnline={isOnline}
        pendingSync={pendingSync}
        driveConnected={driveMeta.connected}
        syncing={syncing}
        syncError={syncError}
        setCmdOpen={setCmdOpen}
        setSyncOpen={setSyncOpen}
        showToast={showToast}
        askDialog={askDialog}
        setSnapshot={setSnapshot}
      />

      <AppStage
        {...{
          prefs,
          setPrefs,
          snapshot: displaySnapshot,
          filteredItems,
          overdueItems: m.overdueItems,
          workspaceClusters: m.workspaceClusters,
          activeFocus: m.activeFocus,
          androidUi,
          focusSheetOpen: m.focusSheetOpen,
          setFocusSheetOpen: m.setFocusSheetOpen,
          askDialog,
          commitNewItem: m.commitNewItem,
          showToast,
          openNewDraftInZen,
          applyItemUpdateWithWip: m.applyItemUpdateWithWip,
          openItemInZen: m.openItemInZen,
          handleStartFocus: m.handleStartFocus,
          handleRollOverOverdue: m.handleRollOverOverdue,
          setSnapshot,
          workspaceItems,
          deskTabs: m.deskTabs,
          zenTarget,
          handleCreateTether: m.handleCreateTether,
          handleEditTether: m.handleEditTether,
          handleDeleteTether: m.handleDeleteTether,
          workspaceSessions: m.workspaceSessions,
          boardWizardPreset: m.boardWizardPreset,
          setBoardWizardPreset: m.setBoardWizardPreset,
          boardWizardOpen: m.boardWizardOpen,
          setBoardWizardOpen: m.setBoardWizardOpen,
          setSyncOpen,
          snapshotRef: m.snapshotRef,
          activeFocusUpdatedAtRef: m.activeFocusUpdatedAtRef,
          setActiveFocus: m.setActiveFocus,
          setZenTarget: m.setZenTarget,
          item: m.liveZenItem,
          saveSignal: m.saveSignal,
          zenDirtyRef: m.zenDirtyRef,
          activeFocusRef: m.activeFocusRef,
          setPreviewAttachment: m.setPreviewAttachment,
          handleSaveZenDraft: m.handleSaveZenDraft,
          attemptCloseZen: m.attemptCloseZen,
          duplicateDraftInZen: m.duplicateDraftInZen,
          recoverDeletedDraft: m.recoverDeletedDraft,
          activeFocusItem: m.activeFocusItem,
          handleHoldOrBlockFocus: m.handleHoldOrBlockFocus,
          handleCompleteFocus: m.handleCompleteFocus,
          handleContinueOvertime: m.handleContinueOvertime,
          handleExtendFocus: m.handleExtendFocus,
          handleStopFocus: m.handleStopFocus,
          activeBreak: m.activeBreak,
          breakPrompt: m.breakPrompt,
          onStartBreak: m.startBreak,
          onToggleBreak: m.toggleBreak,
          onExtendBreak: m.extendBreak,
          onDismissBreak: m.dismissBreak,
          onDismissBreakPrompt: m.dismissBreakPrompt,
          onStopAlarm: m.stopAllAlarms,
          onOpenFocusComplete: () => m.setDismissedCompletionKey(null),
        }}
      />

      {androidUi && !zenTarget && (
        <>
          <AndroidFab
            visible={prefs.view === 'tasks'}
            label="Create todo"
            onClick={() =>
              void openNewDraftInZen({ status: 'todo', vitality: 'spark' })
            }
          />
          <AndroidBottomNav
            prefs={prefs}
            setPrefs={setPrefs}
            moreSheetOpen={moreSheetOpen}
            setMoreSheetOpen={setMoreSheetOpen}
            setSyncOpen={setSyncOpen}
          />
        </>
      )}

      <SyncOverlays
        syncOpen={m.syncOpen}
        setSyncOpen={setSyncOpen}
        driveMeta={driveMeta}
        setDriveMeta={m.setDriveMeta}
        snapshot={snapshot}
        syncing={syncing}
        localOAuthConfigured={m.localOAuthConfigured}
        setLocalOAuthConfigured={m.setLocalOAuthConfigured}
        devicePrompt={m.devicePrompt}
        oauthTokenRef={m.oauthTokenRef}
        setPendingDeviceAuth={m.setPendingDeviceAuth}
        pollDeviceOnceRef={m.pollDeviceOnceRef}
        handleSyncNow={handleSyncNow}
        showToast={showToast}
      />

      <ConflictOverlay
        activeConflict={m.activeConflict}
        pendingCount={pendingConflicts.length}
        deferred={m.conflictsDeferred}
        onDefer={m.deferConflicts}
        onReopen={m.reopenConflicts}
        androidUi={androidUi}
        setPendingConflicts={m.setPendingConflicts}
        setSnapshot={setSnapshot}
        setSyncState={m.setSyncState}
        commitNewItem={m.commitNewItem}
        showToast={showToast}
      />

      <TodosModals m={m} openStorage={openStorage} />

      <AppToasts
        toast={m.toast}
        dismissToast={m.dismissToast}
        remoteCompletionNotice={m.remoteCompletionNotice}
        setRemoteCompletionNotice={m.setRemoteCompletionNotice}
        openItemInZen={m.openItemInZen}
      />
    </div>
  );
}
