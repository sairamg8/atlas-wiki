import { useEffect, useState } from 'react';

/** The folder drawer of a narrow window; Back closes it. */
export function useWhiteboardDrawer() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 768px)').matches
      : false
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 768px)');
    const onChange = () => {
      setIsMobile(mq.matches);
      if (!mq.matches) setMobileDrawerOpen(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onViewBack = (e: Event) => {
      if (isMobile && mobileDrawerOpen) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('tessera:view-back', onViewBack);
    return () => window.removeEventListener('tessera:view-back', onViewBack);
  }, [isMobile, mobileDrawerOpen]);

  return { isMobile, mobileDrawerOpen, setMobileDrawerOpen };
}
