// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, expect, it } from 'vitest';

import { DeskScopeControls } from '../components/DeskScopeControls';
import { useAndroidBackHandler } from './useAndroidBackHandler';

afterEach(cleanup);

/** The dropdowns above the desk. */
function Desk() {
  useAndroidBackHandler({
    pendingConflicts: [],
    activeView: 'tasks',
  } as unknown as Parameters<typeof useAndroidBackHandler>[0]);
  return createElement(DeskScopeControls, {
    controlsHidden: false,
    visibleTabs: [],
    activeTab: undefined,
    deskTimeFilter: 'today',
    vitalityFilter: 'all',
  } as unknown as Parameters<typeof DeskScopeControls>[0]);
}

it.each([/Filters/, 'All Clusters'])('back closes the dropdown %s', button => {
  const { getByText } = render(createElement(Desk));
  const back = () => {
    let handled = false;
    act(() => {
      handled = (
        window as unknown as { __atlasHandleTesseraBack: () => boolean }
      ).__atlasHandleTesseraBack();
    });
    return handled;
  };
  fireEvent.click(getByText(button));
  expect(document.querySelectorAll('.popover-menu')).toHaveLength(1);
  expect(back()).toBe(true);
  expect(document.querySelectorAll('.popover-menu')).toHaveLength(0);
  expect(back()).toBe(false);
});
