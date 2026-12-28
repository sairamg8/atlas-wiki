import { MenuItem } from '@affine/component';
import { GuardService } from '@affine/core/modules/permissions';
import { useI18n } from '@affine/i18n';
import { EditIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';
import { createContext, useContext } from 'react';

/**
 * Atlas: asks for the new name of a canvas. The Canvas page provides it, since
 * a row can go away with its menu while the dialog is open.
 */
export const CanvasRenameContext = createContext<
  ((docId: string) => void) | null
>(null);

/** "Rename" in the menu of a canvas; renders nothing outside the Canvas page. */
export const CanvasRenameMenuItem = ({ docId }: { docId: string }) => {
  const t = useI18n();
  const askRename = useContext(CanvasRenameContext);
  const guardService = useService(GuardService);
  const canRename = useLiveData(guardService.can$('Doc_Update', docId));
  if (!askRename) return null;

  return (
    <MenuItem
      prefixIcon={<EditIcon />}
      data-testid="canvas-rename"
      disabled={!canRename}
      onClick={() => askRename(docId)}
    >
      {t['com.affine.menu.rename']()}
    </MenuItem>
  );
};
