import {
  RouteLogic,
  useNavigateHelper,
} from '@affine/core/components/hooks/use-navigate-helper';
import { useEffect } from 'react';

/**
 * A workspace that was just created, or found by the disk scan at startup,
 * reaches the list slightly after the list says it finished loading.
 */
const GRACE_MS = 1000;

/**
 * Atlas desktop and Android: workspaces live on this device. A restored tab or
 * an old link can name one that is gone (deleted here or on another device).
 * There is no cloud copy to look up, so go to the index page. It opens the
 * workspace used last if that one is still there, else the first in the list,
 * or the start page when there is none.
 */
export function useLeaveMissingWorkspace({
  id,
  listed,
  listLoading,
  leaves,
}: {
  id: string | undefined;
  /** The list of workspaces on this device has it. */
  listed: boolean;
  listLoading: boolean;
  /** Desktop and Android leave; the web build shows "page not found". */
  leaves: boolean;
}) {
  const { jumpToIndex } = useNavigateHelper();
  const missing = !!id && leaves && !listLoading && !listed;
  useEffect(() => {
    if (!missing) return;
    const timer = setTimeout(() => jumpToIndex(RouteLogic.REPLACE), GRACE_MS);
    return () => clearTimeout(timer);
  }, [id, jumpToIndex, missing]);
}
