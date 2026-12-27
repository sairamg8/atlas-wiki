import {
  SettingHeader,
  SettingWrapper,
} from '@affine/component/setting-components';
import { WorkspaceService } from '@affine/core/modules/workspace';
import { useI18n } from '@affine/i18n';
import { useService } from '@toeverything/infra';

import { BlobManagementPanel } from './blob-management';
import { DesktopExportPanel } from './export';
import { GDriveSyncPanel } from './gdrive-sync';

// Atlas fork: local workspaces only. The "Enable AFFiNE Sync" panel, the cloud quota
// panel and the canary-only disk sync panel are removed.
export const WorkspaceSettingStorage = (_props: {
  onCloseSetting: () => void;
}) => {
  const t = useI18n();
  const workspace = useService(WorkspaceService).workspace;
  return (
    <>
      <SettingHeader
        title={t['Storage']()}
        subtitle={t['com.affine.settings.workspace.storage.subtitle']()}
      />
      {(BUILD_CONFIG.isElectron || BUILD_CONFIG.isAndroid) && (
        <SettingWrapper title="Google Drive">
          <GDriveSyncPanel />
        </SettingWrapper>
      )}
      {BUILD_CONFIG.isElectron && (
        <SettingWrapper>
          <DesktopExportPanel workspace={workspace} />
        </SettingWrapper>
      )}
      <SettingWrapper>
        <BlobManagementPanel />
      </SettingWrapper>
    </>
  );
};
