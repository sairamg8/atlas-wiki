import { useEffect } from 'react';
import {
  fetchLocalOAuthStatus,
  refreshLocalOAuthTokenWithStatus,
} from '../services/storage';
import { getExternalOAuthProvider } from '../services/externalOAuth';
import type { PersistenceCtx } from './persistenceCtx';
import { useAccountTodos } from './useAccountTodos';

export function useOAuthStartupProbe(ctx: PersistenceCtx) {
  const {
    setOauthStatusReady,
    setDriveMeta,
    setLocalOAuthConfigured,
    storageHydrated,
    oauthTokenRef,
    showToast,
  } = ctx;
  const openAccount = useAccountTodos(ctx);
  useEffect(() => {
    // The stored todos say which account they belong to.
    if (!storageHydrated) return;
    let generation = 0;
    const provider = getExternalOAuthProvider();
    const check = async () => {
      const current = ++generation;
      try {
        const status = await fetchLocalOAuthStatus();
        if (current !== generation) return;
        setLocalOAuthConfigured(status.configured);
        if (status.clientId)
          setDriveMeta(m =>
            m.clientId === status.clientId
              ? m
              : { ...m, clientId: status.clientId || m.clientId }
          );
        if (provider) {
          // AFFiNE owns token refresh. Fetch it only when a sync is needed.
          // Refresh failures themselves can emit account status events.
          let opened = true;
          if (!status.hasRefreshToken) await openAccount(null);
          else if (status.email) opened = await openAccount(status.email);
          if (current !== generation) return;
          if (!opened) {
            showToast(
              `Could not open the todos of ${status.email}: the todos of the last account could not be saved on this device. Nothing was uploaded. Free some space and start Atlas again.`
            );
          }
          setDriveMeta(m => ({
            ...m,
            connected: status.hasRefreshToken && opened,
            accountEmail: status.email ?? null,
          }));
        } else if (status.hasRefreshToken) {
          const { token: refreshed, revoked } =
            await refreshLocalOAuthTokenWithStatus();
          if (current !== generation) return;
          if (refreshed) {
            oauthTokenRef.current = {
              accessToken: refreshed.accessToken,
              expiresAt: refreshed.expiresAt,
            };
            const opened = await openAccount(refreshed.email ?? null);
            if (current !== generation) return;
            setDriveMeta(m => ({
              ...m,
              connected: opened,
              accountEmail: refreshed.email ?? m.accountEmail,
            }));
          } else if (revoked) {
            oauthTokenRef.current = null;
            await openAccount(null);
            setDriveMeta(m => (m.connected ? { ...m, connected: false } : m));
          }
        } else if (status.configured) {
          oauthTokenRef.current = null;
          await openAccount(null);
          setDriveMeta(m => (m.connected ? { ...m, connected: false } : m));
        }
      } catch {
        // Ignore OAuth startup probe failure in offline/static mode
      } finally {
        if (current === generation) setOauthStatusReady(true);
      }
    };
    const unsubscribe = provider?.onChange?.(() => {
      oauthTokenRef.current = null;
      setOauthStatusReady(false);
      void check();
    });
    void check();
    return () => {
      generation++;
      unsubscribe?.();
    };
  }, [storageHydrated]);
}
