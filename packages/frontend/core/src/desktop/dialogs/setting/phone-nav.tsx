import { ArrowLeftSmallIcon } from '@blocksuite/icons/rc';
import { useEffect, useState } from 'react';

import * as style from './phone-nav.css';

const PHONE_QUERY = '(max-width: 640px)';

/** True while the window is phone-sized (Android runs the desktop UI). */
export function useIsPhone() {
  const [phone, setPhone] = useState(
    () =>
      typeof window !== 'undefined' && window.matchMedia(PHONE_QUERY).matches
  );
  useEffect(() => {
    const mq = window.matchMedia(PHONE_QUERY);
    const onChange = () => setPhone(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  // Keep the same navigation stack when the Android device rotates.
  return BUILD_CONFIG.isAndroid || phone;
}

/** Atlas: top bar of a settings page on phones; goes back to the list. */
export const PhoneBackBar = ({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) => (
  <div className={style.bar}>
    <button
      type="button"
      className={style.back}
      onClick={onBack}
      aria-label="Back to settings"
      data-testid="setting-phone-back"
    >
      <ArrowLeftSmallIcon width={24} height={24} />
    </button>
    <span className={style.title}>{title}</span>
  </div>
);
