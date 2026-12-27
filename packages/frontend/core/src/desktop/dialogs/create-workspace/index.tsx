import { Button, ConfirmModal, notify, RowInput } from '@affine/component';
import { useAsyncCallback } from '@affine/core/components/hooks/affine-async-hooks';
import type {
  DialogComponentProps,
  GLOBAL_DIALOG_SCHEMA,
} from '@affine/core/modules/dialogs';
import { WorkspacesService } from '@affine/core/modules/workspace';
import { createEmptyWorkspace } from '@affine/core/utils/first-app-data';
import { useI18n } from '@affine/i18n';
import track from '@affine/track';
import { useService } from '@toeverything/infra';
import { useCallback, useState } from 'react';

import * as styles from './index.css';

// Atlas fork: workspaces are always local. The "Workspace type" (AFFiNE Cloud /
// self-hosted server) selector and the sign-in gate are removed.
export const CreateWorkspaceDialog = ({
  serverId: _serverId,
  close,
  ...props
}: DialogComponentProps<GLOBAL_DIALOG_SCHEMA['create-workspace']>) => {
  const t = useI18n();
  const [workspaceName, setWorkspaceName] = useState('');
  const [loading, setLoading] = useState(false);
  const workspacesService = useService(WorkspacesService);
  const name = workspaceName.trim();

  const handleCreate = useAsyncCallback(async () => {
    if (loading || !name) return;
    setLoading(true);
    track.$.$.$.createWorkspace({ flavour: 'local' });
    try {
      const { meta, defaultDocId } = await createEmptyWorkspace(
        workspacesService,
        'local',
        name
      );
      close({ metadata: meta, defaultDocId });
    } catch (e) {
      console.error(e);
      notify.error({
        title: 'Failed to create workspace',
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setLoading(false);
    }
  }, [close, loading, name, workspacesService]);

  const onOpenChange = useCallback(
    (open: boolean) => {
      if (!open) close();
    },
    [close]
  );

  return (
    <ConfirmModal
      open
      onOpenChange={onOpenChange}
      title={t['com.affine.nameWorkspace.title']()}
      description={t['com.affine.nameWorkspace.description']()}
      cancelText={t['com.affine.nameWorkspace.button.cancel']()}
      closeButtonOptions={{
        ['data-testid' as string]: 'create-workspace-close-button',
      }}
      contentOptions={{}}
      childrenContentClassName={styles.content}
      customConfirmButton={() => (
        <Button
          disabled={!name}
          data-testid="create-workspace-create-button"
          variant="primary"
          onClick={handleCreate}
          loading={loading}
        >
          {t['com.affine.nameWorkspace.button.create']()}
        </Button>
      )}
      {...props}
    >
      <section className={styles.section}>
        <label className={styles.label}>
          {t['com.affine.nameWorkspace.subtitle.workspace-name']()}
        </label>
        <RowInput
          autoFocus
          className={styles.input}
          data-testid="create-workspace-input"
          placeholder={t['com.affine.nameWorkspace.placeholder']()}
          maxLength={64}
          minLength={0}
          onChange={setWorkspaceName}
          onEnter={handleCreate}
        />
      </section>
    </ConfirmModal>
  );
};
