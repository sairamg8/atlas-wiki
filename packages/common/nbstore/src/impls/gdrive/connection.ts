import { BehaviorSubject } from 'rxjs';

import { AutoReconnectConnection } from '../../connection';
import { getGDriveApis } from './api';
import { DriveClient } from './drive-client';
import {
  isHostHidden,
  onGlobalOnline,
  onHostOnline,
  onHostVisibility,
} from './host-signals';
import {
  ACTIVE_POLL_MS,
  ACTIVE_WINDOW_MS,
  backoff,
  HIDDEN_POLL_MS,
  IDLE_POLL_MS,
  VISIBLE_BACKOFF_CAP_MS,
} from './poll-rates';
import { GDriveSpace } from './space';

export interface GDriveConnectionOptions {
  /** Workspace id; the Drive folder is named after it. */
  readonly id: string;
  /** Fixed poll interval in ms. Unset = adaptive (see pollDelay). */
  readonly pollIntervalMs?: number;
  /** Separates connections that would otherwise be shared (tests only). */
  readonly shareScope?: string;
}

/**
 * One connection per workspace, shared by the doc and blob storages
 * (`shareId`). Opens the Drive folder tree and polls it for files written by
 * other devices.
 */
export class GDriveConnection extends AutoReconnectConnection<GDriveSpace> {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly pollingBySpace = new WeakMap<GDriveSpace, Promise<void>>();
  private pollAbort: AbortController | null = null;
  private offSpaceChange: (() => void) | null = null;
  readonly pollError$ = new BehaviorSubject<string | null>(null);
  private nextPollAt = 0;
  /** Last local push or remote change; starts "active" at connect. */
  private lastActivity = 0;
  private offVisibility: (() => void) | null = null;
  private offGlobalOnline: (() => void) | null = null;
  private offHostOnline: (() => void) | null = null;
  /** Failed polls in a row; reset by any confirmed Drive round trip. */
  private consecutiveFailures = 0;
  /** The Drive folder of the workspace at connect. */
  private openedFolder: string | undefined;

  constructor(private readonly options: GDriveConnectionOptions) {
    super();
    // Reconnect after a failed open within 30 s (3, 6, 12, 24, 30 s), the
    // same cap as visible polls. Some outages end without an OS `online`
    // event (Wi-Fi stayed associated), so the backoff alone must be short.
    this.maxRetryDelay = VISIBLE_BACKOFF_CAP_MS;
  }

  override connect() {
    this.listenNetwork();
    super.connect();
  }

  override disconnect(force?: boolean) {
    super.disconnect(force);
    if (this.status === 'closed') {
      this.offGlobalOnline?.();
      this.offGlobalOnline = null;
      this.offHostOnline?.();
      this.offHostOnline = null;
    }
  }

  override get shareId() {
    return `gdrive:${this.options.shareScope ?? ''}:${this.options.id}`;
  }

  protected override async doConnect(signal?: AbortSignal) {
    const apis = getGDriveApis(this.options.shareScope);
    const fetchImpl = apis.fetch ?? globalThis.fetch.bind(globalThis);
    const client = new DriveClient({
      getAccessToken: force => apis.getAccessToken(force),
      // A big workspace lists page after page: limit each step, not the sum.
      fetch: (input, init) => {
        if (!signal?.aborted) this.restartConnectingTimeout();
        return fetchImpl(input, init);
      },
    });
    const deviceId = await apis.getDeviceId();
    // The host may bind its online signal after connect() ran.
    this.listenNetwork();
    const space = new GDriveSpace(client, this.options.id, deviceId);
    await space.open(signal);
    this.openedFolder = space.folders?.workspace;
    this.pollError$.next(null);
    this.consecutiveFailures = 0;
    this.lastActivity = Date.now();
    this.offSpaceChange?.();
    this.offSpaceChange = space.onChange(() => this.markActive());
    this.pollAbort?.abort();
    this.pollAbort = new AbortController();
    this.listenVisibility(space);
    this.schedule(space);
    return space;
  }

  protected override doDisconnect() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.pollAbort?.abort();
    this.pollAbort = null;
    this.offSpaceChange?.();
    this.offSpaceChange = null;
    this.offVisibility?.();
    this.offVisibility = null;
  }

  private pollDelay() {
    if (this.options.pollIntervalMs !== undefined) {
      return this.options.pollIntervalMs;
    }
    if (this.isHidden()) {
      return (
        getGDriveApis(this.options.shareScope).hiddenPollMs ?? HIDDEN_POLL_MS
      );
    }
    return Date.now() - this.lastActivity < ACTIVE_WINDOW_MS
      ? ACTIVE_POLL_MS
      : IDLE_POLL_MS;
  }

  /**
   * Something changed (a local push or a file from another device): poll
   * fast for a while, so the other side's next edits show within seconds.
   */
  markActive() {
    this.lastActivity = Date.now();
    const space = this.maybeConnection;
    if (!space || this.options.pollIntervalMs !== undefined) return;
    // Only ever bring the next poll forward, never postpone it: in the
    // background a fresh delay is 30 s, so comparing with the active rate let
    // every upload push the poll further away.
    if (this.nextPollAt - Date.now() > this.backoffDelay()) {
      this.schedule(space);
    }
  }

  /**
   * A Drive write just succeeded, so the network is back: drop the poll
   * backoff and fetch the other side's replies at the active rate. The poll
   * error stays shown until a download actually succeeds.
   */
  markWriteSucceeded() {
    this.consecutiveFailures = 0;
    this.markActive();
  }

  /**
   * The OS reports the network is back (e.g. after minutes offline): reconnect
   * at once if connecting had failed, otherwise poll now instead of waiting
   * out the backoff.
   */
  private listenNetwork() {
    if (this.offGlobalOnline && this.offHostOnline) return;
    const onOnline = () => {
      if (this.status === 'error') {
        this.retryNow();
        return;
      }
      const space = this.maybeConnection;
      if (!space || this.status !== 'connected') return;
      this.consecutiveFailures = 0;
      // A poll started on the old network can hang on a dead socket until its
      // timeout; drop it so this poll goes out on the new network at once.
      if (this.pollingBySpace.has(space)) {
        this.pollAbort?.abort();
        this.pollAbort = new AbortController();
        this.pollingBySpace.delete(space);
      }
      this.markActive();
      this.pollNow(space).catch(error => {
        console.error('Google Drive poll failed', error);
      });
    };
    const scope = this.options.shareScope;
    this.offGlobalOnline ??= onGlobalOnline(onOnline);
    this.offHostOnline ??= onHostOnline(scope, onOnline);
  }

  private isHidden() {
    return isHostHidden(this.options.shareScope);
  }

  private listenVisibility(space: GDriveSpace) {
    this.offVisibility?.();
    const onChange = () => {
      if (this.maybeConnection !== space) return;
      if (this.isHidden()) {
        this.schedule(space);
        return;
      }
      // Back in front: fetch what arrived meanwhile right away.
      this.markActive();
      this.pollNow(space).catch(error => {
        console.error('Google Drive poll failed', error);
      });
    };
    this.offVisibility = onHostVisibility(this.options.shareScope, onChange);
  }

  private backoffDelay() {
    const baseDelay = this.pollDelay();
    // A fixed interval (tests) stays fixed.
    if (
      this.consecutiveFailures === 0 ||
      this.options.pollIntervalMs !== undefined
    ) {
      return baseDelay;
    }
    return backoff(baseDelay, this.consecutiveFailures, this.isHidden());
  }

  private schedule(space: GDriveSpace) {
    if (this.timer) clearTimeout(this.timer);
    const delay = this.backoffDelay();
    this.nextPollAt = Date.now() + delay;
    this.timer = setTimeout(() => {
      this.pollNow(space)
        .catch(error => {
          if (error instanceof Error && error.name === 'SPACE_ACCESS_DENIED') {
            return;
          }
          console.error('Google Drive poll failed', error);
        })
        .finally(() => {
          if (this.maybeConnection === space && !space.isDeletedOnDrive) {
            this.schedule(space);
          }
        });
    }, delay);
  }

  /** Poll once; concurrent calls on the same space share the same request. */
  pollNow(space: GDriveSpace = this.inner, full = false): Promise<void> {
    let pending = this.pollingBySpace.get(space);
    // An incremental poll already in flight can miss an older snapshot.
    if (pending && full) {
      return pending.then(() =>
        this.maybeConnection === space ? this.pollNow(space, true) : undefined
      );
    }
    if (!pending) {
      if (full) space.requestFullRefresh();
      const signal =
        this.maybeConnection === space ? this.pollAbort?.signal : undefined;
      pending = space
        .refresh(false, signal)
        .then(
          () => {
            // Any successful download (timer, manual, visibility, online)
            // ends the backoff and clears the shown error.
            this.consecutiveFailures = 0;
            if (this.pollError$.value) this.pollError$.next(null);
            if (this.maybeConnection !== space) return;
            // The old folder was trashed or renamed on Drive. Connect again, so
            // that the sync checks what the one in use now still lacks.
            if (space.folders?.workspace !== this.openedFolder) {
              this.error = new Error('The Google Drive folder was replaced.');
              return;
            }
            // A timer still waiting out the old backoff comes forward.
            if (
              !space.isDeletedOnDrive &&
              this.nextPollAt - Date.now() > this.backoffDelay()
            ) {
              this.schedule(space);
            }
          },
          error => {
            if (signal?.aborted) return;
            this.consecutiveFailures += 1;
            this.pollError$.next(
              error instanceof Error ? error.message : String(error)
            );
            throw error;
          }
        )
        .finally(() => {
          if (this.pollingBySpace.get(space) === pending) {
            this.pollingBySpace.delete(space);
          }
        });
      this.pollingBySpace.set(space, pending);
    }
    return pending;
  }
}
