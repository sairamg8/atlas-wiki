import { notify } from '@affine/component';
import { SettingRow } from '@affine/component/setting-components';
import { Button } from '@affine/component/ui/button';
import { useDriveActivity } from '@affine/core/components/gdrive-auto-sync/activity';
import { useAsyncCallback } from '@affine/core/components/hooks/affine-async-hooks';
import type {
  GDriveAccount,
  GDriveAccountStatus,
} from '@affine/core/modules/gdrive-account';

import * as styles from './style.css';
import {
  useGDriveAccountApi,
  useGDriveAccountStatus,
} from './use-gdrive-account';

export const GDriveAccountRows = ({
  api,
  status,
}: {
  api: GDriveAccount;
  status: GDriveAccountStatus;
}) => {
  const signIn = useAsyncCallback(async () => {
    await api.startSignIn();
  }, [api]);
  const cancel = useAsyncCallback(async () => {
    await api.cancelSignIn();
  }, [api]);
  const signOut = useAsyncCallback(async () => {
    await api.signOut();
  }, [api]);
  const copyCode = useAsyncCallback(async () => {
    if (!status.userCode) return;
    try {
      await navigator.clipboard.writeText(status.userCode);
    } catch (error) {
      notify.error({
        title: 'Could not copy code',
        message: error instanceof Error ? error.message : String(error),
      });
      return;
    }
    notify.success({ title: 'Code copied' });
  }, [status.userCode]);

  return (
    <>
      <SettingRow
        name="Google account"
        desc={
          status.state === 'signed-in'
            ? `Signed in as ${status.email ?? 'unknown email'}`
            : status.state === 'pending'
              ? 'Waiting for you to approve access in the browser.'
              : status.state === 'unconfigured'
                ? 'Google sign-in is not set up in this build.'
                : 'Sign in to sync workspaces through your Google Drive.'
        }
      >
        {status.state === 'signed-in' ? (
          <Button data-testid="gdrive-sign-out" onClick={signOut}>
            Sign out
          </Button>
        ) : status.state === 'pending' ? (
          <Button onClick={cancel}>Cancel</Button>
        ) : status.state === 'signed-out' ? (
          <Button
            data-testid="gdrive-sign-in"
            variant="primary"
            onClick={signIn}
          >
            Sign in with Google
          </Button>
        ) : null}
      </SettingRow>
      {status.state === 'pending' && status.userCode ? (
        <SettingRow
          name={
            status.codeCopied
              ? 'Code copied - paste it on the Google page'
              : 'Enter this code on the Google page'
          }
          desc={`The page opened in your browser. If it did not, open ${status.verificationUrl}.`}
          spreadCol={false}
        >
          <div className={styles.gdriveCodeRow}>
            <code className={styles.gdriveCode} data-testid="gdrive-user-code">
              {status.userCode}
            </code>
            <Button onClick={copyCode}>Copy code</Button>
            {status.verificationUrl ? (
              <Button
                onClick={() =>
                  window.open(status.verificationUrl, '_blank', 'noopener')
                }
              >
                Open page
              </Button>
            ) : null}
          </div>
        </SettingRow>
      ) : null}
      {status.state === 'signed-in' && status.tokenEncrypted === false ? (
        <SettingRow
          name="Token stored without a keyring"
          desc="No OS keyring was found, so the Google sign-in token is saved as plain text in the app's data folder."
          spreadCol={false}
        />
      ) : null}
      {status.error ? (
        <SettingRow
          name="Google Drive error"
          desc={<span className={styles.gdriveError}>{status.error}</span>}
          spreadCol={false}
        />
      ) : null}
    </>
  );
};

/**
 * Drive sync is per account: while signed in, every workspace syncs (see
 * components/gdrive-auto-sync), so there is no per-workspace switch here.
 */
export const GDriveSyncPanel = () => {
  const api = useGDriveAccountApi();
  const status = useGDriveAccountStatus(api);
  if (!api || !status) return null;
  return (
    <>
      <GDriveAccountRows api={api} status={status} />
      {status.state === 'signed-in' && <DriveActivityPanel />}
      <SettingRow
        name="Google Drive sync"
        desc={
          status.state === 'signed-in'
            ? "All your workspaces sync through an 'Atlas Wiki Sync' folder in your Drive and merge on every device. Works offline; changes upload when you are back online."
            : 'Sign in to sync all your workspaces across devices.'
        }
        spreadCol={false}
      />
    </>
  );
};

function DriveActivityPanel() {
  const { rows, events, syncAll, online, running } = useDriveActivity();
  const failures = rows.filter(r => r.state === 'error');
  const active = rows.some(r => r.state === 'working');
  const waiting = rows.some(r => r.state === 'waiting');
  const summary = !online
    ? 'Offline. Changes stay on this device until you reconnect.'
    : running || active
      ? 'Syncing…'
      : failures.length
        ? 'Some changes could not sync.'
        : waiting || !rows.length
          ? 'Waiting for changes to sync.'
          : 'Up to date';
  return (
    <section aria-label="Sync activity" className={styles.activity}>
      <SettingRow
        name="Sync activity"
        desc={<span role="status">{summary}</span>}
      >
        <Button
          variant="primary"
          disabled={!syncAll || running}
          onClick={() => void syncAll?.()}
        >
          {running
            ? 'Syncing…'
            : failures.length
              ? 'Retry sync'
              : 'Sync everything'}
        </Button>
      </SettingRow>
      <div className={styles.entries}>
        {[...rows]
          .sort((a, b) => a.label.localeCompare(b.label))
          .map(row => (
            <div key={row.id} className={styles.entry} data-state={row.state}>
              <span aria-hidden="true" className={styles.dot} />
              <div>
                <strong>{row.label}</strong>
                <div
                  className={
                    row.state === 'error' ? styles.gdriveError : styles.detail
                  }
                >
                  {row.detail}
                </div>
              </div>
              <time>{new Date(row.time).toLocaleTimeString()}</time>
            </div>
          ))}
      </div>
      {events.length > 0 && (
        <details>
          <summary>Recent failures ({events.length})</summary>
          {events.map(event => (
            <div
              key={event.id + event.time + event.detail}
              className={styles.detail}
            >
              {new Date(event.time).toLocaleTimeString()} · {event.label} ·{' '}
              {event.detail}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
