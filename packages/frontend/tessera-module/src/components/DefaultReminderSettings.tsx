import { AtlasSelect } from '@atlas/theme/AtlasSelect';
import type { AppPreferences } from '@tessera/core';
import { AlarmClock } from 'lucide-react';
import { DEFAULT_REMINDER_MIN } from '../services/defaultReminder';
import { SETTINGS_CARD_STYLE, SETTINGS_ROW_STYLE } from './settingsStyles';

const OPTIONS = [
  { value: 'off', label: 'Off' },
  { value: '5', label: '5 min before' },
  { value: '10', label: '10 min before' },
  { value: '15', label: '15 min before' },
  { value: '30', label: '30 min before' },
  { value: '60', label: '1 hour before' },
];

/** Stored value: 0 = automatic reminders off; undefined (never set) = the default lead time. */
function toPref(value: string): number {
  return value === 'off' ? 0 : Number(value);
}

function toChoice(pref: number | null | undefined): string {
  if (pref === undefined) return String(DEFAULT_REMINDER_MIN);
  if (!pref || pref < 0) return 'off';
  return String(pref);
}

interface DefaultReminderSettingsProps {
  prefs: AppPreferences;
  onUpdatePrefs: (updater: (prev: AppPreferences) => AppPreferences) => void;
}

/** Todos settings › Focus & Alerts: the reminder a new todo with a future due time gets. */
export function DefaultReminderSettings({
  prefs,
  onUpdatePrefs,
}: DefaultReminderSettingsProps) {
  const choice = toChoice(prefs.defaultReminderMin);
  const options = OPTIONS.some(o => o.value === choice)
    ? OPTIONS
    : [...OPTIONS, { value: choice, label: `${choice} min before` }];
  return (
    <div style={SETTINGS_CARD_STYLE}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <AlarmClock size={17} color="var(--accent-primary)" />
        <h3
          style={{ margin: 0, fontSize: 'var(--text-title)', lineHeight: 1.25 }}
        >
          Reminders
        </h3>
      </div>
      <div style={SETTINGS_ROW_STYLE}>
        <span>Default reminder for new todos with a due time</span>
        <AtlasSelect
          ariaLabel="Default reminder"
          align="right"
          className="select-pill"
          value={choice}
          onChange={val =>
            onUpdatePrefs(p => ({ ...p, defaultReminderMin: toPref(val) }))
          }
          options={options}
        />
      </div>
    </div>
  );
}
