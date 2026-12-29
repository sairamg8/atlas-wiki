import { notify } from '@affine/component';
import { useEffect, useRef } from 'react';

import { safeLocalStorage } from '../storage/impls/safe-storage';

// "Not now" for one version of Atlas Wiki, in every tab, until a newer one.
// Settings > About keeps its Update button.
export const NOT_NOW_KEY = 'atlas:app-update:not-now';
const isSkipped = (version: string) =>
  safeLocalStorage.getItem(NOT_NOW_KEY) === version;

/** Tells the user once that `version` can be installed, and asks. */
export function useAskInstall(
  version: string | undefined,
  install: () => void
) {
  const asked = useRef<{ version: string; toast: string | number }>(undefined);
  useEffect(() => {
    if (asked.current && asked.current.version !== version)
      notify.dismiss(asked.current.toast);
    if (!version || asked.current?.version === version || isSkipped(version))
      return;
    const toast = notify(
      {
        title: `Atlas Wiki ${version} is available`,
        message: 'It is downloaded and checked. Do you want to install it now?',
        actions: [
          { key: 'update', label: 'Update', onClick: install },
          {
            key: 'not-now',
            label: 'Not now',
            onClick: () => safeLocalStorage.setItem(NOT_NOW_KEY, version),
            buttonProps: { variant: 'secondary' },
          },
        ],
      },
      { duration: 24 * 60 * 60 * 1000 }
    );
    asked.current = { version, toast };
  }, [version, install]);
  useEffect(() => {
    // "Not now" in another tab.
    const onStorage = () => {
      if (asked.current && isSkipped(asked.current.version))
        notify.dismiss(asked.current.toast);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
}
