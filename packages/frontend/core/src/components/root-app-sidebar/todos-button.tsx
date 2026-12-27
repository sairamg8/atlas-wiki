import { MenuLinkItem } from '@affine/core/modules/app-sidebar/views';
import { WorkbenchService } from '@affine/core/modules/workbench';
import { CheckBoxCheckLinearIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';

import { TodosFocusPostfix, useFocusGlance } from './todos-focus-timer';

/**
 * Atlas: sidebar entry for the Todos screen (pages/workspace/todos). While a
 * focus exists it shows the focused todo's name (truncated) instead of
 * "Todos", with its timer and pause button on the right.
 */
export const AppSidebarTodosButton = () => {
  const workbench = useService(WorkbenchService).workbench;
  const location = useLiveData(workbench.location$);
  const glance = useFocusGlance();
  const label = glance ? glance.title || 'Focus' : 'Todos';
  return (
    <MenuLinkItem
      data-testid="slider-bar-todos-button"
      active={location.pathname.startsWith('/todos')}
      to={'/todos'}
      icon={<CheckBoxCheckLinearIcon />}
      title={glance ? `Todos: ${label}` : undefined}
      postfix={glance ? <TodosFocusPostfix glance={glance} /> : undefined}
      postfixDisplay="always"
    >
      {label}
    </MenuLinkItem>
  );
};
