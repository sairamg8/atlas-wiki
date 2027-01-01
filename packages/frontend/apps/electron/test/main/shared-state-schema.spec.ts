import { expect, it } from 'vitest';

import {
  SpellCheckStateSchema,
  tabViewsMetaSchema,
} from '../../src/main/shared-state-schema';

it('enables spellcheck by default and respects an explicit opt-out', () => {
  expect(SpellCheckStateSchema.parse({}).enabled).toBe(true);
  expect(SpellCheckStateSchema.parse({ enabled: false }).enabled).toBe(false);
});

const tabs = (view: object) => ({
  activeWorkbenchId: 'a',
  workbenches: [
    { id: 'a', basename: '/workspace/w', activeViewIndex: 0, views: [view] },
  ],
});

it('opens the tabs of a newer version that has an icon unknown here', () => {
  const view = { id: 'v', title: 'Plan', iconName: 'calendar' };
  expect(tabViewsMetaSchema.parse(tabs(view))).toEqual(
    tabs({ ...view, iconName: undefined })
  );
});

it('starts without tabs when they cannot be read', () => {
  expect(tabViewsMetaSchema.parse(tabs({ id: 1 }))).toEqual({
    workbenches: [],
  });
  expect(tabViewsMetaSchema.parse('damaged')).toEqual({ workbenches: [] });
});
