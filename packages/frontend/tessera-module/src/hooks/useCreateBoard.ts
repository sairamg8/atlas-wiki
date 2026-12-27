import type { ComponentProps } from 'react';
import type { NewBoardWizardModal } from '../components/Modals';
import { createLocalId } from '../services/createLocalId';
import type { TodosActions } from './useTodosActions';
import type { TodosBase } from './useTodosBase';

type CreateBoardRequest = Parameters<
  ComponentProps<typeof NewBoardWizardModal>['onCreate']
>[0];

/**
 * The New Board wizard's create action: a blank Excalidraw board, linked to
 * an existing task or to a new one made for it, then opened.
 */
export function useCreateBoard(b: TodosBase, a: TodosActions) {
  const { setSnapshot, setPrefs, setBoardWizardOpen, showToast } = b;
  const { commitNewItem } = a;

  return ({
    title,
    workspaceId,
    mode,
    taskId,
    taskKey,
    newTaskPriority,
    newTaskMinutes,
    keepOpen,
  }: CreateBoardRequest) => {
    let resolvedTaskId = taskId;
    let resolvedTaskKey = taskKey;
    if (mode === 'new_task') {
      const created = commitNewItem({
        title,
        workspaceId,
        priority: newTaskPriority,
        estimatedMin: newTaskMinutes,
        tags: ['whiteboard'],
      });
      resolvedTaskId = created.id;
      resolvedTaskKey = created.key;
    }
    const now = Date.now();
    const newBoardId = createLocalId('wb');
    setSnapshot(prev => ({
      ...prev,
      updatedAt: now,
      whiteboards: [
        ...prev.whiteboards,
        {
          id: newBoardId,
          workspaceId,
          taskId: resolvedTaskId,
          taskKey: resolvedTaskKey,
          name: title,
          sceneJson: JSON.stringify({
            elements: [],
            appState: { viewBackgroundColor: '#ffffff' },
            files: {},
          }),
          updatedAt: now,
        },
      ],
    }));
    setPrefs(p => ({
      ...p,
      activeWhiteboardId: newBoardId,
      view: 'whiteboard',
      wbCollapsedFolders: {
        ...(p.wbCollapsedFolders ?? {}),
        [workspaceId]: false,
      },
    }));
    if (!keepOpen) {
      setBoardWizardOpen(false);
    }
    showToast(
      resolvedTaskKey
        ? `Linked board to ${resolvedTaskKey}`
        : `Created standalone board "${title}"`
    );
  };
}
