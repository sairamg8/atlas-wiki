// @vitest-environment happy-dom

import { DocsService } from '@affine/core/modules/doc';
import { ViewService } from '@affine/core/modules/workbench/services/view';
import { WorkspaceService } from '@affine/core/modules/workspace';
import { act, render, screen } from '@testing-library/react';
import { Framework, FrameworkRoot, LiveData } from '@toeverything/infra';
import { expect, test, vi } from 'vitest';

import { DetailPageWrapper } from './detail-page-wrapper';

test('a doc that disappears while it is open is replaced by the not-found page', () => {
  const record$ = new LiveData<object | undefined>({ id: 'doc' });
  const release = vi.fn();
  const scope = { framework: new Framework().provider() };
  const editor = {
    bindWorkbenchView: () => () => {},
    dispose: () => {},
    scope,
  };
  const framework = new Framework();
  framework
    .service(WorkspaceService, {
      workspace: { engine: { doc: { addPriority: () => () => {} } } },
    } as unknown as WorkspaceService)
    .service(ViewService, { view: {} } as unknown as ViewService)
    .service(DocsService, {
      list: { isReady$: new LiveData(true), doc$: () => record$ },
      open: () => ({
        doc: {
          scope: { ...scope, get: () => ({ createEditor: () => editor }) },
          meta$: new LiveData({ trash: false }),
          blockSuiteDoc: {},
        },
        release,
      }),
    } as unknown as DocsService);

  render(
    <FrameworkRoot framework={framework.provider()}>
      <DetailPageWrapper
        pageId="doc"
        canAccess
        skeleton="loading"
        notFound="not found"
      >
        the text
      </DetailPageWrapper>
    </FrameworkRoot>
  );
  expect(screen.queryByText('the text')).not.toBeNull();

  act(() => record$.next(undefined));
  expect(release).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('the text')).toBeNull();
  expect(screen.queryByText('not found')).not.toBeNull();
});

test('SH3 missing document can be left offline and resumes checking on reconnect', () => {
  const ready = new LiveData(false);
  const record = new LiveData(undefined);
  const framework = new Framework();
  framework
    .service(WorkspaceService, {
      workspace: { engine: { doc: { addPriority: () => () => {} } } },
    } as unknown as WorkspaceService)
    .service(ViewService, { view: {} } as unknown as ViewService)
    .service(DocsService, {
      list: { isReady$: ready, doc$: () => record },
    } as unknown as DocsService);
  const network = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  try {
    const view = render(
      <FrameworkRoot framework={framework.provider()}>
        <DetailPageWrapper
          pageId="unknown"
          skeleton="checking"
          offline="unavailable offline"
          notFound="confirmed missing"
        />
      </FrameworkRoot>
    );
    expect(view.container.textContent).toBe('unavailable offline');
    network.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(view.container.textContent).toBe('checking');
    act(() => ready.next(true));
    expect(view.container.textContent).toBe('confirmed missing');
    view.unmount();
  } finally {
    network.mockRestore();
  }
});
