import { MenuLinkItem } from '@affine/core/modules/app-sidebar/views';
import { HabitIcon } from '@affine/core/modules/habits/icons';
import { WorkbenchService } from '@affine/core/modules/workbench';
import { useLiveData, useService } from '@toeverything/infra';

/** Atlas: sidebar entry for the Habits screen (pages/workspace/habits). */
export const AppSidebarHabitsButton = () => {
  const workbench = useService(WorkbenchService).workbench;
  const active = useLiveData(
    workbench.location$.selector(location => location.pathname === '/habits')
  );
  return (
    <MenuLinkItem
      data-testid="slider-bar-habits-button"
      active={active}
      to={'/habits'}
      icon={<HabitIcon />}
    >
      Habits
    </MenuLinkItem>
  );
};
