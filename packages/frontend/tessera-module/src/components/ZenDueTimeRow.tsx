import { useEffect, useState } from 'react';

import { AtlasSelect } from '@atlas/theme/AtlasSelect';
import type { TesseraItem } from '@tessera/core';
import { Bell, Clock } from 'lucide-react';
import { useLocalDayKey } from '../hooks/useLocalDayKey';

/**
 * Due time and alert-before row of the Zen editor (ZenSheetFields.tsx).
 * Owns the custom-alert mode, reset when another item opens.
 */
export function ZenDueTimeRow({
  draft,
  patchDraft,
}: {
  draft: Pick<TesseraItem, 'id' | 'dueDate' | 'dueTime' | 'alertBeforeMin'>;
  patchDraft: (patch: Partial<TesseraItem>) => void;
}) {
  const todayIso = useLocalDayKey();
  const ALERT_PRESETS = [0, 5, 10, 15, 30, 60];
  const [customAlertMode, setCustomAlertMode] = useState<boolean>(
    () =>
      draft.alertBeforeMin != null &&
      !ALERT_PRESETS.includes(draft.alertBeforeMin)
  );

  useEffect(() => {
    setCustomAlertMode(
      draft.alertBeforeMin != null &&
        !ALERT_PRESETS.includes(draft.alertBeforeMin)
    );
  }, [draft.id]);

  return (
    <div className="zen-due-row">
      <span className="zen-due-label">
        <Clock size={12} />
        <span>Time:</span>
      </span>
      <div className="zen-due-controls" style={{ flexWrap: 'wrap' }}>
        <input
          type="time"
          aria-label="Due time"
          className="inline-field zen-due-input"
          value={draft.dueTime ?? ''}
          onChange={e => {
            // A half-typed time is empty as well, but clears nothing.
            if (!e.target.value && e.target.validity.badInput) return;
            const nextTime = e.target.value || null;
            if (!nextTime) setCustomAlertMode(false);
            patchDraft({
              dueTime: nextTime,
              ...(nextTime && !draft.dueDate ? { dueDate: todayIso } : {}),
              ...(!nextTime ? { alertBeforeMin: null } : {}),
            });
          }}
        />
        {draft.dueTime && (
          <button
            type="button"
            className="tab-del-x"
            title="Clear time"
            aria-label="Clear time"
            onClick={() => {
              setCustomAlertMode(false);
              patchDraft({ dueTime: null, alertBeforeMin: null });
            }}
          >
            ✕
          </button>
        )}
        {draft.dueTime && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Bell size={12} style={{ color: 'var(--text-muted)' }} />
            <AtlasSelect
              ariaLabel="Alert before time"
              size="sm"
              value={
                draft.alertBeforeMin == null
                  ? 'none'
                  : customAlertMode ||
                      !ALERT_PRESETS.includes(draft.alertBeforeMin)
                    ? 'custom'
                    : String(draft.alertBeforeMin)
              }
              onChange={val => {
                if (val === 'none') {
                  setCustomAlertMode(false);
                  patchDraft({ alertBeforeMin: null });
                } else if (val === 'custom') {
                  setCustomAlertMode(true);
                  if (draft.alertBeforeMin == null)
                    patchDraft({ alertBeforeMin: 15 });
                } else {
                  setCustomAlertMode(false);
                  patchDraft({ alertBeforeMin: Number(val) });
                }
                if (
                  val !== 'none' &&
                  typeof Notification !== 'undefined' &&
                  Notification.permission === 'default'
                ) {
                  void Notification.requestPermission().catch(() => {});
                }
              }}
              options={[
                { value: 'none', label: 'No alert' },
                { value: '0', label: 'At time' },
                { value: '5', label: '5m before' },
                { value: '10', label: '10m before' },
                { value: '15', label: '15m before' },
                { value: '30', label: '30m before' },
                { value: '60', label: '1h before' },
                { value: 'custom', label: 'Custom…' },
              ]}
            />
            {customAlertMode && draft.alertBeforeMin != null && (
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 'var(--text-meta)',
                }}
              >
                <input
                  type="number"
                  inputMode="numeric"
                  aria-label="Custom alert minutes before due time"
                  min={0}
                  max={1440}
                  className="inline-field"
                  style={{ width: 58 }}
                  value={draft.alertBeforeMin}
                  onChange={e => {
                    const v = parseInt(e.target.value, 10);
                    patchDraft({
                      alertBeforeMin: Number.isFinite(v)
                        ? Math.min(1440, Math.max(0, v))
                        : 0,
                    });
                  }}
                />
                <span>m before</span>
              </label>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
