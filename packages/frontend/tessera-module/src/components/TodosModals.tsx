import { atlasBus } from '@atlas/shared';
import type { TodosModel } from '../hooks/useTodosModel';
import { AudioEngine } from '../services/audio';
import { FocusCompleteModal } from './FocusCompleteModal';
import {
  AppDialogModal,
  AttachmentPreviewModal,
  CommandPaletteModal,
  NewBoardWizardModal,
  ToneSettingsModal,
} from './Modals';

/** The Todos screen's modal dialogs; each one opens from the model's state. */
export function TodosModals({
  m,
  openStorage,
}: {
  m: TodosModel;
  openStorage: () => void;
}) {
  const {
    androidUi,
    prefs,
    setPrefs,
    snapshot,
    showToast,
    activeFocusItem,
    stopAllAlarms,
    openItemInZen,
    openNewDraftInZen,
  } = m;

  return (
    <>
      <ToneSettingsModal
        open={m.tonesOpen}
        settings={m.toneSettings}
        onClose={() => m.setTonesOpen(false)}
        onUpdate={next => setPrefs(p => ({ ...p, toneSettings: next }))}
        onPreview={next => AudioEngine.playCompletionTone(next)}
        onShowToast={showToast}
      />

      <AttachmentPreviewModal
        attachment={m.previewAttachment}
        androidUi={androidUi}
        onClose={() => m.setPreviewAttachment(null)}
      />

      <FocusCompleteModal
        open={Boolean(m.focusCompleteOpen && activeFocusItem)}
        androidUi={androidUi}
        activeFocus={m.activeFocus}
        item={activeFocusItem}
        upNextItems={m.upNextTodayItems}
        autoStartNextTask={prefs.autoStartNextTask === true}
        onToggleAutoStartNextTask={next =>
          setPrefs(p => ({ ...p, autoStartNextTask: next }))
        }
        alarmRinging={m.alarmState.ringing}
        alarmRemainingSec={m.alarmState.remainingSec}
        onStopAlarm={stopAllAlarms}
        onCompleteTask={m.completeFocusTask}
        onQuickExtend={m.handleQuickExtendFocus}
        onContinueOvertime={m.handleContinueOvertime}
        onLogAndHold={m.handleLogAndHoldFocus}
        onSwitchToTask={m.handleLogAndSwitchFocus}
        onDismiss={m.handleDismissFocusComplete}
      />

      <NewBoardWizardModal
        open={m.boardWizardOpen}
        workspaces={m.displaySnapshot.workspaces}
        items={snapshot.items}
        preset={m.boardWizardPreset}
        onClose={() => m.setBoardWizardOpen(false)}
        onCreate={m.createBoard}
      />

      <CommandPaletteModal
        open={m.cmdOpen}
        androidUi={androidUi}
        items={snapshot.items}
        expandedPlanning={Boolean(prefs.expandedPlanning)}
        onClose={() => m.setCmdOpen(false)}
        onSelectItem={item => void openItemInZen(item.id)}
        onCreateDraft={() =>
          void openNewDraftInZen({ status: 'todo', vitality: 'spark' })
        }
        onSetView={(view, tasksMode) =>
          setPrefs(p => ({ ...p, view, ...(tasksMode ? { tasksMode } : {}) }))
        }
        onToggleControls={() =>
          setPrefs(p => ({ ...p, controlsHidden: !p.controlsHidden }))
        }
        onOpenSync={openStorage}
        onOpenTones={() => m.setTonesOpen(true)}
        onOpenGlobalSettings={() => atlasBus.emit('open-global-settings')}
      />

      <AppDialogModal
        config={m.dialogConfig}
        androidUi={androidUi}
        onClose={() => m.closeDialog(null)}
        onConfirm={r => m.closeDialog(r)}
      />
    </>
  );
}
