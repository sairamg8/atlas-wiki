import { notify } from '@affine/component';
import { useRegisterFindInPageCommands } from '@affine/core/components/hooks/affine/use-register-find-in-page-commands';
import { useRegisterWorkspaceCommands } from '@affine/core/components/hooks/use-register-workspace-commands';
import { RealtimeService } from '@affine/core/modules/cloud';
import { useWorkspaceHabitAlarms } from '@affine/core/modules/habits/use-habit-alarms';
import { useRegisterNavigationCommands } from '@affine/core/modules/navigation/view/use-register-navigation-commands';
import { QuickSearchContainer } from '@affine/core/modules/quicksearch';
import { useI18n } from '@affine/i18n';
import { useLiveData, useService } from '@toeverything/infra';
import { useEffect } from 'react';

import { useSaveErrorNotice } from './use-save-error-notice';

/**
 * @deprecated just for legacy code, will be removed in the future
 *
 * Atlas fork: AI side effects removed (AI template insert, upgrade-plan prompt, AI provider).
 */
export const WorkspaceSideEffects = () => {
  const t = useI18n();
  const realtimeConnectionError = useLiveData(
    useService(RealtimeService).connectionError$
  );

  useEffect(() => {
    if (!realtimeConnectionError) return;
    const message = {
      authentication:
        t['com.affine.realtime.connection-error.authentication'](),
      network: t['com.affine.realtime.connection-error.network'](),
      server: t['com.affine.realtime.connection-error.server'](),
      timeout: t['com.affine.realtime.connection-error.timeout'](),
    }[realtimeConnectionError.type];
    const id = notify.warning(
      {
        title: t['com.affine.realtime.connection-error.title'](),
        message,
      },
      { id: `realtime-connection-error:${realtimeConnectionError.endpoint}` }
    );
    return () => {
      notify.dismiss(id);
    };
  }, [realtimeConnectionError, t]);

  useSaveErrorNotice();
  useWorkspaceHabitAlarms();
  useRegisterWorkspaceCommands();
  useRegisterNavigationCommands();
  useRegisterFindInPageCommands();

  return <QuickSearchContainer />;
};
