import { useIsActiveView } from '@affine/core/modules/workbench';
import { useEffect } from 'react';

import type { DocExplorerContextType } from './context';

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  );
}

/**
 * Atlas: Ctrl/Cmd+A on a doc list selects every listed doc (and turns on
 * select mode) instead of selecting the page's text. In a text field it keeps
 * its normal meaning. A dialog on top (role="dialog") also keeps the default.
 * In a split view only the active side listens.
 */
export function useSelectAllDocsShortcut(context: DocExplorerContextType) {
  const isActiveView = useIsActiveView();
  useEffect(() => {
    if (!isActiveView) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'a' || !(e.ctrlKey || e.metaKey)) return;
      if (e.shiftKey || e.altKey || e.defaultPrevented) return;
      if (isTyping(e.target) || document.querySelector('[role="dialog"]'))
        return;
      // A doc with two tags is in two groups.
      const ids = [
        ...new Set(context.groups$.value.flatMap(group => group.items)),
      ];
      if (ids.length === 0) return;
      e.preventDefault();
      context.selectMode$?.next(true);
      context.selectedDocIds$.next(ids);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [context, isActiveView]);
}
