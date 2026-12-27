import { useCreateBoard } from './useCreateBoard';
import { useTodosActions } from './useTodosActions';
import { type TodosBaseInput, useTodosBase } from './useTodosBase';
import { useTodosFocus } from './useTodosFocus';
import { useTodosLifecycle } from './useTodosLifecycle';
import { useTodosPlatform } from './useTodosPlatform';

/**
 * Everything the Todos screen renders from, built in five layers that each
 * read the ones before (hooks run in this fixed order every render):
 * base (sync context, view state) -> focus (ticker, alerts, shortcuts) ->
 * actions (items, editor, focus actions) -> lifecycle (carry-forward, up
 * next, Atlas bridge) -> platform (Android, native notification actions).
 */
export function useTodosModel(input: TodosBaseInput) {
  const base = useTodosBase(input);
  const focus = useTodosFocus(base);
  const actions = useTodosActions(base, focus);
  const lifecycle = useTodosLifecycle(base, focus, actions);
  const platform = useTodosPlatform(base, focus, actions, lifecycle);
  const createBoard = useCreateBoard(base, actions);
  return {
    ...base,
    ...focus,
    ...actions,
    ...platform,
    ...lifecycle,
    createBoard,
  };
}

export type TodosModel = ReturnType<typeof useTodosModel>;
