import type { Workspace } from '@affine/core/modules/workspace';
import { getGDriveSyncEnabled } from '@affine/core/modules/workspace-engine/impls/gdrive-config';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

import { type Activity, type Report, watchWorkspace } from './prefetch';

type Entry = Activity & { id: string; time: number };

export function useActivity() {
  const [rows, setRows] = useState<Entry[]>([]);
  const [events, setEvents] = useState<Entry[]>([]);
  const report = useCallback<Report>((id, activity) => {
    const next = { ...activity, id, time: Date.now() };
    setRows(previous => {
      const last = previous.find(r => r.id === id);
      if (
        last?.detail === next.detail &&
        last.state === next.state &&
        last.label === next.label
      )
        return previous;
      return [...previous.filter(r => r.id !== id), next];
    });
    if (activity.state === 'error') {
      setEvents(previous =>
        previous[0]?.id === id && previous[0].detail === next.detail
          ? previous
          : [next, ...previous].slice(0, 10)
      );
    }
  }, []);
  const clear = useCallback(() => {
    setRows([]);
    setEvents([]);
  }, []);
  const remove = useCallback((id: string) => {
    setRows(previous =>
      previous.some(r => r.id === id)
        ? previous.filter(r => r.id !== id)
        : previous
    );
  }, []);
  return { rows, events, report, clear, remove };
}

export const DriveActivity = createContext<{
  rows: Entry[];
  events: Entry[];
  report: Report;
  remove?: (id: string) => void;
  onRemoteWorkspaceDeleted?: (workspaceId: string) => void;
  running: boolean;
  online: boolean;
  syncAll?: () => Promise<void>;
}>({ rows: [], events: [], report: () => {}, running: false, online: false });

export const useDriveActivity = () => useContext(DriveActivity);

export function WorkspaceActivity({ workspace }: { workspace: Workspace }) {
  const { report, onRemoteWorkspaceDeleted } = useDriveActivity();
  useEffect(() => {
    if (workspace.flavour !== 'local' || !getGDriveSyncEnabled(workspace.id))
      return;
    return watchWorkspace(workspace, (id, activity) => {
      if (
        activity.state === 'error' &&
        activity.detail.includes('deleted on Google Drive')
      ) {
        onRemoteWorkspaceDeleted?.(id);
        return;
      }
      report(id, activity);
    });
  }, [onRemoteWorkspaceDeleted, report, workspace]);
  return null;
}
