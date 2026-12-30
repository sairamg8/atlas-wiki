import { AtlasLogo, Button, RowInput } from '@affine/component';
import { GDriveAccountRows } from '@affine/core/desktop/dialogs/setting/workspace-setting/storage/gdrive-sync';
import {
  useGDriveAccountApi,
  useGDriveAccountStatus,
} from '@affine/core/desktop/dialogs/setting/workspace-setting/storage/use-gdrive-account';
import { GlobalDialogService } from '@affine/core/modules/dialogs';
import { HabitIcon } from '@affine/core/modules/habits/icons';
import { DEFAULT_WORKSPACE_NAME } from '@affine/env/constant';
import {
  AllDocsIcon,
  CheckBoxCheckLinearIcon,
  EdgelessIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  TodayIcon,
} from '@blocksuite/icons/rc';
import { useService } from '@toeverything/infra';
import { type ReactNode, useCallback, useState } from 'react';

import * as styles from './start-page.css';

type View = 'welcome' | 'create' | 'settings';

/**
 * Atlas first run (no workspace on this device). Shaped like the app: a
 * sidebar whose workspace-name slot is a "Create workspace" button, the
 * usual entries (disabled until a workspace exists) and Settings, which
 * holds Google sign-in. Signing in pulls every workspace already in the
 * user's Drive (components/gdrive-auto-sync), and the index page opens it.
 */
export const StartPage = ({
  onCreate,
  creating,
  error,
}: {
  onCreate: (name: string) => void;
  creating: boolean;
  error: string | null;
}) => {
  const [view, setView] = useState<View>('welcome');
  const api = useGDriveAccountApi();
  const signedIn = useGDriveAccountStatus(api)?.state === 'signed-in';
  const globalDialogService = useService(GlobalDialogService);

  return (
    <div className={styles.root} data-testid="start-page">
      <nav className={styles.sidebar} aria-label="Start">
        <Button
          variant="primary"
          prefix={<PlusIcon />}
          className={styles.createButton}
          onClick={() => setView('create')}
          data-testid="start-create-workspace"
        >
          Create workspace
        </Button>
        <NavItem icon={<SearchIcon />} label="Search" disabled />
        <NavItem icon={<CheckBoxCheckLinearIcon />} label="Todos" disabled />
        <NavItem icon={<HabitIcon />} label="Habits" disabled />
        <NavItem icon={<EdgelessIcon />} label="Canvas" disabled />
        <NavItem icon={<AllDocsIcon />} label="All docs" disabled />
        <NavItem icon={<TodayIcon />} label="Journals" disabled />
        <NavItem
          icon={<SettingsIcon />}
          label="Settings"
          current={view === 'settings'}
          onClick={() => setView('settings')}
        />
      </nav>
      <main className={styles.main}>
        {view === 'create' ? (
          <CreateCard
            onCreate={onCreate}
            onCancel={() => setView('welcome')}
            creating={creating}
            error={error}
          />
        ) : view === 'settings' ? (
          <SettingsCard />
        ) : (
          <div className={styles.card}>
            <AtlasLogo size={48} />
            <h1 className={styles.title}>Welcome to Atlas Wiki</h1>
            <p className={styles.hint}>
              Create a workspace to start writing.
              {signedIn
                ? ' You are signed in: workspaces in your Google Drive open here as soon as they are found.'
                : api
                  ? ' Already use Atlas Wiki on another device? Sign in with Google in Settings and your workspaces come over.'
                  : ''}
            </p>
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
            <div className={styles.actions}>
              <Button variant="primary" onClick={() => setView('create')}>
                Create workspace
              </Button>
              {api && !signedIn ? (
                <Button onClick={() => setView('settings')}>
                  Sign in with Google
                </Button>
              ) : null}
              {BUILD_CONFIG.isElectron ? (
                // The index page opens the workspace once it is in the list.
                <Button
                  onClick={() =>
                    globalDialogService.open('import-workspace', undefined)
                  }
                >
                  Open a backup
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

const NavItem = ({
  icon,
  label,
  disabled,
  current,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  disabled?: boolean;
  current?: boolean;
  onClick?: () => void;
}) => (
  <button
    type="button"
    className={styles.navItem}
    aria-disabled={disabled || undefined}
    aria-current={current ? 'page' : undefined}
    onClick={disabled ? undefined : onClick}
  >
    <span className={styles.navIcon}>{icon}</span>
    {label}
  </button>
);

const CreateCard = ({
  onCreate,
  onCancel,
  creating,
  error,
}: {
  onCreate: (name: string) => void;
  onCancel: () => void;
  creating: boolean;
  error: string | null;
}) => {
  const [name, setName] = useState('');
  const submit = useCallback(() => {
    if (creating) return;
    onCreate(name.trim() || DEFAULT_WORKSPACE_NAME);
  }, [creating, name, onCreate]);

  return (
    <div className={styles.card} data-testid="first-workspace-prompt">
      <h1 className={styles.title}>Name your workspace</h1>
      <p className={styles.hint}>
        Press Enter to use <b>{DEFAULT_WORKSPACE_NAME}</b>. You can rename it
        later in Settings.
      </p>
      <RowInput
        autoFocus
        className={styles.input}
        data-testid="first-workspace-name"
        placeholder={DEFAULT_WORKSPACE_NAME}
        maxLength={64}
        value={name}
        disabled={creating}
        onChange={setName}
        onEnter={submit}
      />
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button
          variant="primary"
          loading={creating}
          onClick={submit}
          data-testid="first-workspace-create"
        >
          Create
        </Button>
        <Button onClick={onCancel} disabled={creating}>
          Cancel
        </Button>
      </div>
    </div>
  );
};

const SettingsCard = () => {
  const api = useGDriveAccountApi();
  const status = useGDriveAccountStatus(api);
  return (
    <div className={styles.card}>
      <h1 className={styles.title}>Settings</h1>
      {api && status ? (
        <>
          <GDriveAccountRows api={api} status={status} />
          <p className={styles.hint}>
            {status.state === 'signed-in'
              ? 'Signed in. Workspaces in your Google Drive open here as soon as they are found. Have none yet? Create a workspace and it syncs automatically.'
              : 'Sign in to bring the workspaces you synced on another device. Everything you create afterwards syncs too.'}
          </p>
        </>
      ) : (
        <p className={styles.hint}>
          Google Drive sync is available in the desktop and Android apps. Create
          a workspace to see the rest of the settings.
        </p>
      )}
    </div>
  );
};
