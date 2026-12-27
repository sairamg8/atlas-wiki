import { DesktopApiService } from '@affine/core/modules/desktop-api';
import { useServiceOptional } from '@toeverything/infra';
import { useCallback, useEffect, useState } from 'react';

import { safeLocalStorage } from '../storage/impls/safe-storage';
import { ipcErrorText } from './error-text';

// Live state of the AFFiNE upstream dry runs (tools/atlas/upstream-sync.sh,
// status written by tools/atlas/sync-status.mjs, read by the Electron main
// process in apps/electron/src/main/atlas-upstream.ts). Desktop only.

export type UpstreamChannel = 'stable' | 'beta' | 'canary';
/** The AFFiNE line the daily check follows and offers. */
export type FollowedChannel = 'stable' | 'beta';
export type StepState = 'running' | 'ok' | 'failed';
export type RunState =
  | 'running'
  | 'passed'
  | 'promoted'
  | 'up-to-date'
  | 'stopped';
export interface UpstreamStep {
  name: string;
  state: StepState;
  startedAt: string;
  finishedAt?: string;
}
export interface UpstreamRun {
  action: string;
  channel: string;
  tag: string | null;
  tip: string | null;
  state: RunState;
  message: string;
  startedAt: string;
  finishedAt: string | null;
  steps?: UpstreamStep[];
  conflicts: string[];
  forbidden: string[];
}
/** A newer AFFiNE release that passed a dry run (.atlas-sync/offer.json). */
export interface UpstreamOffer {
  tag: string;
  /** The commit that passed; Update merges this commit or nothing. */
  tip: string;
  channel: string;
  checkedAt: string;
}
interface UpstreamApi {
  status(): Promise<
    | { available: false }
    | {
        available: true;
        status: UpstreamRun | null;
        history: UpstreamRun[];
        offer: UpstreamOffer | null;
        followed: FollowedChannel;
        /** A release was merged, but its build or upload failed. */
        unpublished: boolean;
      }
  >;
  dryRun(channel: UpstreamChannel): Promise<void>;
  update(approved: { tag: string; tip: string }): Promise<void>;
  publish(): Promise<void>;
  follow(channel: FollowedChannel): Promise<void>;
}

// "Not now" for one AFFiNE release: the prompt stays away until a newer one.
// The prompt, Settings and every tab follow it.
const NOT_NOW_KEY = 'atlas:affine-update:not-now';
const NOT_NOW_EVENT = 'atlas:affine-update:not-now';
export const readNotNow = () => safeLocalStorage.getItem(NOT_NOW_KEY) ?? '';

// A local file read: cheap enough to poll often while the Settings panel is
// open; the app-wide prompt polls once a minute.
export const POLL_PANEL_MS = 1500;
export const POLL_PROMPT_MS = 60_000;

export function useUpstreamRuns(pollMs: number = POLL_PANEL_MS) {
  const desktop = useServiceOptional(DesktopApiService);
  const api = (desktop?.handler as { atlasUpstream?: UpstreamApi } | undefined)
    ?.atlasUpstream;
  const [available, setAvailable] = useState(false);
  const [run, setRun] = useState<UpstreamRun | null>(null);
  const [history, setHistory] = useState<UpstreamRun[]>([]);
  const [error, setError] = useState('');
  const [offer, setOffer] = useState<UpstreamOffer | null>(null);
  const [followed, setFollowed] = useState<FollowedChannel>('stable');
  const [unpublished, setUnpublished] = useState(false);
  const [notNow, setNotNowState] = useState(readNotNow);

  const refresh = useCallback(async () => {
    if (!api) return null;
    const result = await api.status();
    setAvailable(result.available);
    if (!result.available) return null;
    setRun(result.status);
    setHistory(result.history);
    setOffer(result.offer);
    setFollowed(result.followed);
    setUnpublished(result.unpublished);
    return result.status;
  }, [api]);

  useEffect(() => {
    if (!api) return;
    refresh().catch(console.error);
    const timer = setInterval(() => {
      refresh().catch(console.error);
    }, pollMs);
    return () => clearInterval(timer);
  }, [api, refresh, pollMs]);

  useEffect(() => {
    const onNotNow = () => setNotNowState(readNotNow());
    window.addEventListener('storage', onNotNow);
    window.addEventListener(NOT_NOW_EVENT, onNotNow);
    return () => {
      window.removeEventListener('storage', onNotNow);
      window.removeEventListener(NOT_NOW_EVENT, onNotNow);
    };
  }, []);

  const start = useCallback(
    async (channel: UpstreamChannel) => {
      if (!api) return;
      setError('');
      try {
        await api.dryRun(channel);
      } catch (e) {
        setError(ipcErrorText(e, 'Could not start the dry run'));
      }
    },
    [api]
  );

  /**
   * Updates to exactly the release the user saw. Returns why it did not start,
   * or '' when it did.
   */
  const update = useCallback(
    async ({ tag, tip }: Pick<UpstreamOffer, 'tag' | 'tip'>) => {
      if (!api) return '';
      setError('');
      let problem = '';
      try {
        await api.update({ tag, tip });
      } catch (e) {
        problem = ipcErrorText(e, 'Could not start the update');
        setError(problem);
      }
      // Also after a refusal: show the release that is on offer now.
      await refresh().catch(console.error);
      return problem;
    },
    [api, refresh]
  );

  const publish = useCallback(async () => {
    if (!api) return;
    setError('');
    try {
      await api.publish();
    } catch (e) {
      setError(ipcErrorText(e, 'Could not start the build'));
    }
  }, [api]);

  const follow = useCallback(
    async (channel: FollowedChannel) => {
      if (!api) return;
      setError('');
      setFollowed(channel);
      try {
        await api.follow(channel);
        await refresh();
      } catch (e) {
        setError(ipcErrorText(e, 'Could not save the choice'));
      }
    },
    [api, refresh]
  );

  const skip = useCallback((tag: string) => {
    safeLocalStorage.setItem(NOT_NOW_KEY, tag);
    window.dispatchEvent(new Event(NOT_NOW_EVENT));
  }, []);

  return {
    available: !!api && available,
    run,
    history,
    offer,
    followed,
    unpublished,
    follow,
    notNow,
    error,
    start,
    update,
    publish,
    skip,
  };
}
