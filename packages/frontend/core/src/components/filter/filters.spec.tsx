// @vitest-environment happy-dom
import type { FilterParams } from '@affine/core/modules/collection-rules';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('@affine/i18n', () => ({
  useI18n: () => new Proxy({}, { get: (_, key) => () => String(key) }),
}));
vi.mock('./add-filter', () => ({ AddFilter: () => null }));

import { FavoriteFilterValue } from '../system-property-types/favorite';
import { Filters } from './filters';
import { FilterOptionsGroup } from './options';

vi.mock('./filter', () => ({
  Filter: ({
    filter,
    isDraft,
    onChange,
    onDraftCompleted,
  }: {
    filter: FilterParams;
    isDraft?: boolean;
    onChange: (filter: FilterParams) => void;
    onDraftCompleted?: () => void;
  }) => (
    <FilterOptionsGroup
      isDraft={isDraft}
      onDraftCompleted={onDraftCompleted}
      items={[
        ({ isDraft, onDraftCompleted }) => (
          <FavoriteFilterValue
            key="value"
            filter={filter}
            isDraft={isDraft}
            onChange={onChange}
            onDraftCompleted={onDraftCompleted}
          />
        ),
      ]}
    />
  ),
}));

const favorite: FilterParams = {
  type: 'system',
  key: 'favorite',
  method: 'is',
  value: 'true',
};
const saved = vi.fn();

const Page = () => {
  const [filters, setFilters] = useState<FilterParams[]>([]);
  return (
    <>
      <Filters
        filters={filters}
        onChange={setFilters}
        defaultDraftFilter={favorite}
      />
      <button onClick={() => saved(filters)}>Save</button>
    </>
  );
};

afterEach(() => {
  cleanup();
  saved.mockClear();
});

async function open() {
  vi.stubGlobal('BUILD_CONFIG', { isMobileEdition: false });
  render(<Page />);
  await act(() => new Promise(resolve => setTimeout(resolve, 20)));
}

test('Save right after a look at the open list of values saves the filter', async () => {
  await open();
  const save = screen.getByText('Save');
  fireEvent.pointerDown(save);
  fireEvent.click(save);
  expect(saved).toHaveBeenCalledWith([favorite]);
});

test('the value that was picked is the one that is saved', async () => {
  await open();
  fireEvent.click(screen.getByRole('menuitem', { name: 'False' }));
  fireEvent.click(screen.getByText('Save'));
  expect(saved).toHaveBeenCalledWith([{ ...favorite, value: 'false' }]);
});
