import type { ChecklistItem } from '@tessera/core';
import { X } from 'lucide-react';

import { addTypedStep } from './zenTagUtils';

/**
 * Subtasks of a todo: tick, rename, remove, and add with Enter. The text of a
 * new one belongs to the parent, which must save it even when it is not added yet.
 */
export function TodoStepsField({
  steps,
  onChange,
  newText,
  onNewText,
}: {
  steps: ChecklistItem[];
  onChange: (steps: ChecklistItem[]) => void;
  newText: string;
  onNewText: (text: string) => void;
}) {
  const patchStep = (id: string, patch: Partial<ChecklistItem>) =>
    onChange(steps.map(s => (s.id === id ? { ...s, ...patch } : s)));
  const add = () => {
    if (!newText.trim()) return;
    onChange(addTypedStep(steps, newText));
    onNewText('');
  };

  return (
    <div className="todo-steps">
      {steps.map((step, idx) => (
        <div key={step.id} className="todo-step">
          <input
            type="checkbox"
            aria-label={`Mark subtask ${idx + 1} ${step.done ? 'incomplete' : 'complete'}`}
            checked={step.done}
            onChange={() => patchStep(step.id, { done: !step.done })}
          />
          <input
            type="text"
            aria-label={`Subtask ${idx + 1}`}
            className="inline-field"
            value={step.text}
            onChange={e => patchStep(step.id, { text: e.target.value })}
          />
          <button
            type="button"
            className="tab-del-x"
            aria-label={`Remove subtask ${idx + 1}`}
            onClick={() => onChange(steps.filter(s => s.id !== step.id))}
          >
            <X size={12} />
          </button>
        </div>
      ))}
      <input
        type="text"
        aria-label="New subtask"
        className="inline-field"
        enterKeyHint="done"
        placeholder="Add a subtask and press Enter"
        value={newText}
        onChange={e => onNewText(e.target.value)}
        onBlur={add}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            add();
          }
        }}
      />
    </div>
  );
}
