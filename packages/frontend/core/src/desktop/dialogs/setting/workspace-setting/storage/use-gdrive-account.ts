import { DesktopApiService } from '@affine/core/modules/desktop-api';
import {
  electronGDriveAccount,
  type GDriveAccount,
  type GDriveAccountStatus,
  getBoundGDriveAccount,
} from '@affine/core/modules/gdrive-account';
import { useServiceOptional } from '@toeverything/infra';
import { useEffect, useMemo, useState } from 'react';

/** The Google account for Drive sync on this app; null when it cannot sync. */
export function useGDriveAccountApi(): GDriveAccount | null {
  const desktopApi = useServiceOptional(DesktopApiService);
  return useMemo(
    () =>
      desktopApi ? electronGDriveAccount(desktopApi) : getBoundGDriveAccount(),
    [desktopApi]
  );
}

/** Live account status (null while loading or when the app cannot sync). */
export function useGDriveAccountStatus(api: GDriveAccount | null) {
  const [status, setStatus] = useState<GDriveAccountStatus | null>(null);
  useEffect(() => {
    if (!api) return;
    let alive = true;
    api
      .getStatus()
      .then(s => alive && setStatus(s))
      .catch(console.error);
    const off = api.onStatusChanged(s => setStatus(s));
    return () => {
      alive = false;
      off();
    };
  }, [api]);
  return status;
}
