import { useGDriveAccountApi } from '@affine/core/desktop/dialogs/setting/workspace-setting/storage/use-gdrive-account';
import { setExternalOAuthProvider } from '@tessera/module/services/externalOAuth';
import { useLayoutEffect } from 'react';

/** Google access tokens last an hour; Todos refreshes a little early. */
const TOKEN_LIFETIME_MS = 50 * 60 * 1000;

/**
 * Atlas: Todos syncs with the app's own Google account (Settings > Storage >
 * Google Drive) instead of a sign-in of its own. Both use the same Google
 * client, so Todos reads and writes the same Drive files as the standalone
 * Tessera app.
 */
export function useTesseraAccount() {
  const account = useGDriveAccountApi();
  // Install once for the whole workbench, before the Todos startup effects.
  // Web previews are local-only and have no standalone OAuth server.
  useLayoutEffect(() => {
    setExternalOAuthProvider({
      signInHint:
        'Sign in to Google Drive in Settings > Storage > Google Drive; Todos uses the same account.',
      onChange: listener => {
        if (!account) return () => {};
        let prevKey: string | null = null;
        return account.onStatusChanged(status => {
          const key = `${status?.state ?? ''}:${status?.email ?? ''}`;
          if (key === prevKey) return;
          prevKey = key;
          listener();
        });
      },
      async status() {
        const s = (await account?.getStatus()) ?? {
          state: 'unconfigured' as const,
          email: null,
        };
        return {
          configured: s.state !== 'unconfigured',
          clientId: null,
          hasRefreshToken: s.state === 'signed-in',
          email: s.email ?? null,
        };
      },
      async token(forceRefresh) {
        if (!account) throw new Error('Not signed in to Google Drive.');
        const accessToken = await account.getAccessToken(forceRefresh);
        const s = await account.getStatus();
        return {
          accessToken,
          expiresAt: Date.now() + TOKEN_LIFETIME_MS,
          email: s.email ?? null,
        };
      },
    });
    return () => setExternalOAuthProvider(null);
  }, [account]);
}
