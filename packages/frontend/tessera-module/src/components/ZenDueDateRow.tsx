import { useEffect, useState } from "react";
import type { TesseraItem } from "@tessera/core";
import { formatDueDateLabel, isItemOverdue, shiftLocalIsoDate } from "@tessera/core";
import { Calendar } from "lucide-react";
import { useLocalDayKey } from "../hooks/useLocalDayKey";

interface Props {
  draft: TesseraItem;
  isNewDraft: boolean;
  patchDraft: (patch: Partial<TesseraItem>) => void;
}

export function ZenDueDateRow({ draft, isNewDraft, patchDraft }: Props) {
  const todayIso = useLocalDayKey();
  const [dateError, setDateError] = useState<string | null>(null);
  const [dateDraft, setDateDraft] = useState<string>(draft.dueDate ?? "");
  const tomorrowIso = shiftLocalIsoDate(todayIso, 1);
  const overdue = isItemOverdue(draft);
  const dueMeta = formatDueDateLabel(draft.dueDate, { completed: draft.status === "done" });
  const enforceFutureMin = isNewDraft || draft.status !== "done";

  useEffect(() => {
    setDateError(null);
    setDateDraft(draft.dueDate ?? "");
  }, [draft.id, draft.dueDate]);

  const applyDueDate = (nextDate: string | null) => {
    if (nextDate && enforceFutureMin && nextDate < todayIso) {
      setDateError("Due date cannot be in the past");
      setDateDraft(draft.dueDate ?? "");
      return;
    }
    setDateError(null);
    setDateDraft(nextDate ?? "");
    // "Today" on a carried todo makes today its chosen day.
    const clearCarried = nextDate === null || nextDate >= todayIso;
    patchDraft({
      dueDate: nextDate,
      ...(clearCarried ? { carriedFromDate: null } : {}),
      // Without a date there is nothing to repeat from, and no reminder rings.
      ...(nextDate === null
        ? { repeat: null, repeatDay: null, dueTime: null, alertBeforeMin: null, alertEveryMin: null }
        : {})
    });
  };

  return (
      <div className="zen-due-row">
        <span className="zen-due-label">
          <Calendar size={12} />
          <span>Due:</span>
        </span>
        <div className="zen-due-controls">
          <button
            type="button"
            className={`ws-tab ${draft.dueDate === todayIso ? "active" : ""}`}
            style={{ fontSize: "var(--text-micro)", padding: "2px 8px" }}
            onClick={() => applyDueDate(todayIso)}
          >
            Today
          </button>
          <button
            type="button"
            className={`ws-tab ${draft.dueDate === tomorrowIso ? "active" : ""}`}
            style={{ fontSize: "var(--text-micro)", padding: "2px 8px" }}
            onClick={() => applyDueDate(tomorrowIso)}
          >
            Tomorrow
          </button>
          <input
            type="date"
            aria-label="Due date"
            min={enforceFutureMin ? todayIso : undefined}
            className={`inline-field zen-due-input ${overdue ? "overdue" : ""}`}
            value={dateDraft}
            onChange={(e) => {
              const next = e.target.value;
              setDateDraft(next);
              // A half-typed date is empty as well, but clears nothing.
              if (!next && e.target.validity.badInput) return;
              if (!next || !enforceFutureMin || next >= todayIso) applyDueDate(next || null);
            }}
            onBlur={(e) => {
              if (e.target.validity.badInput) setDateDraft(draft.dueDate ?? "");
              if (dateDraft && enforceFutureMin && dateDraft < todayIso) {
                setDateError("Due date cannot be in the past");
                setDateDraft(draft.dueDate ?? "");
              }
            }}
          />
          {draft.dueDate && (
            <button
              type="button"
              className="tab-del-x"
              title="Clear due date"
              aria-label="Clear due date"
              onClick={() => applyDueDate(null)}
            >
              ✕
            </button>
          )}
          {overdue && (
            <span className="due-badge overdue">{dueMeta.label}</span>
          )}
          {dateError && (
            <span className="zen-title-error" role="alert">{dateError}</span>
          )}
        </div>
      </div>
  );
}
