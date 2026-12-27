import { MenuLinkItem } from '@affine/core/modules/app-sidebar/views';
import { WorkbenchService } from '@affine/core/modules/workbench';
import { EdgelessIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';

/** Atlas: sidebar entry for the Canvas screen (pages/workspace/canvas). */
export const AppSidebarCanvasButton = () => {
  const workbench = useService(WorkbenchService).workbench;
  const active = useLiveData(
    workbench.location$.selector(location => location.pathname === '/canvas')
  );
  return (
    <MenuLinkItem
      data-testid="slider-bar-canvas-button"
      active={active}
      to={'/canvas'}
      icon={<EdgelessIcon />}
    >
      Canvas
    </MenuLinkItem>
  );
};
