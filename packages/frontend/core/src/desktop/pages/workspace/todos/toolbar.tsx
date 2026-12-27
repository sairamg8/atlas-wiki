import { Button, IconButton, Menu, MenuItem } from '@affine/component';
import { useDriveActivity } from '@affine/core/components/gdrive-auto-sync/activity';
import { Header } from '@affine/core/components/pure/header';
import { WorkspaceDialogService } from '@affine/core/modules/dialogs';
import { ViewHeader } from '@affine/core/modules/workbench';
import {
  ArrowDownSmallIcon,
  CheckBoxCheckLinearIcon,
  SettingsIcon,
} from '@blocksuite/icons/rc';
import type { TodosToolbarProps } from '@tessera/module/App';
import { useService } from '@toeverything/infra';

import * as styles from './index.css';

export function TodosToolbar({
  syncStatus,
  syncNow,
  openStorage,
}: TodosToolbarProps) {
  const dialogs = useService(WorkspaceDialogService);
  const { running, rows } = useDriveActivity();
  const failed = rows.some(r => r.state === 'error');
  const busy = running || rows.some(r => r.state === 'working');
  return (
    <ViewHeader>
      <Header
        left={
          <div className={styles.group}>
            <CheckBoxCheckLinearIcon fontSize={18} /> Todos
          </div>
        }
        right={
          <div className={styles.group}>
            <Menu
              contentOptions={{ align: 'end' }}
              items={
                <>
                  {syncNow && !running ? (
                    <MenuItem onSelect={syncNow}>Sync everything now</MenuItem>
                  ) : null}
                  <MenuItem onSelect={openStorage}>
                    Sync activity and storage
                  </MenuItem>
                </>
              }
            >
              <Button
                variant="plain"
                suffix={<ArrowDownSmallIcon />}
                aria-label="Google Drive sync"
              >
                <span className={styles.status} role="status">
                  {failed ? 'Sync failed' : busy ? 'Syncing…' : syncStatus}
                </span>
              </Button>
            </Menu>
            <IconButton
              icon={<SettingsIcon />}
              aria-label="Todo settings"
              tooltip="Todo settings"
              onClick={() => dialogs.open('setting', { activeTab: 'todos' })}
            />
          </div>
        }
      />
    </ViewHeader>
  );
}
