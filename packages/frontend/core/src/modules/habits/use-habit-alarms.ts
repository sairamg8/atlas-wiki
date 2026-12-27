import { notify } from '@affine/component';
import { useTodosContext } from '@tessera/module/hooks/useTodosSync';
import { AudioEngine } from '@tessera/module/services/audio';
import {
  addHabitPresses,
  setHabitReminders,
  waitingHabitPresses,
} from '@tessera/module/services/habitReminders';
import { isAndroidNative } from '@tessera/module/services/native/tauriAndroidAdapter';
import {
  forHost,
  type NativeTaskReminder,
  SNOOZE_MIN,
} from '@tessera/module/services/taskReminders';
import { useLiveData, useService } from '@toeverything/infra';
import { useEffect, useRef } from 'react';

import { WorkspaceService, WorkspacesService } from '../workspace';
import { connectHabitAlarms, takeNewRings } from './alarms';
import { allHabitAlerts } from './alerts';
import { HabitsService } from './services/habits';

const CHECK_MS = 15_000;

/** For the open workspace. */
export function useWorkspaceHabitAlarms() {
  const { workspace } = useService(WorkspaceService);
  const habits = useService(HabitsService);
  useEffect(
    () => connectHabitAlarms(workspace.id, habits),
    [habits, workspace]
  );
}

/** For the whole app: hands the alarms of all workspaces to the host, and shows them in the app. */
export function useHabitAlarms() {
  const { list } = useService(WorkspacesService);
  const workspaces = useLiveData(list.workspaces$);
  const loading = useLiveData(list.isRevalidating$);
  const { prefs, nativeRemindersRef } = useTodosContext();
  const tone = useRef(prefs.toneSettings);
  tone.current = prefs.toneSettings;

  useEffect(() => {
    const known = loading ? null : workspaces.map(workspace => workspace.id);
    const alerts = (now: number) =>
      allHabitAlerts(known, waitingHabitPresses(), now);
    setHabitReminders(now => forHost(alerts(now), now));

    const check = () => {
      // Another tab shows it, or this one once the user is back.
      if (document.hidden) return;
      const now = Date.now();
      const rings = takeNewRings(alerts(now), now);
      rings.forEach(showRing);
      // The Android notification already rings.
      if (rings.length && !(nativeRemindersRef.current && isAndroidNative()))
        AudioEngine.playCompletionTone(tone.current);
    };
    check();
    const timer = setInterval(check, CHECK_MS);
    return () => clearInterval(timer);
  }, [loading, nativeRemindersRef, workspaces]);
}

function showRing({ id, title, body }: NativeTaskReminder) {
  notify(
    {
      title,
      message: body,
      actions: [
        {
          key: 'done',
          label: 'Done',
          onClick: () => addHabitPresses([{ id, action: 'done' }]),
        },
        {
          key: 'snooze',
          label: `Snooze ${SNOOZE_MIN} min`,
          onClick: () =>
            addHabitPresses([
              {
                id,
                action: 'snooze',
                untilMs: Date.now() + SNOOZE_MIN * 60_000,
              },
            ]),
        },
      ],
    },
    { id, duration: 10_000 }
  );
}
