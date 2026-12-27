import type { ComponentType } from 'react';
import { type TodosToolbarProps, TodosScreen } from './components/TodosScreen';
import { useTodosModel } from './hooks/useTodosModel';
import type { WorkspaceScope } from './services/workspaceScopes';

export type { TodosToolbarProps } from './components/TodosScreen';

interface TodosProps {
  syncAll?: () => Promise<void>;
  directory: readonly WorkspaceScope[];
  dark: boolean;
  isActive: boolean;
  Toolbar: ComponentType<TodosToolbarProps>;
  openStorage: () => void;
  createWorkspace: () => void;
}

/**
 * The Todos app inside Atlas. State and behaviour: hooks/useTodosModel.ts
 * (five layers). Rendering: components/TodosScreen.tsx.
 */
export function Todos({
  syncAll,
  isActive,
  dark,
  directory,
  Toolbar,
  openStorage,
  createWorkspace,
}: TodosProps) {
  const m = useTodosModel({ syncAll, directory, dark, isActive });
  return (
    <TodosScreen
      m={m}
      Toolbar={Toolbar}
      openStorage={openStorage}
      createWorkspace={createWorkspace}
    />
  );
}
