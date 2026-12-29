import { useConfirmModal } from '@affine/component';
import { useCallback, useState } from 'react';

import { safeLocalStorage } from '../storage/impls/safe-storage';
import { NOT_NOW_KEY } from './ask-install';
import { ipcErrorText } from './error-text';

export interface GoBackApi {
  /** The complete version before the installed one, if there is one. */
  earlier(
    feed: string
  ): Promise<{ version: string; bytes: number } | undefined>;
  goBack(options: { feed: string; version: string }): Promise<void>;
}

/** Asks, then replaces the app by the complete version before this one. */
export function useGoBack(api: GoBackApi | undefined, feed: string) {
  const { openConfirmModal } = useConfirmModal();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const goBack = useCallback(async () => {
    if (!api) return;
    const attempt = async (doing: string, work: () => Promise<string>) => {
      setBusy(true);
      setMessage(doing);
      setMessage(
        await work().catch(error =>
          ipcErrorText(error, 'Could not go back. This version stays.')
        )
      );
      setBusy(false);
    };
    await attempt('Looking for the earlier version…', async () => {
      const earlier = await api.earlier(feed);
      if (!earlier) return 'There is no earlier version to go back to.';
      const { version } = earlier;
      openConfirmModal({
        title: `Go back to Atlas Wiki ${version}?`,
        description: `Your docs, todos, habits and settings stay. What is new in ${BUILD_CONFIG.appVersion} is gone until you update again.`,
        confirmText: 'Go back',
        // Not awaited: the question closes, and the row below tells how far it is.
        onConfirm: () => {
          attempt(`Downloading version ${version}…`, async () => {
            // The earlier version must not ask at once to come back here.
            safeLocalStorage.setItem(NOT_NOW_KEY, BUILD_CONFIG.appVersion);
            await api.goBack({ feed, version });
            return `Starting version ${version}…`;
          }).catch(console.error);
        },
      });
      return '';
    });
  }, [api, feed, openConfirmModal]);

  return { goBack, busy, message };
}
