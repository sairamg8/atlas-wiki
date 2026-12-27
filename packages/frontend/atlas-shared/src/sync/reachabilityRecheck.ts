import { unrefTimer } from "./scheduler.ts";

/**
 * While the network is reported offline, check again on a short backoff
 * (2 s, 4 s, 8 s, then every 15 s) until a check says it is back. The
 * probe is one tiny 204 request, so the short cap costs little.
 *
 * Why: the OS does not always announce a recovery. A desktop whose Wi-Fi
 * stays associated while the router loses internet never fires `online`
 * (navigator.onLine was true the whole time), a failed probe inside the
 * 10 s probe cooldown left the state offline, and Android's WebView fires
 * no `online` at all. Without this loop the app stayed "offline" until the
 * window was hidden and shown again, so pending edits never synced.
 */
export interface OfflineRecheckOptions {
  /** First delay after going offline. 0 disables the loop. */
  baseMs?: number;
  /** Longest delay between checks. */
  maxMs?: number;
}

export const DEFAULT_RECHECK_BASE_MS = 2_000;
export const DEFAULT_RECHECK_MAX_MS = 15_000;

export function offlineRecheckDelay(attempt: number, baseMs: number, maxMs: number): number {
  const safe = Math.max(0, Math.min(10, Math.trunc(attempt)));
  return Math.min(maxMs, baseMs * 2 ** safe);
}

export class OfflineRecheckLoop {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private stopped = false;
  /** A check is in flight; its result decides the next step. */
  private checking = false;
  private readonly baseMs: number;
  private readonly maxMs: number;
  /** Runs one check; resolves true once the network is usable again. */
  private readonly check: () => Promise<boolean>;

  constructor(check: () => Promise<boolean>, opts: OfflineRecheckOptions = {}) {
    this.check = check;
    this.baseMs = opts.baseMs ?? DEFAULT_RECHECK_BASE_MS;
    this.maxMs = Math.max(this.baseMs, opts.maxMs ?? DEFAULT_RECHECK_MAX_MS);
  }

  get active(): boolean {
    return this.timer !== null;
  }

  /** Network went (or is still) offline: keep a check scheduled. */
  ensure(): void {
    if (this.stopped || this.baseMs <= 0 || this.timer || this.checking) return;
    const delay = offlineRecheckDelay(this.attempt, this.baseMs, this.maxMs);
    this.attempt += 1;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.checking = true;
      this.check()
        .catch(() => false)
        .then((online) => {
          this.checking = false;
          if (!online) this.ensure();
        });
    }, delay);
    unrefTimer(this.timer);
  }

  /** Network is back: stop checking and start the next outage at baseMs. */
  reset(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.attempt = 0;
  }

  /** For good (monitor destroyed). */
  stop(): void {
    this.reset();
    this.stopped = true;
  }
}
