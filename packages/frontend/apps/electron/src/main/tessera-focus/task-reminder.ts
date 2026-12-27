export interface TaskReminder {
  id: string;
  /** Epoch ms when the notification should show. */
  atMs: number;
  title: string;
  body: string;
  /** Minutes between rings; 0 = ring once. */
  everyMin: number;
  /** End of the repeated rings. */
  untilMs: number;
  /** Seven times 0 or 1, Monday first: it comes again on the next of these days. Empty: it does not. */
  days: string;
  /**
   * When it rings next. Null once it is shown or too old to show: it stays in the list and on disk
   * so it is never shown again.
   */
  nextMs: number | null;
}

// Same limit as Android: only what came due in the last day is still worth showing.
export const MISSED_LIMIT_MS = 24 * 60 * 60 * 1000;
