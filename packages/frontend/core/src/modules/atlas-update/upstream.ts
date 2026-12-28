import { DesktopApiService } from '@affine/core/modules/desktop-api';
import { useServiceOptional } from '@toeverything/infra';
import { useCallback, useEffect, useState } from 'react';

import { safeLocalStorage } from '../storage/impls/safe-storage';
import { ipcErrorText } from './error-text';

// AFFiNE versions to switch to, and the live state of the dry run of one of
// them (tools/atlas/upstream-sync.sh,
// status written by tools/atlas/sync-status.mjs, read by the Electron main
// process in apps/electron/src/main/atlas-upstream.ts). Desktop only.

/** The AFFiNE line whose new versions the app announces. */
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
/** The AFFiNE in Atlas and the others to choose from, newest first. */
export interface UpstreamVersions {
  current: string;
  versions: { tag: string; older: boolean }[];
}
/** An AFFiNE version that passed its dry run (.atlas-sync/offer.json). */
export interface UpstreamOffer {
  tag: string;
  /** The commit that passed; Update merges this commit or nothing. */
  tip: string;
  channel: string;
  checkedAt: string;
  /** Older than the AFFiNE in Atlas: a downgrade. */
  older?: boolean;
  /** Changes the database of the notes: no older version can follow. */
  oneWay?: boolean;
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
        versions?: UpstreamVersions | null;
        /** A release was merged, but its build or upload failed. */
        unpublished: boolean;
      }
  >;
  look(regular?: boolean): Promise<void>;
  dryRun(tag: string): Promise<void>;
  update(approved: { tag: string; tip: string }): Promise<void>;
  publish(): Promise<void>;
  follow(channel: FollowedChannel): Promise<void>;
}

// "Not now" for an AFFiNE version: no prompt names it again, until the user
// chooses it in Settings. The prompt, Settings and every tab follow it.
const NOT_NOW_KEY = 'atlas:affine-update:not-now';
const NOT_NOW_EVENT = 'atlas:affine-update:not-now';
const readNotNow = () =>
  (safeLocalStorage.getItem(NOT_NOW_KEY) ?? '').split(' ').filter(Boolean);
function saveNotNow(tags: string[]) {
  safeLocalStorage.setItem(NOT_NOW_KEY, tags.slice(-20).join(' '));
  window.dispatchEvent(new Event(NOT_NOW_EVENT));
}

/** The newest version of the followed line, when Atlas has an older one. */
export function newerVersion(
  list: UpstreamVersions | null,
  followed: FollowedChannel
) {
  return list?.versions.find(
    ({ tag, older }) =>
      !older && (followed === 'beta' || !tag.includes('-beta.'))
  )?.tag;
}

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
  const [versions, setVersions] = useState<UpstreamVersions | null>(null);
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
    setVersions(result.versions ?? null);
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
    const onNotNow = () => {
      refresh()
        .catch(console.error)
        .finally(() => setNotNowState(readNotNow()));
    };
    window.addEventListener('storage', onNotNow);
    window.addEventListener(NOT_NOW_EVENT, onNotNow);
    return () => {
      window.removeEventListener('storage', onNotNow);
      window.removeEventListener(NOT_NOW_EVENT, onNotNow);
    };
  }, [refresh]);

  /** Looks for new versions. A regular look stays silent when it fails. */
  const look = useCallback(
    async (regular?: boolean) => {
      if (!api) return;
      if (!regular) setError('');
      try {
        await api.look(regular);
        await refresh();
      } catch (e) {
        if (regular) console.error(e);
        else setError(ipcErrorText(e, 'Could not look for new versions'));
      }
    },
    [api, refresh]
  );

  /** Tries a version in a scratch copy. Returns why it did not start, or ''. */
  const start = useCallback(
    async (tag: string) => {
      if (!api) return '';
      setError('');
      let problem = '';
      try {
        await api.dryRun(tag);
        // Chosen now, so ask about it when it has passed.
        saveNotNow(readNotNow().filter(item => item !== tag));
      } catch (e) {
        problem = ipcErrorText(e, 'Could not start the dry run');
        setError(problem);
      }
      return problem;
    },
    [api]
  );

  const skip = useCallback((tag: string) => {
    saveNotNow([...readNotNow().filter(item => item !== tag), tag]);
  }, []);

  /**
   * Updates to exactly the release the user saw. Returns why it did not start,
   * or '' when it did.
   */
  const update = useCallback(
    async ({
      tag,
      tip,
      older,
    }: Pick<UpstreamOffer, 'tag' | 'tip' | 'older'>) => {
      if (!api) return '';
      setError('');
      let problem = '';
      try {
        await api.update({ tag, tip });
        // Do not announce the version the user is leaving.
        const newest = newerVersion(versions, followed) ?? versions?.current;
        if (older && newest) skip(newest);
      } catch (e) {
        problem = ipcErrorText(e, 'Could not start the update');
        setError(problem);
      }
      // Also after a refusal: show the release that is on offer now.
      await refresh().catch(console.error);
      return problem;
    },
    [api, refresh, versions, followed, skip]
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

  return {
    available: !!api && available,
    run,
    history,
    offer,
    followed,
    versions,
    unpublished,
    follow,
    notNow,
    error,
    look,
    start,
    update,
    publish,
    skip,
  };
}
