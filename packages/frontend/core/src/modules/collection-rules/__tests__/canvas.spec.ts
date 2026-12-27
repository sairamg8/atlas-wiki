import { createIdentifier, Framework } from '@toeverything/infra';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, test } from 'vitest';

import { CanvasFilterProvider } from '../impls/filters/canvas';
import { FilterProvider } from '../provider';
import { CollectionRulesService } from '../services/collection-rules';

const RULE = [{ type: 'everything', key: '', method: 'is' }];

function setup({ withCanvasFilter = true } = {}) {
  const framework = new Framework();
  framework.service(CollectionRulesService).impl(FilterProvider('everything'), {
    filter$: () => of(new Set(['doc', 'canvas', 'was-canvas'])),
  });
  if (withCanvasFilter) {
    const FakeDocs = createIdentifier<object>('FakeDocs');
    framework
      .impl(FakeDocs, {
        propertyValues$: () =>
          of(
            new Map([
              ['canvas', true],
              ['other-canvas', true],
              ['was-canvas', false],
            ])
          ),
      })
      .impl(FilterProvider('system:canvas'), CanvasFilterProvider, [
        FakeDocs as never,
      ]);
  }
  const rules = framework.provider().get(CollectionRulesService);
  return async (options: Parameters<typeof rules.watch>[0]) => {
    const { groups } = await firstValueFrom(rules.watch(options));
    return groups.flatMap(group => group.items);
  };
}

describe('canvases in rule-based lists', () => {
  test('are left out by default', async () => {
    const list = setup();
    expect(await list({ filters: RULE })).toEqual(['doc', 'was-canvas']);
  });

  test('are kept where the list asks for them', async () => {
    const list = setup();
    expect(await list({ filters: RULE, includeCanvas: true })).toEqual([
      'doc',
      'canvas',
      'was-canvas',
    ]);
  });

  test('are kept when picked by hand', async () => {
    const list = setup();
    expect(
      await list({ filters: RULE, extraAllowList: ['other-canvas'] })
    ).toEqual(['doc', 'was-canvas', 'other-canvas']);
  });

  test('a list without filters still matches nothing', async () => {
    const list = setup();
    expect(await list({ filters: [] })).toEqual([]);
  });

  test('works where canvases are not set up', async () => {
    const list = setup({ withCanvasFilter: false });
    expect(await list({ filters: RULE })).toEqual([
      'doc',
      'canvas',
      'was-canvas',
    ]);
  });
});
