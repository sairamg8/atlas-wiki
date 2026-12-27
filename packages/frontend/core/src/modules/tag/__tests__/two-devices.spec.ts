import { Framework } from '@toeverything/infra';
import { describe, expect, test } from 'vitest';
import { applyUpdate, Doc as YDoc, encodeStateAsUpdate } from 'yjs';

import { WorkspaceService } from '../../workspace';
import { WorkspaceImpl } from '../../workspace/impls/workspace';
import { TagStore } from '../stores/tag';

const byName = (a: string, b: string) => a.localeCompare(b);

function device(from?: YDoc) {
  const rootYDoc = new YDoc();
  if (from) applyUpdate(rootYDoc, encodeStateAsUpdate(from));
  const docCollection = new WorkspaceImpl({ id: 'ws', rootDoc: rootYDoc });
  docCollection.meta.initialize();
  const framework = new Framework();
  framework
    .service(WorkspaceService, {
      workspace: { rootYDoc, docCollection },
    } as unknown as WorkspaceService)
    .store(TagStore, [WorkspaceService]);
  const tags = framework.provider().get(TagStore);
  const names = () =>
    tags.tagOptions$.value.map((tag): string => tag.value).toSorted(byName);
  const tagsOf = (id: string) => docCollection.meta.getDocMeta(id)?.tags;
  return { rootYDoc, meta: docCollection.meta, tags, names, tagsOf };
}

type Device = ReturnType<typeof device>;

function sync(a: Device, b: Device) {
  applyUpdate(a.rootYDoc, encodeStateAsUpdate(b.rootYDoc));
  applyUpdate(b.rootYDoc, encodeStateAsUpdate(a.rootYDoc));
}

function twoDevices(prepare: (first: Device) => void = () => {}) {
  const first = device();
  first.meta.addDocMeta({ id: 'doc', title: '', createDate: 1, tags: [] });
  prepare(first);
  return [first, device(first.rootYDoc)] as const;
}

describe('tags changed on two devices while both are offline', () => {
  test('both make the very first tag', () => {
    const [a, b] = twoDevices();
    a.tags.createNewTag('from a', 'red');
    b.tags.createNewTag('from b', 'blue');
    sync(a, b);
    expect(a.names()).toEqual(['from a', 'from b']);
    expect(b.names()).toEqual(['from a', 'from b']);
  });

  test('both make one more tag', () => {
    const [a, b] = twoDevices(first => first.tags.createNewTag('old', 'red'));
    a.tags.createNewTag('from a', 'red');
    b.tags.createNewTag('from b', 'blue');
    sync(a, b);
    expect(a.names()).toEqual(['from a', 'from b', 'old']);
    expect(b.names()).toEqual(['from a', 'from b', 'old']);
  });

  test('one renames a tag, the other one changes its color', () => {
    let id = '';
    const [a, b] = twoDevices(first => {
      id = first.tags.createNewTag('old', 'red');
    });
    a.tags.updateTagInfo(id, { value: 'new' });
    b.tags.updateTagInfo(id, { color: 'blue' });
    sync(a, b);
    for (const { tags } of [a, b]) {
      expect(tags.tagOptions$.value).toEqual([
        expect.objectContaining({ id, value: 'new', color: 'blue' }),
      ]);
    }
  });

  test('one deletes a tag, the other one makes one', () => {
    let id = '';
    const [a, b] = twoDevices(first => {
      id = first.tags.createNewTag('old', 'red');
      first.tags.updatePageTags('doc', [id]);
    });
    a.tags.deleteTag(id);
    b.tags.createNewTag('from b', 'blue');
    sync(a, b);
    expect(a.names()).toEqual(['from b']);
    expect(b.names()).toEqual(['from b']);
    expect(b.tagsOf('doc')).toEqual([]);
  });

  test('both put another tag on the same doc', () => {
    const [a, b] = twoDevices(first =>
      first.tags.updatePageTags('doc', ['both', 'gone'])
    );
    a.tags.updatePageTags('doc', ['both', 'gone', 'x']);
    b.tags.updatePageTags('doc', ['both', 'y']);
    sync(a, b);
    expect(a.tagsOf('doc')?.toSorted(byName)).toEqual(['both', 'x', 'y']);
    expect(b.tagsOf('doc')).toEqual(a.tagsOf('doc'));
  });
});
