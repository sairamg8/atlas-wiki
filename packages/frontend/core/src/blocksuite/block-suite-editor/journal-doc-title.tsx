import { JournalService } from '@affine/core/modules/journal';
import { i18nTime, useI18n } from '@affine/i18n';
import type { Store } from '@blocksuite/affine/store';
import { useLocalDayKey } from '@tessera/module/hooks/useLocalDayKey';
import { useLiveData, useService } from '@toeverything/infra';
import dayjs from 'dayjs';
import type { ReactNode } from 'react';

import { OtherJournals } from './other-journals';
import * as styles from './styles.css';

export const BlocksuiteEditorJournalDocTitle = ({ page }: { page: Store }) => {
  const journalService = useService(JournalService);
  const journalDateStr = useLiveData(journalService.journalDate$(page.id));

  return (
    <BlocksuiteEditorJournalDocTitleUI date={journalDateStr}>
      {journalDateStr ? (
        <OtherJournals docId={page.id} date={journalDateStr} />
      ) : null}
    </BlocksuiteEditorJournalDocTitleUI>
  );
};

export const BlocksuiteEditorJournalDocTitleUI = ({
  date: dateStr,
  overrideClassName,
  children,
}: {
  date?: string;
  children?: ReactNode;
  /**
   * The `doc-title-container` class style is defined in editor,
   * which means if we use this component outside editor, the style will not work,
   * so we provide a className to override
   */
  overrideClassName?: string;
}) => {
  const localizedJournalDate = i18nTime(dateStr, {
    absolute: { accuracy: 'day' },
  });
  const t = useI18n();

  // TODO(catsjuice): i18n
  const today = useLocalDayKey();
  const date = dayjs(dateStr);
  const day = dayjs(date).format('dddd') ?? null;
  const isToday = date.isSame(today, 'day');

  return (
    <div
      className={overrideClassName ?? 'doc-title-container'}
      data-testid="journal-title"
    >
      <span data-testid="date">{localizedJournalDate}</span>
      {isToday ? (
        <span className={styles.titleTodayTag} data-testid="date-today-label">
          {t['com.affine.today']()}
        </span>
      ) : (
        <span className={styles.titleDayTag}>{day}</span>
      )}
      {children}
    </div>
  );
};
