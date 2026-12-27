import { MenuItem } from '@affine/component/ui/menu';
import { DefaultServerService } from '@affine/core/modules/cloud';
import { ServerFeature } from '@affine/graphql';
import { useI18n } from '@affine/i18n';
import { PlusIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';

import * as styles from './index.css';

// Atlas: "Import workspace" moved to Settings > Backup.
export const AddWorkspace = ({
  onNewWorkspace,
}: {
  onNewWorkspace?: () => void;
}) => {
  const t = useI18n();
  const defaultServerService = useService(DefaultServerService);
  const enableLocalWorkspace = useLiveData(
    defaultServerService.server.config$.selector(
      c =>
        c.features.includes(ServerFeature.LocalWorkspace) ||
        BUILD_CONFIG.isNative
    )
  );

  return (
    <MenuItem
      block={true}
      prefixIcon={<PlusIcon />}
      prefixIconClassName={styles.prefixIcon}
      onClick={onNewWorkspace}
      data-testid="new-workspace"
      className={styles.ItemContainer}
    >
      <div className={styles.ItemText}>
        {enableLocalWorkspace
          ? t['com.affine.workspaceList.addWorkspace.create']()
          : t['com.affine.workspaceList.addWorkspace.create-cloud']()}
      </div>
    </MenuItem>
  );
};
