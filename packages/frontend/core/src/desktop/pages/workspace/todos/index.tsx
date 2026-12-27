import '@tessera/module/styles/tokens.css';
import '@tessera/module/styles/app.css';
import './theme.css';

import {
  GlobalDialogService,
  WorkspaceDialogService,
} from '@affine/core/modules/dialogs';
import {
  useIsActiveView,
  ViewBody,
  ViewIcon,
  ViewTitle,
} from '@affine/core/modules/workbench';
import {
  WorkspaceService,
  WorkspacesService,
} from '@affine/core/modules/workspace';
import { Todos } from '@tessera/module/App';
import { onOpenTodosSettings } from '@tessera/module/services/shellEvents';
import { LiveData, useLiveData, useService } from '@toeverything/infra';
import clsx from 'clsx';
import { useTheme } from 'next-themes';
import { useEffect, useMemo } from 'react';

import { useDriveActivity } from '../../../../components/gdrive-auto-sync/activity';
import * as styles from './index.css';
import { TodosToolbar } from './toolbar';

export const Component = () => {
  const dialogs = useService(WorkspaceDialogService);
  const globalDialogs = useService(GlobalDialogService);
  const current = useService(WorkspaceService).workspace;
  const service = useService(WorkspacesService);
  const active = useIsActiveView();
  const { syncAll } = useDriveActivity();
  const { resolvedTheme } = useTheme();
  // Cached profiles give us names offline without opening other editors.
  const directory$ = useMemo(
    () =>
      LiveData.computed(get => {
        const others = get(service.list.workspaces$).filter(
          w => w.flavour === 'local' && w.id !== current.id
        );
        return [current.meta, ...others].map(meta => ({
          id: meta.id,
          name:
            (meta.id === current.id && get(current.name$)) ||
            get(service.getProfile(meta).name$) ||
            '',
        }));
      }),
    [current, service]
  );
  const directory = useLiveData(directory$);
  useEffect(() => {
    if (!active) return;
    return onOpenTodosSettings(() =>
      dialogs.open('setting', { activeTab: 'todos' })
    );
  }, [active, dialogs]);
  return (
    <>
      <ViewTitle title="Todos" />
      <ViewIcon icon="todos" />
      <ViewBody>
        <div className={clsx(styles.root, 'atlas-scope-tessera')}>
          <Todos
            isActive={active}
            dark={resolvedTheme === 'dark'}
            directory={directory}
            Toolbar={TodosToolbar}
            syncAll={syncAll}
            openStorage={() =>
              dialogs.open('setting', { activeTab: 'workspace:storage' })
            }
            createWorkspace={() => globalDialogs.open('create-workspace', {})}
          />
        </div>
      </ViewBody>
    </>
  );
};
