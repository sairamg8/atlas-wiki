import type { PointerEvent } from 'react';

/**
 * A menu fades out after a choice and moves away under the mouse. Radix takes
 * that for the mouse leaving the entry and focuses the menu again, so the page
 * which the choice has opened would lose the cursor.
 */
function ignoreMouseWhileClosing(event: PointerEvent<HTMLElement>) {
  const menu = event.currentTarget.closest<HTMLElement>(
    '[data-radix-menu-content]'
  );
  if (menu?.dataset.state === 'closed') event.preventDefault();
}

export const closingMenuItemProps = {
  onPointerMove: ignoreMouseWhileClosing,
  onPointerLeave: ignoreMouseWhileClosing,
};
