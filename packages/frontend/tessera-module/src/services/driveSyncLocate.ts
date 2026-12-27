import {
  ATLAS_ACTION_SYNC_FILENAME,
  GOOGLE_DRIVE_FILES_API,
  buildAppDataDriveNameQuery,
  buildParentedDriveNameQuery,
  ensureAtlasDriveFolderId,
  type DriveFetch,
} from '@atlas/shared';

interface ActionFile {
  id: string;
  createdTime?: string;
  headRevisionId?: string;
  modifiedTime?: string;
}

export interface RemoteFileList {
  files?: ActionFile[];
}

/** Drive allows two first-time writers to create the same filename. Use an
 * immutable ordering so a new edit cannot switch every reader to another file. */
export async function listActionFiles(
  authedFetch: DriveFetch,
  folderId: string | null
) {
  const query = folderId
    ? buildParentedDriveNameQuery(ATLAS_ACTION_SYNC_FILENAME, folderId)
    : buildAppDataDriveNameQuery(ATLAS_ACTION_SYNC_FILENAME);
  const params = new URLSearchParams({
    spaces: folderId ? 'drive' : 'appDataFolder',
    q: query,
    fields:
      'nextPageToken,files(id,name,createdTime,headRevisionId,modifiedTime)',
    orderBy: 'createdTime',
    pageSize: '1000',
  });
  const files: ActionFile[] = [];
  for (;;) {
    const res = await authedFetch(`${GOOGLE_DRIVE_FILES_API}?${params}`);
    if (!res.ok) {
      // Only the first page can establish that a scope is unavailable.
      if (params.has('pageToken'))
        throw new Error(`Drive list failed (${res.status})`);
      let rateOrQuota = false;
      if (res.status === 403) {
        try {
          const errBody = (await res.clone().json()) as {
            error?: { errors?: Array<{ reason?: string }> };
          };
          rateOrQuota = Boolean(
            errBody.error?.errors?.some(
              e =>
                e.reason === 'rateLimitExceeded' ||
                e.reason === 'userRateLimitExceeded' ||
                e.reason === 'storageQuotaExceeded'
            )
          );
        } catch {
          // treat unparseable 403 as permission/scope error
        }
      }
      return { status: res.status, files: [] as ActionFile[], rateOrQuota };
    }
    const page = (await res.json()) as RemoteFileList & {
      nextPageToken?: string;
    };
    files.push(...(page.files ?? []));
    if (!page.nextPageToken) break;
    params.set('pageToken', page.nextPageToken);
  }
  files.sort((a, b) => {
    const delta = (a.createdTime ?? '').localeCompare(b.createdTime ?? '');
    return delta || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
  return { status: 200, files, rateOrQuota: false };
}

/** Prefer the shared folder. Older clients used the private appDataFolder. */
export async function locateRemoteSyncFile(authedFetch: DriveFetch): Promise<{
  useAppData: boolean;
  folderId: string | null;
  listData: RemoteFileList;
}> {
  let folderId = await ensureAtlasDriveFolderId(authedFetch);
  let result = await listActionFiles(authedFetch, folderId);
  if (folderId && result.status === 404) {
    folderId = await ensureAtlasDriveFolderId(authedFetch);
    result = await listActionFiles(authedFetch, folderId);
  }
  if (folderId && result.status === 403 && !result.rateOrQuota) {
    folderId = null;
    result = await listActionFiles(authedFetch, null);
  }
  if (result.status !== 200)
    throw new Error(`Drive list failed (${result.status})`);
  if (folderId && !result.files.length) {
    const legacy = await listActionFiles(authedFetch, null);
    // Android device flow grants drive.file without drive.appdata.
    if (legacy.status === 200 && legacy.files.length) {
      folderId = null;
      result = legacy;
    } else if (legacy.status !== 403 && legacy.status !== 200) {
      throw new Error(`Drive appDataFolder list failed (${legacy.status})`);
    }
  }
  return { useAppData: !folderId, folderId, listData: { files: result.files } };
}
