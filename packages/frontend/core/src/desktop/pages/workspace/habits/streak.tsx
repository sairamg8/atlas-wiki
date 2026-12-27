import { FlameIcon } from '@affine/core/modules/habits/icons';

import * as styles from './index.css';

export const Streak = ({ days }: { days: number }) => (
  <span
    className={styles.streak}
    role="img"
    aria-label={`${days} in a row`}
    data-none={!days || undefined}
  >
    <FlameIcon />
    {days}
  </span>
);
