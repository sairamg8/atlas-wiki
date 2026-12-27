/** While edits flow (here or from another device): near real time. */
export const ACTIVE_POLL_MS = 2_000;
/** Visible but nothing changed for ACTIVE_WINDOW_MS. */
export const IDLE_POLL_MS = 5_000;
/** App in the background. */
export const HIDDEN_POLL_MS = 30_000;
export const ACTIVE_WINDOW_MS = 2 * 60 * 1000;
/** Longest wait between failed polls while visible / hidden. */
export const VISIBLE_BACKOFF_CAP_MS = 30_000;
const HIDDEN_BACKOFF_CAP_MS = 120_000;

/** Wait for the next poll after some failed ones in a row. */
export function backoff(baseDelay: number, failures: number, hidden: boolean) {
  const cap = hidden ? HIDDEN_BACKOFF_CAP_MS : VISIBLE_BACKOFF_CAP_MS;
  return Math.max(
    baseDelay,
    Math.min(cap, baseDelay * 2 ** Math.min(failures, 6))
  );
}
