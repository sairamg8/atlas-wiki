import { JournalService } from '@affine/core/modules/journal';
import { WorkbenchLink } from '@affine/core/modules/workbench';
import { i18nTime, useI18n } from '@affine/i18n';
import { useLiveData, useService } from '@toeverything/infra';
import { useMemo } from 'react';

import * as styles from './styles.css';

/**
 * Two devices that start the same day before they have synced make two journals. "Journals" opens
 * one of them: this leads to the text in the other.
 */
export const OtherJournals = ({
  docId,
  date,
}: {
  docId: string;
  date: string;
}) => {
  const t = useI18n();
  const journalService = useService(JournalService);
  const journals = useLiveData(
    useMemo(() => journalService.journalsByDate$(date), [date, journalService])
  );

  return journals
    .filter(journal => journal.id !== docId)
    .map(journal => (
      <WorkbenchLink
        key={journal.id}
        to={`/${journal.id}`}
        className={styles.otherJournal}
        data-testid="other-journal"
      >
        {t['com.affine.journal.other']({
          time: i18nTime(journal.meta$.value.createDate, {
            absolute: { accuracy: 'minute', noDate: true },
          }),
        })}
      </WorkbenchLink>
    ));
};
