import { NotificationCenter } from '@affine/component';
import {
  UpdateContext,
  useUpdateController,
} from '@affine/core/modules/atlas-update';
import { DefaultServerService } from '@affine/core/modules/cloud';
import { useHabitAlarms } from '@affine/core/modules/habits/use-habit-alarms';
import { TodosProvider } from '@tessera/module/hooks/useTodosSync';
import { FrameworkScope, useService } from '@toeverything/infra';
import { useCallback, useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';

import { GDriveAutoSync } from '../../../components/gdrive-auto-sync';
import { GlobalDialogs } from '../../dialogs';
import { useTesseraAccount } from '../workspace/todos/use-tessera-account';
import { AffineUpdatePrompt } from './affine-update-prompt';
import { CustomThemeModifier } from './custom-theme';
import { FindInPagePopup } from './find-in-page/find-in-page-popup';

/** Inside TodosProvider: habits ring through the alarms of the todos. */
const HabitAlarms = () => {
  useHabitAlarms();
  return null;
};

export const RootWrapper = () => {
  useTesseraAccount();
  const navigate = useNavigate();
  const handleSyncNavigate = useCallback(
    (path: string) => {
      Promise.resolve(navigate(path, { replace: true })).catch(console.error);
    },
    [navigate]
  );
  const updates = useUpdateController();
  const defaultServerService = useService(DefaultServerService);
  const [isServerReady, setIsServerReady] = useState(false);

  useEffect(() => {
    if (isServerReady) {
      return;
    }
    const abortController = new AbortController();
    defaultServerService.server
      .waitForConfigRevalidation(abortController.signal)
      .then(() => setIsServerReady(true))
      .catch(console.error);
    return () => abortController.abort();
  }, [defaultServerService, isServerReady]);

  return (
    <FrameworkScope scope={defaultServerService.server.scope}>
      <UpdateContext.Provider value={updates}>
        <TodosProvider>
          <GDriveAutoSync onNavigate={handleSyncNavigate}>
            <GlobalDialogs />
            <NotificationCenter />
            <HabitAlarms />
            {BUILD_CONFIG.isElectron && <AffineUpdatePrompt />}
            <Outlet />
          </GDriveAutoSync>
        </TodosProvider>
      </UpdateContext.Provider>
      <CustomThemeModifier />
      {BUILD_CONFIG.isElectron && <FindInPagePopup />}
    </FrameworkScope>
  );
};
