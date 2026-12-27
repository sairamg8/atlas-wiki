import type { MutableRefObject, RefObject } from 'react';
import { AtlasSelect } from '@atlas/theme/AtlasSelect';
import type {
  BoardTab,
  TaskStatus,
  TesseraItem,
  VitalityState,
} from '@tessera/core';
import { buildStatusOptions } from '@tessera/core';
import { TodoStepsField } from './TodoStepsField';

interface PatchProps {
  draft: TesseraItem;
  patchDraft: (patch: Partial<TesseraItem>) => void;
}

export function ZenTitleInput({
  draft,
  patchDraft,
  titleInputRef,
  isComposingRef,
}: PatchProps & {
  titleInputRef: RefObject<HTMLTextAreaElement | null>;
  isComposingRef: MutableRefObject<boolean>;
}) {
  return (
    <textarea
      ref={titleInputRef}
      rows={1}
      className="zen-title-input"
      aria-label="Task title"
      value={draft.title}
      placeholder="Task title"
      onCompositionStart={() => {
        isComposingRef.current = true;
      }}
      onCompositionEnd={e => {
        isComposingRef.current = false;
        const raw = e.currentTarget.value;
        const cleaned = /[\r\n]/.test(raw) ? raw.replace(/[\r\n]+/g, ' ') : raw;
        if (cleaned !== draft.title) {
          patchDraft({ title: cleaned });
        }
        const el = titleInputRef.current;
        if (el) {
          el.style.height = 'auto';
          el.style.height = `${el.scrollHeight}px`;
        }
      }}
      onChange={e => {
        const raw = e.target.value;
        const composing =
          isComposingRef.current ||
          Boolean((e.nativeEvent as InputEvent | undefined)?.isComposing);
        if (composing) {
          patchDraft({ title: raw });
          return;
        }
        patchDraft({
          title: /[\r\n]/.test(raw) ? raw.replace(/[\r\n]+/g, ' ') : raw,
        });
      }}
      onKeyDown={e => {
        if (
          e.key === 'Enter' &&
          !e.nativeEvent.isComposing &&
          !isComposingRef.current
        ) {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      style={{
        border: 'none',
        background: 'transparent',
        outline: 'none',
        fontFamily: 'var(--font-display)',
        fontSize: 'var(--text-headline)',
        fontWeight: 600,
        lineHeight: 1.25,
        width: '100%',
        resize: 'none',
        overflow: 'hidden',
      }}
    />
  );
}

export function ZenBodyField({
  draft,
  patchDraft,
  stepInput,
  setStepInput,
}: PatchProps & { stepInput: string; setStepInput: (text: string) => void }) {
  return (
    <>
      <div className="zen-body-field">
        <label className="zen-body-label" htmlFor="zen-description">
          Description
        </label>
        <textarea
          id="zen-description"
          rows={8}
          className="inline-field zen-description"
          style={{
            fontSize: 'var(--doc-font-size)',
            lineHeight: 1.65,
            resize: 'vertical',
          }}
          placeholder="Describe the task…"
          value={draft.body}
          onChange={e => patchDraft({ body: e.target.value })}
        />
      </div>
      <TodoStepsField
        steps={draft.items ?? []}
        onChange={items => patchDraft({ items })}
        newText={stepInput}
        onNewText={setStepInput}
      />
    </>
  );
}

export function ZenStatusVitality({
  draft,
  patchDraft,
  boardTabs,
}: PatchProps & { boardTabs?: BoardTab[] }) {
  const statusOptions = buildStatusOptions(boardTabs);
  const hasCurrentStatus = statusOptions.some(s => s.key === draft.status);
  return (
    <div className="zen-two-col">
      <div
        style={{
          fontSize: 'var(--text-meta)',
          color: 'var(--text-secondary)',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          minWidth: 0,
        }}
      >
        <span>Workflow Status</span>
        <AtlasSelect<TaskStatus>
          ariaLabel="Workflow Status"
          fullWidth
          className="status-select"
          dataS={draft.status}
          value={draft.status}
          onChange={val => patchDraft({ status: val })}
          options={[
            ...statusOptions.map(s => ({
              value: s.key as TaskStatus,
              label: s.label,
            })),
            ...(hasCurrentStatus
              ? []
              : [{ value: draft.status, label: draft.status }]),
          ]}
        />
      </div>
      <div
        style={{
          fontSize: 'var(--text-meta)',
          color: 'var(--text-secondary)',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          minWidth: 0,
        }}
      >
        <span>Knowledge Vitality</span>
        <AtlasSelect<VitalityState>
          ariaLabel="Knowledge Vitality"
          fullWidth
          className="select-pill"
          value={draft.vitality}
          onChange={val => patchDraft({ vitality: val })}
          options={[
            { value: 'spark', label: '✦ Spark' },
            { value: 'active', label: '● Active' },
            { value: 'crystallized', label: '◆ Crystallized' },
            { value: 'patina', label: '◌ Patina' },
          ]}
        />
      </div>
    </div>
  );
}
