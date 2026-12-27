// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { LiveData } from '@toeverything/infra';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const page = vi.hoisted(() => ({
  services: new Map<string, unknown>(),
  confirm: undefined as (() => Promise<void>) | undefined,
}));
vi.mock('lottie-web', () => ({ default: {} }));
vi.mock('lottie-react', () => ({ default: () => null, useLottie: () => ({}) }));
// The page, its list, the toolbar and Ctrl+A are real; the rest stands in.
vi.mock('@affine/component', async original => ({
  ...(await original<object>()),
  useConfirmModal: () => ({
    openConfirmModal: (options: { onConfirm: () => Promise<void> }) => {
      page.confirm = options.onConfirm;
    },
  }),
  usePromptModal: () => ({ openPromptModal: vi.fn() }),
}));
vi.mock('@toeverything/infra', async original => ({
  ...(await original<object>()),
  // A service is asked for by its class, or by an identifier.
  useService: (token: { name?: string; identifierName?: string }) =>
    page.services.get(token.identifierName ?? token.name ?? '') ?? {},
}));
vi.mock('@affine/core/modules/workbench', () => {
  const Pass = ({ children }: { children: React.ReactNode }) => children;
  return {
    ViewBody: Pass,
    ViewHeader: Pass,
    ViewIcon: () => null,
    ViewTitle: () => null,
    useIsActiveView: () => true,
  };
});
vi.mock('@affine/core/components/explorer/docs-view/doc-list-item', () => ({
  DocListItem: () => null,
}));
vi.mock('@affine/core/components/affine/empty', () => ({
  EmptyDocs: () => null,
}));
vi.mock('../layouts/all-doc-sidebar-tabs', () => ({
  AllDocSidebarTabs: () => null,
}));
vi.mock('./all-page-header', () => ({ AllDocsHeader: () => null }));
vi.mock('./migration-data', () => ({
  MigrationAllDocsDataNotification: () => null,
}));
vi.mock('./pinned-collections', () => ({
  PinnedCollections: ({
    onActiveCollection,
  }: {
    onActiveCollection: (id: string) => void;
  }) => (
    <button data-testid="collection" onClick={() => onActiveCollection('c')} />
  ),
}));

import { AllPage } from './all-page';

let trashed: string[];
let listed$: LiveData<string[]>;

beforeEach(() => {
  trashed = [];
  listed$ = new LiveData(['doc-1', 'doc-2', 'doc-3']);
  const collection$ = new LiveData({
    info$: new LiveData({ rules: { filters: [] }, allowList: ['doc-1'] }),
  });
  page.services = new Map<string, unknown>([
    [
      'CollectionService',
      {
        collectionDataReady$: new LiveData(true),
        collection$: () => collection$,
      },
    ],
    [
      'PinnedCollectionService',
      {
        pinnedCollectionDataReady$: new LiveData(true),
        pinnedCollections$: new LiveData([{ collectionId: 'c' }]),
      },
    ],
    ['WorkspaceLocalState', { get: () => undefined, set: () => {} }],
    [
      'CollectionRulesService',
      {
        watch: ({ extraAllowList }: { extraAllowList?: string[] }) =>
          listed$.map(ids => ({
            groups: [{ key: '', items: extraAllowList ?? ids }],
          })),
      },
    ],
    [
      'DocsService',
      {
        list: {
          doc$: (id: string) =>
            new LiveData({ moveToTrash: async () => void trashed.push(id) }),
        },
      },
    ],
  ]);
});
afterEach(cleanup);

const selectAll = () =>
  act(async () => {
    fireEvent.keyDown(document.body, { key: 'a', ctrlKey: true });
  });
const deleteSelected = async (ui: ReturnType<typeof render>) => {
  await act(async () => {
    fireEvent.click(ui.getByTestId('list-toolbar-delete'));
  });
  await act(async () => page.confirm?.());
};

test('Delete leaves selected docs alone that the list no longer shows', async () => {
  const ui = render(<AllPage />);
  await selectAll();
  await act(async () => void fireEvent.click(ui.getByTestId('collection')));
  await deleteSelected(ui);
  expect(trashed).toEqual(['doc-1']);
});

test('a live refresh of the list keeps the selection', async () => {
  const ui = render(<AllPage />);
  await selectAll();
  await act(async () => listed$.next(['new', 'doc-3', 'doc-2', 'doc-1']));
  await deleteSelected(ui);
  expect(trashed).toEqual(['doc-1', 'doc-2', 'doc-3']);
});
