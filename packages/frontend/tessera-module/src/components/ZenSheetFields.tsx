import {
  useLayoutEffect,
  useRef,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';

import { AtlasSelect } from '@atlas/theme/AtlasSelect';
import type {
  BoardTab,
  TaskPriority,
  TesseraItem,
  WhiteboardDoc,
} from '@tessera/core';
import { PenTool } from 'lucide-react';
import { TodoRepeatRow } from './TodoRepeatRow';
import { ZenDueDateRow } from './ZenDueDateRow';
import { ZenDueTimeRow } from './ZenDueTimeRow';
import {
  ZenBodyField,
  ZenStatusVitality,
  ZenTitleInput,
} from './ZenSheetFieldParts';

export const DURATION_OPTIONS = [15, 25, 45, 60, 90];

interface ZenSheetFieldsProps {
  draft: TesseraItem;
  isNewDraft: boolean;
  dirty: boolean;
  customMinMode: boolean;
  setCustomMinMode: Dispatch<SetStateAction<boolean>>;
  linkedBoards: WhiteboardDoc[];
  boardTabs?: BoardTab[];
  titleInputRef: RefObject<HTMLTextAreaElement | null>;
  patchDraft: (patch: Partial<TesseraItem>) => void;
  stepInput: string;
  setStepInput: (text: string) => void;
  onCommitForWhiteboard: () => Promise<TesseraItem | null>;
  onOpenLinkedWhiteboard: (item: TesseraItem) => void;
}

export function ZenSheetFields({
  draft,
  isNewDraft,
  dirty,
  customMinMode,
  setCustomMinMode,
  linkedBoards,
  boardTabs,
  titleInputRef,
  patchDraft,
  stepInput,
  setStepInput,
  onCommitForWhiteboard,
  onOpenLinkedWhiteboard,
}: ZenSheetFieldsProps) {
  const isComposingRef = useRef(false);

  useLayoutEffect(() => {
    const el = titleInputRef.current;
    if (!el) return;
    const resize = () => {
      if (isComposingRef.current) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    resize();
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      resize();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [draft.id, draft.title, titleInputRef]);

  return (
    <>
      <ZenTitleInput
        draft={draft}
        patchDraft={patchDraft}
        titleInputRef={titleInputRef}
        isComposingRef={isComposingRef}
      />
      <ZenBodyField
        draft={draft}
        patchDraft={patchDraft}
        stepInput={stepInput}
        setStepInput={setStepInput}
      />
      <ZenStatusVitality
        draft={draft}
        patchDraft={patchDraft}
        boardTabs={boardTabs}
      />

      {/* Clean FlexPomo Focus Strip: Priority + Duration Dropdown + Custom + Focus */}
      <div
        className="zen-focus-strip"
        style={{
          padding: 10,
          borderRadius: 12,
          background: 'var(--surface-2)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            fontSize: 'var(--text-meta)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>Priority:</span>
            <AtlasSelect<TaskPriority>
              ariaLabel="Priority"
              className="select-pill"
              value={draft.priority}
              onChange={val => patchDraft({ priority: val })}
              options={[
                { value: 'critical', label: '🔥 P0 Critical' },
                { value: 'high', label: '🔴 P1 High' },
                { value: 'medium', label: '🟡 P2 Normal' },
                { value: 'low', label: '🟢 P3 Low' },
              ]}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>Duration:</span>
            <AtlasSelect
              ariaLabel="Duration"
              align="right"
              className="select-pill"
              value={customMinMode ? 'custom' : String(draft.estimatedMin)}
              onChange={val => {
                if (val === 'custom') {
                  setCustomMinMode(true);
                } else {
                  setCustomMinMode(false);
                  patchDraft({ estimatedMin: Number(val) });
                }
              }}
              options={[
                ...DURATION_OPTIONS.map(m => ({
                  value: String(m),
                  label: `${m}m`,
                })),
                { value: 'custom', label: 'Custom…' },
              ]}
            />
            {customMinMode && (
              <input
                type="number"
                inputMode="numeric"
                aria-label="Custom duration in minutes"
                min={1}
                max={480}
                className="inline-field"
                style={{ width: 60 }}
                value={draft.estimatedMin || ''}
                onChange={e => {
                  const v = e.target.value;
                  patchDraft({
                    estimatedMin:
                      v === ''
                        ? 0
                        : Math.min(480, Math.max(0, parseInt(v, 10) || 0)),
                  });
                }}
                onBlur={() =>
                  patchDraft({
                    estimatedMin: Math.min(
                      480,
                      Math.max(1, draft.estimatedMin || 25)
                    ),
                  })
                }
              />
            )}
          </div>
        </div>

        <ZenDueDateRow
          draft={draft}
          isNewDraft={isNewDraft}
          patchDraft={patchDraft}
        />

        <ZenDueTimeRow draft={draft} patchDraft={patchDraft} />

        <TodoRepeatRow draft={draft} patchDraft={patchDraft} />

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="pill-btn"
            style={{ fontSize: 'var(--text-meta)' }}
            onClick={() => {
              void (async () => {
                const target =
                  isNewDraft || dirty ? await onCommitForWhiteboard() : draft;
                if (!target) return;
                onOpenLinkedWhiteboard(target);
              })();
            }}
          >
            <PenTool size={12} />
            <span>
              {linkedBoards.length
                ? `Whiteboards (${linkedBoards.length})`
                : '+ Linked Whiteboard'}
            </span>
          </button>
        </div>
      </div>
    </>
  );
}
