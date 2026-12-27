import { atlasBus } from '@atlas/shared';
import {
  fetchLocalOAuthStatus,
  refreshLocalOAuthTokenWithStatus,
} from '../services/storage';
import { normalizeAccount, todosAccount } from '../services/accountTodos';
import type { DriveSyncDependencies } from './driveSyncDeps';

/**
 * Google access tokens for one sync run: a fresh token before the run, a
 * forced refresh after a 401, and sign-out handling when Google revoked it.
 */
export function createDriveTokenSource(deps: DriveSyncDependencies) {
  const {
    oauthTokenRef,
    driveConnectedRef,
    localOAuthConfiguredRef,
    syncStateRef,
    setSyncError,
    setLastSyncError,
    setDriveMeta,
  } = deps;

  // The todos of this run belong to it, also when another one signs in meanwhile.
  const account = todosAccount(syncStateRef.current);
  const checkAccount = (email: string | null | undefined) => {
    const signedIn = normalizeAccount(email);
    if (account && signedIn && signedIn !== account) {
      throw new Error(
        `These todos belong to ${account}, but ${signedIn} is signed in. Nothing was uploaded.`
      );
    }
  };

  const markAuthRevoked = () => {
    oauthTokenRef.current = null;
    driveConnectedRef.current = false;
    setSyncError(true);
    setLastSyncError?.('Google Drive session was revoked or expired');
    setDriveMeta(m =>
      m.connected ? { ...m, connected: false, accountEmail: null } : m
    );
    atlasBus.emit('oauth-changed', { source: 'tessera', connected: false });
  };

  const getFreshToken = async (): Promise<string | null> => {
    const current = oauthTokenRef.current;
    let token =
      current && Date.now() < current.expiresAt ? current.accessToken : null;
    if (!current || Date.now() >= current.expiresAt - 60_000) {
      if (!localOAuthConfiguredRef.current) {
        const st = await fetchLocalOAuthStatus().catch(() => null);
        if (st?.configured || st?.hasRefreshToken) {
          localOAuthConfiguredRef.current = true;
        }
      }
      if (localOAuthConfiguredRef.current) {
        const { token: refreshed, revoked } =
          await refreshLocalOAuthTokenWithStatus();
        if (refreshed) {
          checkAccount(refreshed.email);
          oauthTokenRef.current = {
            accessToken: refreshed.accessToken,
            expiresAt: refreshed.expiresAt,
          };
          if (refreshed.email) {
            setDriveMeta(m =>
              m.accountEmail && m.accountEmail !== 'Google User'
                ? m
                : { ...m, accountEmail: refreshed.email }
            );
          }
          token = refreshed.accessToken;
        } else if (revoked) {
          markAuthRevoked();
          throw new Error(
            'Google Drive session was revoked or expired — please sign in again in Drive Sync'
          );
        }
      }
    }
    return token;
  };

  const refreshAfterUnauthorized = async (): Promise<string | null> => {
    const { token: refreshed, revoked } =
      await refreshLocalOAuthTokenWithStatus(true);
    if (revoked) {
      markAuthRevoked();
      return null;
    }
    if (!refreshed) return null;
    checkAccount(refreshed.email);
    oauthTokenRef.current = {
      accessToken: refreshed.accessToken,
      expiresAt: refreshed.expiresAt,
    };
    return refreshed.accessToken;
  };

  return { markAuthRevoked, getFreshToken, refreshAfterUnauthorized };
}
