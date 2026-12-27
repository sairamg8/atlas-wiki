import {
  SettingRow,
  SettingWrapper,
} from '@affine/component/setting-components';
import { Button } from '@affine/component/ui/button';
import { useNavigateHelper } from '@affine/core/components/hooks/use-navigate-helper';
import { GlobalDialogService } from '@affine/core/modules/dialogs';
import { useI18n } from '@affine/i18n';
import { useService } from '@toeverything/infra';
import { useCallback } from 'react';

/**
 * Atlas: "Import workspace" lives here instead of the workspace switcher
 * menu. Opens a workspace file (.affine) exported from this app.
 */
export const ImportWorkspaceRow = () => {
  const t = useI18n();
  const globalDialogService = useService(GlobalDialogService);
  const { openPage } = useNavigateHelper();

  const onImport = useCallback(() => {
    globalDialogService.open('import-workspace', undefined, payload => {
      if (payload) openPage(payload.workspace.id, 'all');
    });
  }, [globalDialogService, openPage]);

  return (
    <SettingWrapper>
      <SettingRow
        name={t['com.affine.workspace.local.import']()}
        desc="Open a workspace file (.affine) exported from Atlas Wiki or AFFiNE."
      >
        <Button data-testid="settings-import-workspace" onClick={onImport}>
          {t['com.affine.workspace.local.import']()}
        </Button>
      </SettingRow>
    </SettingWrapper>
  );
};
