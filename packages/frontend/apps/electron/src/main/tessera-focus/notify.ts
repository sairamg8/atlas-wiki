import { Notification } from 'electron';

import { logger } from '../logger';
import { showMainWindow } from '../windows-manager/main-window';

// Shown notifications must stay referenced, or GC can drop the click handler
// before the user clicks.
const live = new Set<Notification>();

/** System notification that brings the main window forward when clicked. */
export function showTesseraNotification(
  title: string,
  body: string
): Notification | null {
  if (!Notification.isSupported()) {
    logger.warn('tessera-focus: system notifications not supported');
    return null;
  }
  try {
    const n = new Notification({
      title,
      body,
      silent: false,
      urgency: 'critical',
    });
    const release = () => live.delete(n);
    n.on('click', () => {
      release();
      showMainWindow().catch(err =>
        logger.error('tessera-focus: cannot show main window', err)
      );
    });
    n.on('close', release);
    n.show();
    live.add(n);
    return n;
  } catch (err) {
    logger.error('tessera-focus: notification failed', err);
    return null;
  }
}
