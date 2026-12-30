// @vitest-environment happy-dom
import { JournalService } from '@affine/core/modules/journal';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Framework, FrameworkRoot, LiveData } from '@toeverything/infra';
import type { ReactNode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';

import { BlocksuiteEditorJournalDocTitle } from './journal-doc-title';

vi.mock('@affine/i18n', () => ({
  useI18n: () => new Proxy({}, { get: (_, key) => () => String(key) }),
  i18nTime: String,
}));
vi.mock('@affine/core/modules/workbench', () => ({
  WorkbenchLink: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

afterEach(cleanup);

test('a journal leads to the one that another device made for the same day', () => {
  const journal = (id: string) => ({ id, meta$: { value: { createDate: 0 } } });
  const journals$ = new LiveData([journal('here')]);
  const framework = new Framework();
  framework.service(JournalService, {
    journalDate$: () => new LiveData('2026-12-30'),
    journalsByDate$: () => journals$,
  } as unknown as JournalService);
  render(
    <FrameworkRoot framework={framework.provider()}>
      <BlocksuiteEditorJournalDocTitle page={{ id: 'here' } as never} />
    </FrameworkRoot>
  );
  expect(screen.queryByRole('link')).toBeNull();

  act(() => journals$.next([journal('here'), journal('there')]));
  expect(screen.getByRole('link').getAttribute('href')).toBe('/there');
});
