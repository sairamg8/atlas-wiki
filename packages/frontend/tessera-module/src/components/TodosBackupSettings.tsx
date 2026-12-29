import { useRef, useState } from 'react';
import { errorText } from '@atlas/shared';
import { Download, Upload } from 'lucide-react';

import { allocateNextKeyNum } from '../hooks/useItemCreation';
import { useSnapshotRestore } from '../hooks/useSnapshotRestore';
import { useTodosContext } from '../hooks/useTodosSync';
import { exportBackupFile, isAndroidNative } from '../services/storage';
import {
  parseTodosBackup,
  todosBackupFileName,
  todosBackupJson,
} from '../services/todosBackup';
import { SETTINGS_CARD_STYLE, SETTINGS_ROW_STYLE } from './settingsStyles';

const live = (items: readonly { deletedAt?: number | null }[]) =>
  items.filter(item => !item.deletedAt).length;
const count = (n: number) => `${n} ${n === 1 ? 'todo' : 'todos'}`;

/** Save all todos as one file, and read them back. A workspace backup does not hold them. */
export function TodosBackupSettings({
  onShowToast,
}: {
  onShowToast?: (message: string) => void;
}) {
  const todos = useTodosContext();
  const restore = useSnapshotRestore({
    ...todos,
    setZenTarget: () => {},
    allocateNextKeyNum,
  });
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<{ json: string; items: number } | null>(
    null
  );

  const run = async (work: () => Promise<void>, failed: string) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(`${failed} ${errorText(err, '')}`.trim());
    } finally {
      setBusy(false);
    }
  };
  const save = () =>
    run(async () => {
      const json = await todosBackupJson(
        todos.snapshotRef.current,
        todos.activeFocusRef.current,
        todos.activeFocusUpdatedAtRef.current
      );
      await exportBackupFile(todosBackupFileName(), json);
    }, 'The todos could not be exported.');
  const read = (file: File) =>
    run(async () => {
      const json = await file.text();
      const backup = parseTodosBackup(json);
      if (backup) setChosen({ json, items: live(backup.items) });
      else setError(`"${file.name}" is not a todos backup. Nothing changed.`);
    }, `"${file.name}" could not be read.`);
  const replace = () => {
    if (!chosen) return;
    const items = restore(chosen.json);
    setChosen(null);
    if (items !== null) onShowToast?.(`${count(items)} imported`);
  };

  const now = live(todos.snapshot.items);
  return (
    <div style={SETTINGS_CARD_STYLE}>
      <h3
        style={{ margin: 0, fontSize: 'var(--text-title)', lineHeight: 1.25 }}
      >
        Backup
      </h3>
      <p
        style={{
          margin: 0,
          fontSize: 'var(--fs-secondary)',
          color: 'var(--text-secondary)',
        }}
      >
        Todos belong to all workspaces together, so the backup of one workspace
        does not contain them. Save them here as a file of their own.
      </p>
      {chosen ? (
        <div style={SETTINGS_ROW_STYLE} role="alert">
          <span style={{ flex: '1 1 220px', minWidth: 0 }}>
            Replace the {count(now)} you have now with the {count(chosen.items)}{' '}
            from this file?
            {todos.driveMeta.connected
              ? ' Your other devices change with the next sync.'
              : ''}
          </span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="primary-btn" onClick={replace}>
              Replace
            </button>
            <button
              type="button"
              className="pill-btn"
              onClick={() => setChosen(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="pill-btn"
            disabled={busy}
            onClick={() => void save()}
          >
            <Download size={14} aria-hidden /> Export todos
          </button>
          <button
            type="button"
            className="pill-btn"
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            <Upload size={14} aria-hidden /> Import todos
          </button>
          <input
            ref={picker}
            type="file"
            style={{ display: 'none' }}
            aria-label="Todos backup file"
            // Android file apps hide .json files that they do not know.
            accept={isAndroidNative() ? undefined : '.json,application/json'}
            onChange={e => {
              const file = e.target.files?.[0];
              // The same file can be chosen again.
              e.target.value = '';
              if (file) void read(file);
            }}
          />
        </div>
      )}
      {error && (
        <p
          role="alert"
          style={{
            margin: 0,
            fontSize: 'var(--fs-secondary)',
            color: 'var(--danger)',
            overflowWrap: 'anywhere',
          }}
        >
          {error}
        </p>
      )}
    </div>
  );
}
