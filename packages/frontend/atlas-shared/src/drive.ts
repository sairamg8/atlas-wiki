import { resilientFetch } from './sync/resilientFetch.ts';

export const GOOGLE_DRIVE_FILES_API =
  'https://www.googleapis.com/drive/v3/files';
export const GOOGLE_DRIVE_UPLOAD_API =
  'https://www.googleapis.com/upload/drive/v3/files';

/**
 * Isolated Google Drive namespace for Atlas Wiki (hybrid Action + Knowledge).
 * Intentionally distinct from standalone Tessera Notes (`tessera_sync_v1.json`)
 * and standalone Loreweft (`Loreweft Sync` / `loreweft-ws-*.enc.json`).
 */
export const ATLAS_DRIVE_FOLDER_NAME = 'Atlas Wiki Sync';
/** Its name up to version 1.0.2, see GDRIVE_OLD_ROOT_FOLDER_NAME in `@affine/nbstore/gdrive`. */
export const ATLAS_OLD_DRIVE_FOLDER_NAME = 'Tessera Atlas Sync';
export const ATLAS_ACTION_SYNC_FILENAME = 'atlas_action_v1.json';
export const ATLAS_ACTION_BLOB_PREFIX = 'atlas-action-blob-';
export const ATLAS_KNOWLEDGE_REGISTRY_FILENAME =
  'atlas-knowledge-registry.enc.json';
export const ATLAS_KNOWLEDGE_WS_PREFIX = 'atlas-knowledge-ws-';
export const ATLAS_KNOWLEDGE_BLOB_PREFIX = 'atlas-knowledge-blob-';

export function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function buildParentedDriveNameQuery(
  filename: string,
  folderId: string
): string {
  return `name='${escapeDriveQueryValue(filename)}' and '${escapeDriveQueryValue(folderId)}' in parents and trashed=false`;
}

export function buildAppDataDriveNameQuery(filename: string): string {
  return `name='${escapeDriveQueryValue(filename)}' and 'appDataFolder' in parents and trashed=false`;
}

export type DriveFetch = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * Resolves or creates the dedicated `"Atlas Wiki Sync"` folder in Google Drive.
 * - Queries `'root' in parents` and breaks ties by `(old name, createdTime, id)` to
 *   converge on the exact same root folder as `@affine/nbstore/gdrive`.
 * - Re-lists after creation so concurrent callers converge on the oldest folder.
 * - Throws on HTTP 401 or unexpected failures so callers trigger token refresh instead of falling back to appDataFolder.
 * - Returns `null` only on HTTP 403 when the OAuth grant lacks `drive.file` scope.
 */
export async function ensureAtlasDriveFolderId(
  authedFetch: DriveFetch
): Promise<string | null> {
  const q = encodeURIComponent(
    `(name='${escapeDriveQueryValue(ATLAS_DRIVE_FOLDER_NAME)}' or name='${escapeDriveQueryValue(ATLAS_OLD_DRIVE_FOLDER_NAME)}') and mimeType='application/vnd.google-apps.folder' and 'root' in parents and trashed=false`
  );
  const baseListUrl = `${GOOGLE_DRIVE_FILES_API}?spaces=drive&q=${q}&orderBy=createdTime&pageSize=1000&fields=nextPageToken,files(id,name,createdTime)`;
  type Folder = { id: string; name?: string; createdTime?: string };
  // A device with version 1.0.2 sees only the folder with the old name.
  const hasOldName = (f: Folder) => Number(f.name === ATLAS_OLD_DRIVE_FOLDER_NAME);
  const pickWinner = (files?: Folder[]) => {
    if (!files?.length) return null;
    const sorted = [...files].sort(
      (a, b) =>
        hasOldName(b) - hasOldName(a) ||
        (a.createdTime ?? '').localeCompare(b.createdTime ?? '') ||
        a.id.localeCompare(b.id)
    );
    return sorted[0]?.id ?? null;
  };
  async function isDriveRateOrQuota403(res: Response): Promise<boolean> {
    try {
      const body = (await res.clone().json()) as {
        error?: { errors?: Array<{ reason?: string }> };
      };
      return Boolean(
        body.error?.errors?.some(
          e =>
            e.reason === 'rateLimitExceeded' ||
            e.reason === 'userRateLimitExceeded' ||
            e.reason === 'storageQuotaExceeded'
        )
      );
    } catch {
      return false;
    }
  }

  const listAll = async () => {
    const all: Folder[] = [];
    let pageToken: string | undefined;
    do {
      const url = pageToken
        ? `${baseListUrl}&pageToken=${encodeURIComponent(pageToken)}`
        : baseListUrl;
      const pageRes = await authedFetch(url);
      if (pageRes.status === 403) {
        if (await isDriveRateOrQuota403(pageRes)) {
          throw new Error('Drive folder lookup rate limited (403)');
        }
        return null;
      }
      if (!pageRes.ok)
        throw new Error(`Drive folder lookup failed (${pageRes.status})`);
      const data = (await pageRes.json()) as {
        files?: Folder[];
        nextPageToken?: string;
      };
      all.push(...(data.files ?? []));
      pageToken = data.nextPageToken;
    } while (pageToken);
    return all;
  };

  const initialFiles = await listAll();
  if (initialFiles === null) return null;
  const existing = pickWinner(initialFiles);
  if (existing) return existing;

  const createRes = await authedFetch(
    `${GOOGLE_DRIVE_FILES_API}?fields=id,createdTime`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: ATLAS_DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );
  if (createRes.status === 403) {
    if (await isDriveRateOrQuota403(createRes)) {
      throw new Error('Drive folder create rate limited (403)');
    }
    return null;
  }
  if (!createRes.ok)
    throw new Error(`Drive folder create failed (${createRes.status})`);
  const created = (await createRes.json()) as {
    id?: string;
    createdTime?: string;
  };

  // Re-list once so concurrent cold-start writers (Todos + nbstore worker) converge on the oldest folder.
  try {
    const verifiedFiles = await listAll();
    const winner = pickWinner(verifiedFiles ?? undefined);
    if (winner) return winner;
  } catch {
    // Non-fatal: fall back to the newly created folder id.
  }
  return created.id ?? null;
}

export function createDriveAuthedFetch(
  initialToken: string,
  refreshToken?: () => Promise<string | null>
): DriveFetch {
  let token = initialToken;

  const authedFetch = async (
    url: string,
    init: RequestInit = {},
    allowRetry = true
  ): Promise<Response> => {
    const res = await resilientFetch(url, {
      ...init,
      headers: {
        ...(init.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });
    if (res.status === 401 && allowRetry && refreshToken) {
      const nextToken = await refreshToken();
      if (nextToken) {
        token = nextToken;
        return authedFetch(url, init, false);
      }
    }
    return res;
  };

  return (url, init) => authedFetch(url, init, true);
}

export function buildDriveMultipartBody(
  metadata: Record<string, unknown>,
  payload: string,
  options?: {
    boundaryPrefix?: string;
    contentType?: string;
  }
): { boundary: string; contentTypeHeader: string; body: string } {
  const prefix = options?.boundaryPrefix ?? 'atlas';
  const contentType = options?.contentType ?? 'application/json';
  const unique =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  const boundary = `${prefix}_${unique}`;
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n${payload}\r\n--${boundary}--`;
  return {
    boundary,
    contentTypeHeader: `multipart/related; boundary=${boundary}`,
    body,
  };
}
