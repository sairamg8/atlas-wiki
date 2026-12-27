import { atlasBus } from '@atlas/shared';

/**
 * Shell hooks for the host app (core), which does not depend on @atlas/shared itself.
 * Todos asks for its settings with the bus event `open-global-settings` (Settings lens, Android
 * "more" sheet, command palette); the host opens Global Settings › Todos.
 */
export function onOpenTodosSettings(listener: () => void): () => void {
  return atlasBus.on('open-global-settings', listener);
}
