// @vitest-environment happy-dom
import { Framework } from '@toeverything/infra';
import { expect, test } from 'vitest';

import { WorkspaceService } from '../../workspace';
import { CreationQuickSearchSession } from '../impls/creation';
import { ExternalLinksQuickSearchSession } from '../impls/external-links';
import type { QuickSearchItem } from '../types/item';

test('a typed web address is offered as a link before a new doc', () => {
  const framework = new Framework();
  framework
    .service(WorkspaceService, {
      workspace: { id: 'ws' },
    } as unknown as WorkspaceService)
    .entity(ExternalLinksQuickSearchSession, [WorkspaceService])
    .entity(CreationQuickSearchSession);
  const provider = framework.provider();
  const [link, creation] = [
    provider.createEntity(ExternalLinksQuickSearchSession),
    provider.createEntity(CreationQuickSearchSession),
  ];
  for (const session of [link, creation]) session.query('https://a.dev/page');
  const score = (items: QuickSearchItem[]) => items[0].group?.score ?? 0;
  expect(link.items$.value).toHaveLength(1);
  expect(score(link.items$.value)).toBeGreaterThan(
    score(creation.items$.value)
  );
});
