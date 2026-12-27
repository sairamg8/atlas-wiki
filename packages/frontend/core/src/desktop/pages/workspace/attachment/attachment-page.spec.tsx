// @vitest-environment happy-dom
import { DocsService } from '@affine/core/modules/doc';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Framework, FrameworkRoot, LiveData } from '@toeverything/infra';
import { Subject } from 'rxjs';
import { afterEach, expect, test, vi } from 'vitest';

import { AttachmentPage } from './index';

vi.mock('@affine/core/blocksuite/attachment-viewer', () => ({
  AttachmentViewerView: ({ model }: { model: { props: { name: string } } }) => (
    <p>{model.props.name}</p>
  ),
}));
vi.mock('../../../../modules/workbench', () => ({
  ViewIcon: () => null,
  ViewTitle: () => null,
}));
vi.mock('../../404', () => ({ PageNotFound: () => <p>gone</p> }));

afterEach(cleanup);

test('the page follows a rename and a delete of the file on another device', async () => {
  const blockUpdated = new Subject<{ type: string; id: string }>();
  const blocks = new Map([
    ['file', { props: { name: 'old.txt', type: 'text/plain' } }],
  ]);
  const framework = new Framework();
  const doc = {
    blockSuiteDoc: {
      ready: true,
      slots: { blockUpdated },
      getModelById: (id: string) => blocks.get(id) ?? null,
    },
    addPriorityLoad: () => () => {},
    waitForSyncReady: async () => {},
    scope: { framework: framework.provider() },
  };
  const record$ = new LiveData({ id: 'doc' });
  framework.service(DocsService, {
    list: { doc$: () => record$ },
    open: () => ({ doc, release: () => {} }),
  } as unknown as DocsService);
  render(
    <FrameworkRoot framework={framework.provider()}>
      <AttachmentPage pageId="doc" attachmentId="file" />
    </FrameworkRoot>
  );
  await screen.findByText('old.txt');

  const file = blocks.get('file');
  if (file) file.props.name = 'new.txt';
  act(() => blockUpdated.next({ type: 'update', id: 'file' }));
  expect(screen.queryByText('new.txt')).not.toBeNull();

  act(() => blockUpdated.next({ type: 'delete', id: 'file' }));
  expect(screen.queryByText('gone')).not.toBeNull();
});
