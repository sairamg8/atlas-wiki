import { useEffect, useState } from 'react';

const PAST_DATE = 'Past dates cannot be selected for new tasks';

/**
 * Due date of the quick-add bar: today unless the user picks a later day. The date input keeps
 * its own draft, since a half-typed date is not one to use yet.
 */
export function useQuickAddDate(todayIso: string) {
  const [picked, setPicked] = useState(todayIso);
  const [draft, setDraft] = useState(todayIso);
  const [error, setError] = useState<string | null>(null);
  const dueDate = picked >= todayIso ? picked : todayIso;

  const use = (date: string) => {
    setError(null);
    setPicked(date);
    setDraft(date);
  };
  // At midnight only a date that is over is replaced, not a later one the user picked.
  useEffect(() => {
    if (picked < todayIso) use(todayIso);
  }, [todayIso]);

  /** Uses the draft. False when it is in the past: the error is shown then. */
  const settle = (): boolean => {
    if (draft && draft < todayIso) {
      setError(PAST_DATE);
      setDraft(dueDate);
      return false;
    }
    use(draft || todayIso);
    return true;
  };

  return {
    dueDate,
    draft,
    error,
    use,
    settle,
    reset: () => use(todayIso),
    type: (next: string) => {
      setDraft(next);
      if (!next || next >= todayIso) setError(null);
      if (next >= todayIso) setPicked(next);
    },
  };
}
