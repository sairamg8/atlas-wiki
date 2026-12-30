import { atlasBus } from '@atlas/shared';
import type { AppPreferences, UiDensityMode } from '@tessera/core';
import { Layers } from 'lucide-react';
import { SETTINGS_CARD_STYLE, SETTINGS_ROW_STYLE } from './settingsStyles';

interface WorkflowLayoutSettingsProps {
  prefs: AppPreferences;
  onUpdatePrefs: (updater: (prev: AppPreferences) => AppPreferences) => void;
}

/** Todos settings › Layout: density, editor font, WIP and auto-start rules, carry-over. */
export function WorkflowLayoutSettings({
  prefs,
  onUpdatePrefs,
}: WorkflowLayoutSettingsProps) {
  const cardStyle = SETTINGS_CARD_STYLE;
  const rowStyle = SETTINGS_ROW_STYLE;
  return (
    <div style={cardStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Layers size={17} color="var(--accent-primary)" />
        <h3
          style={{ margin: 0, fontSize: 'var(--text-title)', lineHeight: 1.25 }}
        >
          Workflow &amp; Layout
        </h3>
      </div>

      <div style={rowStyle}>
        <span>UI Density</span>
        <div
          className="theme-choice-group"
          role="group"
          aria-label="UI Density"
        >
          {(
            [
              { key: 'compact', label: 'Compact' },
              { key: 'default', label: 'Default' },
              { key: 'large', label: 'Large' },
            ] as Array<{ key: UiDensityMode; label: string }>
          ).map(opt => {
            const active = (prefs.uiDensity ?? 'default') === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                className={`theme-choice${active ? ' active' : ''}`}
                aria-pressed={active}
                onClick={() =>
                  onUpdatePrefs(p => ({ ...p, uiDensity: opt.key }))
                }
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <label style={rowStyle}>
        <span>Editor Font Size ({prefs.docFontSize ?? 16}px)</span>
        <input
          type="range"
          min={13}
          max={22}
          step={1}
          aria-label="Editor Font Size"
          value={prefs.docFontSize ?? 16}
          onChange={e =>
            onUpdatePrefs(p => ({
              ...p,
              docFontSize: Number(e.target.value) || 16,
            }))
          }
        />
      </label>

      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 'var(--fs-secondary)',
          cursor: 'pointer',
        }}
      >
        <input
          type="checkbox"
          checked={prefs.singleWipMode !== false}
          onChange={e =>
            onUpdatePrefs(p => ({ ...p, singleWipMode: e.target.checked }))
          }
        />
        <span>
          Single-WIP Auto-Hold (automatically pause &amp; hold previous In
          Progress task)
        </span>
      </label>

      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 'var(--fs-secondary)',
          cursor: 'pointer',
        }}
      >
        <input
          type="checkbox"
          checked={prefs.autoStartNewTasks === true}
          onChange={e =>
            onUpdatePrefs(p => ({ ...p, autoStartNewTasks: e.target.checked }))
          }
        />
        <span>Auto-start new tasks when focus is idle</span>
      </label>
      <p
        style={{
          margin: '-8px 0 0 26px',
          fontSize: 'var(--text-meta)',
          color: 'var(--text-secondary)',
        }}
      >
        Default when adding a task while no focus session is active (can also be
        toggled per task while creating).
      </p>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          marginTop: 6,
        }}
      >
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 'var(--fs-secondary)',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={prefs.autoStartNextTask === true}
            onChange={e =>
              onUpdatePrefs(p => ({
                ...p,
                autoStartNextTask: e.target.checked,
              }))
            }
          />
          <span>Auto-start next task when completing focus</span>
        </label>
        {prefs.autoStartNextTask === true && (
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 'var(--text-meta)',
              color: 'var(--text-secondary)',
            }}
          >
            <span>after</span>
            <select
              className="inline-field"
              value={prefs.autoStartNextDelaySec ?? 10}
              onChange={e =>
                onUpdatePrefs(p => ({
                  ...p,
                  autoStartNextDelaySec: Number(e.target.value) || 10,
                }))
              }
            >
              <option value={5}>5s</option>
              <option value={10}>10s</option>
              <option value={15}>15s</option>
              <option value={30}>30s</option>
              <option value={60}>60s</option>
            </select>
          </label>
        )}
      </div>
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 'var(--fs-secondary)',
          cursor: 'pointer',
          marginTop: 6,
        }}
      >
        <input
          type="checkbox"
          checked={prefs.expandedPlanning === true}
          onChange={e =>
            onUpdatePrefs(p => ({
              ...p,
              expandedPlanning: e.target.checked,
              ...(!e.target.checked && p.view === 'desk'
                ? { view: 'tasks' }
                : {}),
            }))
          }
        />
        <span>
          Expanded Planning (enable Desk &amp; sequence linking in Todos)
        </span>
      </label>

      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 'var(--fs-secondary)',
          cursor: 'pointer',
        }}
      >
        <input
          type="checkbox"
          checked={prefs.autoCarryForwardTodos !== false}
          onChange={e => {
            const enabled = e.target.checked;
            try {
              localStorage.setItem(
                'tessera_auto_carry_todos_v1',
                enabled ? 'true' : 'false'
              );
            } catch {
              // Ignore storage write errors
            }
            atlasBus.emit('todos-carryover-setting-changed', { enabled });
            onUpdatePrefs(p => ({ ...p, autoCarryForwardTodos: enabled }));
          }}
        />
        <span>Auto-carry forward unfinished tasks to Today</span>
      </label>

      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 'var(--fs-secondary)',
          cursor: 'pointer',
        }}
      >
        <input
          type="checkbox"
          checked={prefs.controlsHidden}
          onChange={e =>
            onUpdatePrefs(p => ({ ...p, controlsHidden: e.target.checked }))
          }
        />
        <span>Hide Top Controls (shortcut: H)</span>
      </label>
    </div>
  );
}
