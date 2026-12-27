import { notify } from '@affine/component';
import { WorkspaceService } from '@affine/core/modules/workspace';
import { LiveData, useLiveData, useService } from '@toeverything/infra';
import { useEffect, useMemo } from 'react';
import { combineLatest, map } from 'rxjs';

import { saveWarning } from './use-save-error-notice.css';

/** A short hiccup is over before this and needs no words. */
export const SAVE_ERROR_NOTICE_AFTER_MS = 3000;

/**
 * Say so while edits cannot be saved on this device. They wait in memory, so
 * closing the app now would lose them.
 */
export function useSaveErrorNotice() {
  const { workspace } = useService(WorkspaceService);
  const saveError$ = useMemo(
    () =>
      LiveData.from(
        combineLatest([
          workspace.engine.doc.state$,
          workspace.engine.blob.saveError$,
        ]).pipe(map(([doc, blobError]) => doc.saveError ?? blobError)),
        null
      ),
    [workspace]
  );
  const error = useLiveData(saveError$);

  useEffect(() => {
    if (!error) return;
    let id: string | number | undefined;
    const timer = setTimeout(() => {
      id = notify.error(
        {
          title: 'Your latest changes are not saved',
          message: `Keep the app open and free some storage space. It tries again on its own. (${error})`,
        },
        { duration: Infinity, className: saveWarning }
      );
    }, SAVE_ERROR_NOTICE_AFTER_MS);
    return () => {
      clearTimeout(timer);
      if (id !== undefined) notify.dismiss(id);
    };
  }, [error]);
}
