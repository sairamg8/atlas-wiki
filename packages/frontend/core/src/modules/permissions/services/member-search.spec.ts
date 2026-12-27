// @vitest-environment happy-dom
import { Framework } from '@toeverything/infra';
import { expect, test } from 'vitest';

import { WorkspaceServerService } from '../../cloud';
import { WorkspaceService } from '../../workspace';
import { MemberSearchStore } from '../stores/member-search';
import { MemberSearchService } from './member-search';

test('without a server nobody is searched, so "Mention members" does not flash', () => {
  const framework = new Framework();
  framework
    .service(WorkspaceServerService)
    .service(WorkspaceService, {
      workspace: { id: 'w' },
    } as unknown as WorkspaceService)
    .store(MemberSearchStore, [WorkspaceServerService])
    .service(MemberSearchService, [MemberSearchStore, WorkspaceService]);
  const members = framework.provider().get(MemberSearchService);
  members.search('a');
  expect(members.isLoading$.value).toBe(false);
});
