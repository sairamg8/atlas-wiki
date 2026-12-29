import { Framework, LiveData } from '@toeverything/infra';
import { expect, test, vi } from 'vitest';

import { DocsService } from '../../doc';
import { Tag } from '../entities/tag';
import { TagStore } from '../stores/tag';

test('a tag keeps its name when the new one is empty or only spaces', () => {
  const updateTagInfo = vi.fn();
  const framework = new Framework();
  framework
    .service(DocsService, {} as DocsService)
    .store(TagStore, {
      updateTagInfo,
      watchTagPageIds: () => new LiveData([]),
      watchTagInfo: () => new LiveData(undefined),
    } as unknown as TagStore)
    .entity(Tag, [TagStore, DocsService]);
  const tag = framework.provider().createEntity(Tag, { id: 'one' });
  tag.rename('');
  tag.rename('   ');
  expect(updateTagInfo).not.toHaveBeenCalled();
  tag.rename(' work ');
  expect(updateTagInfo).toHaveBeenCalledWith('one', { value: 'work' });
});
