import { notify } from '@affine/component';
import { DesktopApiService } from '@affine/core/modules/desktop-api';
import { useServiceOptional } from '@toeverything/infra';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import { useAskInstall } from './ask-install';
import { ipcErrorText } from './error-text';
import { type GoBackApi, useGoBack } from './go-back';

export type UpdateInfo = {
  version: string;
  bytes: number;
  ready: boolean;
  /** Desktop: the password prompt was refused in this or another tab. */
  declined?: boolean;
};
export interface UpdateApi {
  check(options: {
    feed: string;
    download: boolean;
  }): Promise<{ update?: UpdateInfo }>;
  install(): Promise<void>;
  /**
   * Android: whether this app may open the package installer. Never prompts;
   * `install` opens the system permission page when it is not allowed.
   */
  canInstall?(): Promise<{ allowed: boolean }>;
}

let androidApi: UpdateApi | undefined;
export function bindUpdateApi(api: UpdateApi) {
  androidApi = api;
}
// Public releases-only repository; `npm run release:publish` uploads there.
// GitHub redirects this URL to the newest release (see REDIRECT_HOSTS in the
// desktop and Android updaters).
export const DEFAULT_FEED =
  'https://github.com/sairamg8/tessera-atlas-releases/releases/latest/download/latest.json';
const FIRST_CHECK_MS = 15_000;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
/** After a check that did not reach the release server. */
const RETRY_MS = 10 * 60 * 1000;
/** The server was reached. Each new try would download the whole package again. */
const LASTS =
  /No release is published|Release server returned|signature|checksum|expected size|invalid Linux package|Invalid release|Wrong application|Unexpected APK/;
const NO_SPACE = /ENOSPC|No space left/i;
/** A web page came instead of the release, in the words of Node and of Android. */
const NOT_A_RELEASE = /not valid JSON|cannot be converted to JSONObject/;

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'installing'
  | 'waiting'
  | 'error';

// The app checks, downloads and verifies by itself, tells the user that there is
// an update and installs it after a yes. Then the system asks too (polkit
// password on Linux, the package installer on Android): once per version until
// the next start, on Android only while the app is on screen. The Android
// permission page opens once per start at most: after
// that the app only looks whether the permission is there, when it comes back
// to the foreground and at the regular checks, and installs once it is.
export function useUpdateController() {
  const desktop = useServiceOptional(DesktopApiService);
  const api: UpdateApi | undefined = desktop?.handler.atlasUpdate ?? androidApi;
  // Android never installs a lower version number.
  const goBackApi: GoBackApi | undefined = desktop?.handler.atlasUpdate;
  const back = useGoBack(goBackApi, DEFAULT_FEED);
  const [update, setUpdate] = useState<UpdateInfo>();
  const [message, setMessage] = useState('');
  const [phase, setPhase] = useState<UpdatePhase>('idle');
  const [checkedAt, setCheckedAt] = useState<number>();
  /** Ready, and waiting for the user's yes. */
  const [asking, setAsking] = useState<UpdateInfo>();
  const accepted = useRef('');
  const lock = useRef(false);
  const declined = useRef('');
  const announced = useRef('');
  const failed = useRef('');
  const needsPermission = useRef(false);
  const waitsForScreen = useRef(false);
  const offered = useRef('');
  const unreached = useRef(false);
  const stillBlocked = useCallback(async () => {
    if (!needsPermission.current) return false;
    const allowed = await api?.canInstall?.().then(
      result => result.allowed,
      () => false
    );
    needsPermission.current = !allowed;
    return !allowed;
  }, [api]);
  /** Checks for an update, or installs the one the user just said yes to. */
  const cycle = useCallback(
    async (yes?: UpdateInfo) => {
      if (!api || lock.current) return;
      lock.current = true;
      try {
        let next = yes;
        if (!next) {
          setPhase('checking');
          setMessage('Checking for updates…');
          unreached.current = true;
          const result = await api.check({
            feed: DEFAULT_FEED,
            download: true,
          });
          unreached.current = false;
          setCheckedAt(Date.now());
          setUpdate(result.update);
          setAsking(undefined);
          next = result.update;
          offered.current = next?.version ?? '';
          if (!next) {
            setPhase('idle');
            setMessage('This version is up to date.');
            return;
          }
          const refused = next.declined || declined.current === next.version;
          if (!next.ready || refused) {
            setPhase('waiting');
            setMessage(
              refused
                ? `Version ${next.version} is ready. Atlas asks again at the next start.`
                : `Version ${next.version} is downloading.`
            );
            return;
          }
          if (accepted.current !== next.version) {
            setPhase('waiting');
            setMessage(`Version ${next.version} is ready to install.`);
            setAsking(next);
            return;
          }
        }
        if (await stillBlocked()) {
          setPhase('waiting');
          setMessage(
            `Version ${next.version} is ready. To install it, allow installs from Atlas Wiki in Android settings.`
          );
          return;
        }
        if (!desktop && document.visibilityState !== 'visible') {
          waitsForScreen.current = true;
          setPhase('waiting');
          setMessage(`Version ${next.version} is ready.`);
          return;
        }
        setPhase('installing');
        setMessage(`Verified. Installing ${next.version}…`);
        if (announced.current !== next.version) {
          announced.current = next.version;
          notify.success({ title: `Installing Atlas Wiki ${next.version}…` });
        }
        await api.install();
        declined.current = next.version;
        setPhase('waiting');
        setMessage('Finish the update in the system installer.');
      } catch (error) {
        let text = ipcErrorText(error, 'Could not update.');
        if (LASTS.test(text) || NO_SPACE.test(text)) unreached.current = false;
        if (NO_SPACE.test(text))
          text = 'There is not enough free space for the update.';
        if (NOT_A_RELEASE.test(text))
          text =
            'Something else answered instead of the update server. Does this Wi-Fi need a sign-in?';
        const version = offered.current;
        if (/not authorized|cancel/i.test(text) && version)
          declined.current = version;
        else if (/Allow installs/i.test(text)) needsPermission.current = true;
        else if (version && announced.current === version) {
          // The user saw "Installing…", so tell them that it did not work.
          if (failed.current !== version)
            notify.error({
              title: `Atlas Wiki ${version} was not installed`,
              message: text,
            });
          failed.current = version;
        }
        setPhase('error');
        setMessage(text);
      } finally {
        lock.current = false;
      }
    },
    [api, desktop, stillBlocked]
  );
  const install = useCallback(() => {
    if (!asking) return;
    accepted.current = asking.version;
    setAsking(undefined);
    cycle(asking).catch(console.error);
  }, [asking, cycle]);
  useAskInstall(asking?.version, install);
  useEffect(() => {
    if (!api) return;
    let retry: ReturnType<typeof setTimeout>;
    const run = () => {
      clearTimeout(retry);
      cycle()
        .then(() => {
          if (unreached.current) retry = setTimeout(run, RETRY_MS);
        })
        .catch(console.error);
    };
    const onOnline = () => {
      if (unreached.current) run();
    };
    const start = setTimeout(run, FIRST_CHECK_MS);
    const timer = setInterval(run, CHECK_EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (waitsForScreen.current) {
        waitsForScreen.current = false;
        run();
        return;
      }
      if (!needsPermission.current) return;
      stillBlocked()
        .then(blocked => {
          if (!blocked) run();
        })
        .catch(console.error);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      clearTimeout(start);
      clearTimeout(retry);
      clearInterval(timer);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [api, cycle, stillBlocked]);
  return {
    available: !!api,
    update,
    phase,
    message,
    checkedAt,
    /** Only while an update waits for the user's yes. */
    install: asking ? install : undefined,
    /** Only where the app can be replaced by an earlier version. */
    back: goBackApi ? back : undefined,
  };
}

export const UpdateContext = createContext<ReturnType<
  typeof useUpdateController
> | null>(null);
export const useUpdates = () => useContext(UpdateContext);
