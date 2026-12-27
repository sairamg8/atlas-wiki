import { IconButton } from '@affine/component';
import { PausePanelIcon, PlayIcon } from '@blocksuite/icons/rc';
import {
  FOCUS_CHANGED_EVENT,
  type FocusGlance,
  readFocusGlance,
  toggleFocusFromShell,
} from '@tessera/module/services/focusRemote';
import { useEffect, useState } from 'react';

import * as styles from './todos-focus-timer.css';

function sameGlance(a: FocusGlance | null, b: FocusGlance | null) {
  if (!a || !b) return a === b;
  return (
    a.itemId === b.itemId &&
    a.title === b.title &&
    a.clock === b.clock &&
    a.running === b.running &&
    a.timeUp === b.timeUp
  );
}

/**
 * The running Todos focus, read from storage once a second and at once on a
 * write from any window. Null when no focus exists.
 */
export function useFocusGlance(): FocusGlance | null {
  const [glance, setGlance] = useState(readFocusGlance);
  useEffect(() => {
    const refresh = () =>
      setGlance(prev => {
        const next = readFocusGlance();
        return sameGlance(prev, next) ? prev : next;
      });
    const timer = window.setInterval(refresh, 1000);
    window.addEventListener('storage', refresh);
    window.addEventListener(FOCUS_CHANGED_EVENT, refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', refresh);
      window.removeEventListener(FOCUS_CHANGED_EVENT, refresh);
    };
  }, []);
  return glance;
}

/**
 * Atlas: the right side of the sidebar's Todos entry while a focus exists:
 * time left (or +mm:ss OT) and one button that pauses / resumes, or starts
 * overtime once time is up.
 */
export const TodosFocusPostfix = ({ glance }: { glance: FocusGlance }) => {
  const label = glance.timeUp
    ? 'Start overtime'
    : glance.running
      ? 'Pause focus'
      : 'Resume focus';
  return (
    <div className={styles.postfix} data-testid="sidebar-todos-focus-timer">
      <span
        className={styles.clock}
        data-running={glance.running}
        data-overtime={glance.overtime}
        data-time-up={glance.timeUp}
      >
        {glance.timeUp ? "Time's up" : glance.clock}
      </span>
      <IconButton
        size="16"
        tooltip={label}
        aria-label={label}
        data-testid="sidebar-todos-focus-toggle"
        onClick={e => {
          // Inside the entry's link: toggle without navigating to Todos.
          e.preventDefault();
          toggleFocusFromShell();
        }}
      >
        {glance.running ? <PausePanelIcon /> : <PlayIcon />}
      </IconButton>
    </div>
  );
};
