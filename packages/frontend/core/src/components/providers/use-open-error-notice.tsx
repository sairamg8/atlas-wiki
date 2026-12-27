import { notify } from '@affine/component';
import type { Workspace } from '@affine/core/modules/workspace';
import { LiveData, useLiveData } from '@toeverything/infra';
import { useEffect, useMemo } from 'react';

/** What IndexedDB and SQLite say about data that a newer version saved. */
const NEWER_DATA =
  /less than the existing version|previously applied but is missing/;

/**
 * Say why the data of a workspace does not open. The page behind it stays at
 * its loading state for as long as that lasts.
 */
export function useOpenErrorNotice(workspace: Workspace | null) {
  const openError$ = useMemo(
    () => (workspace ? LiveData.from(workspace.engine.openError$, null) : null),
    [workspace]
  );
  const error = useLiveData(openError$);

  useEffect(() => {
    if (!error) return;
    const id = notify.error(
      {
        title: 'This workspace cannot be opened',
        message: NEWER_DATA.test(error)
          ? `A newer version of Atlas Wiki saved it. Install that version again to open it. Nothing was changed. (${error})`
          : `It tries again on its own. (${error})`,
      },
      { duration: Infinity }
    );
    return () => {
      notify.dismiss(id);
    };
  }, [error]);
}
