// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { WorkspaceTabs } from './WorkspaceTabs';

afterEach(cleanup);

it('Escape closes the open menu and leaves the editor behind it alone', () => {
  const closeEditor = vi.fn();
  window.addEventListener('keydown', closeEditor);
  const none = vi.fn();
  render(
    <WorkspaceTabs
      workspaces={[]}
      items={[]}
      activeWorkspaceId="w"
      timeFilter="today"
      showTimeRibbon
      filteredCount={0}
      totalInWorkspace={0}
      singleWipMode
      onToggleSingleWip={none}
      onSelectWorkspace={none}
      onCreateWorkspace={none}
      groups={{ create: none, rename: none, remove: none }}
      onSelectTimeFilter={none}
    />
  );
  const time = screen.getByTitle('Filter by Timeframe');
  fireEvent.click(time);
  expect(time.getAttribute('aria-expanded')).toBe('true');
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(time.getAttribute('aria-expanded')).toBe('false');
  expect(closeEditor).not.toHaveBeenCalled();
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(closeEditor).toHaveBeenCalledOnce();
  window.removeEventListener('keydown', closeEditor);
});
