import { Framework } from '@toeverything/infra';
import { expect, test, vi } from 'vitest';

import { JournalService } from '../services/journal';

test('a new journal says when its template is filled in', async () => {
  let fill = () => {};
  const duplicateFromTemplate = vi.fn(
    () => new Promise<void>(resolve => (fill = resolve))
  );
  const framework = new Framework();
  framework.service(
    JournalService,
    () =>
      new JournalService(
        {
          allJournalDates$: null,
          docsByJournalDate$: () => ({ value: [] }),
          setDocJournalDate: vi.fn(),
        } as never,
        {
          createDoc: () => ({ id: 'today', setMeta: vi.fn() }),
          duplicateFromTemplate,
        } as never,
        {
          setting: {
            enablePageTemplate$: { value: false },
            pageTemplateDocId$: { value: 'page' },
            journalTemplateDocId$: { value: 'plan' },
          },
        } as never
      )
  );
  const journals = framework.provider().get(JournalService);

  journals.ensureJournalByDate('2026-12-30');
  expect(duplicateFromTemplate).toHaveBeenCalledWith('plan', 'today');

  const filled = vi.fn();
  const waiting = journals.whenFilled('today').then(filled);
  await Promise.resolve();
  expect(filled).not.toHaveBeenCalled();
  fill();
  await waiting;
  await journals.whenFilled('today');
  await journals.whenFilled('another');
});
