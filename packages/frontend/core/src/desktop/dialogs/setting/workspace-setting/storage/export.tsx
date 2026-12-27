import { notify } from '@affine/component';
import { SettingRow } from '@affine/component/setting-components';
import { Button } from '@affine/component/ui/button';
import { useAsyncCallback } from '@affine/core/components/hooks/affine-async-hooks';
import { DesktopApiService } from '@affine/core/modules/desktop-api';
import type { Workspace } from '@affine/core/modules/workspace';
import { getGDriveSyncEnabled } from '@affine/core/modules/workspace-engine/impls/gdrive-config';
import { useI18n } from '@affine/i18n';
import { universalId } from '@affine/nbstore';
import track from '@affine/track';
import { ExportIcon } from '@blocksuite/icons/rc';
import { useService } from '@toeverything/infra';
import { useState } from 'react';
import { firstValueFrom } from 'rxjs';

interface ExportPanelProps {
  workspace: Workspace;
}

export const DesktopExportPanel = ({ workspace }: ExportPanelProps) => {
  const t = useI18n();
  const [saving, setSaving] = useState(false);
  const desktopApi = useService(DesktopApiService);
  // Files of a Drive workspace may not have arrived on this computer yet.
  const [fullSyncing, setFullSyncing] = useState(false);

  const onExport = useAsyncCallback(async () => {
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      track.$.settingsPanel.workspace.export({
        type: 'workspace',
      });

      const result = await desktopApi.handler?.dialog.saveDBFileAs(
        universalId({
          peer: workspace.flavour,
          type: 'workspace',
          id: workspace.id,
        }),
        workspace.name$.getValue() ?? 'db'
      );
      if (result?.error) {
        throw new Error(result.detail || t[result.error]());
      }
      if (result?.canceled) return;
      if (!result?.filePath) {
        throw new Error('Backup did not return a file path');
      }
      notify.success({ title: t['Export success']() });
    } catch (e: any) {
      notify.error({ title: t['Export failed'](), message: e.message });
    } finally {
      setSaving(false);
    }
  }, [desktopApi, saving, t, workspace]);

  const fullSync = useAsyncCallback(async () => {
    const { blob, doc } = workspace.engine;
    setFullSyncing(true);
    try {
      await blob.fullDownload();
      await doc.waitForSynced();
      const files = await firstValueFrom(blob.state$);
      if (files.error) {
        throw new Error(`${files.error} file transfers failed`);
      }
      onExport();
    } catch (e: any) {
      notify.error({ title: t['Export failed'](), message: e.message });
    } finally {
      setFullSyncing(false);
    }
  }, [onExport, t, workspace.engine]);

  if (!getGDriveSyncEnabled(workspace.id)) {
    return (
      <SettingRow
        name={t['Full Backup']()}
        desc={t['Full Backup Description']()}
      >
        <Button
          variant="primary"
          data-testid="export-affine-backup"
          onClick={onExport}
          disabled={saving || fullSyncing}
        >
          {t['Full Backup']()}
        </Button>
      </SettingRow>
    );
  }

  return (
    <>
      <SettingRow name={t['Full Backup']()} desc={t['Full Backup Hint']()}>
        <Button
          variant="primary"
          data-testid="export-affine-full-sync"
          onClick={fullSync}
          loading={fullSyncing}
          disabled={fullSyncing || saving}
          prefix={<ExportIcon />}
        >
          {t['Full Backup']()}
        </Button>
      </SettingRow>
      <SettingRow
        name={t['Quick Export']()}
        desc={t['Quick Export Description']()}
      >
        <Button
          data-testid="export-affine-backup"
          onClick={onExport}
          disabled={saving || fullSyncing}
        >
          {t['Quick Export']()}
        </Button>
      </SettingRow>
    </>
  );
};
