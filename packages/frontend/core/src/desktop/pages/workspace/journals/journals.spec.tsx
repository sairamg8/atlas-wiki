// @vitest-environment happy-dom
import { JournalService } from '@affine/core/modules/journal';
import { ViewService, WorkbenchService } from '@affine/core/modules/workbench';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Framework, FrameworkRoot, LiveData } from '@toeverything/infra';
import { afterEach, expect, test, vi } from 'vitest';

import { JournalsPageWithConfirmation } from './index';

vi.mock('@affine/i18n', () => ({
  useI18n: () => new Proxy({}, { get: (_, key) => () => String(key) }),
}));
vi.mock('@affine/component', () => ({
  Button: ({ children }: { children: string }) => <button>{children}</button>,
  WeekDatePicker: () => null,
}));
vi.mock('@affine/core/blocksuite/block-suite-editor/journal-doc-title', () => ({
  BlocksuiteEditorJournalDocTitleUI: () => null,
}));
vi.mock('../layouts/all-doc-sidebar-tabs', () => ({
  AllDocSidebarTabs: () => null,
}));
vi.mock('@affine/core/modules/workbench', async original => ({
  ...(await original<object>()),
  ViewBody: ({ children }: { children: string }) => children,
  ViewHeader: () => null,
  ViewIcon: () => null,
  ViewTitle: () => null,
}));

afterEach(cleanup);

test('a journal that arrives from another device replaces "No journal for this day"', () => {
  vi.stubGlobal('BUILD_CONFIG', { isMobileEdition: false });
  const journals$ = new LiveData<{ id: string }[]>([]);
  const replace = vi.fn();
  const openDoc = vi.fn();
  const location$ = new LiveData({
    pathname: '/journals',
    search: '?date=2026-12-22',
  });
  const framework = new Framework();
  framework
    .service(JournalService, {
      journalsByDate$: () => journals$,
    } as unknown as JournalService)
    .service(WorkbenchService, {
      workbench: { openDoc },
    } as unknown as WorkbenchService)
    .service(ViewService, {
      view: { location$, replace },
    } as unknown as ViewService);
  render(
    <FrameworkRoot framework={framework.provider()}>
      <JournalsPageWithConfirmation />
    </FrameworkRoot>
  );
  screen.getByText('com.affine.journal.placeholder.title');

  act(() => journals$.next([{ id: 'made-there' }]));
  // In its own half of a split view, whichever half is active.
  expect(replace).toHaveBeenCalledWith('/made-there');
  expect(openDoc).not.toHaveBeenCalled();
});
