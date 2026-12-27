import {
  askAndroidNotificationPermission,
  checkAndroidExactAlarmPermission,
  checkAndroidNotificationPermission,
  checkAndroidOverlayPermission,
  isAndroidFloatingBubbleEnabled,
  isAndroidNative,
  requestAndroidNotificationPermission,
  requestAndroidOverlayPermission,
} from '../services/storage';

const NOTIF_PROMPTED_KEY = 'tessera_android_notif_perm_prompted_v1';
let askedThisStart = false;

function markNotificationsPrompted() {
  askedThisStart = true;
  try {
    localStorage.setItem(NOTIF_PROMPTED_KEY, '1');
  } catch {
    // Ignore storage write errors
  }
}

/**
 * Android 13+ drops every notification until the user allows them. Todos that
 * arrive by sync carry reminders this phone never asked about, so ask as soon
 * as there is a reminder to show, not only when one is saved here.
 *
 * Once per app start: a dialog that was swiped away comes back next time, and
 * Android itself stops showing it after two refusals.
 */
export async function askForReminderNotifications(): Promise<void> {
  if (!isAndroidNative() || askedThisStart) return;
  if (await checkAndroidNotificationPermission()) return;
  if (document.visibilityState === 'hidden') {
    // Android shows the dialog only over an app that is on screen.
    document.addEventListener(
      'visibilitychange',
      () => void askForReminderNotifications(),
      { once: true }
    );
    return;
  }
  // Saving a reminder on this phone may have asked during the check above.
  if (askedThisStart) return;
  markNotificationsPrompted();
  askAndroidNotificationPermission();
}

/** Schedule the timer before opening any Android permission prompt. */
export function promptAndroidFocusPermissions(
  showToast: (message: string) => void,
  reminderOnly = false
): void {
  if (isAndroidNative()) {
    let notifPrompted = false;
    let overlayPrompted = false;
    try {
      notifPrompted = localStorage.getItem(NOTIF_PROMPTED_KEY) === '1';
      overlayPrompted =
        localStorage.getItem('tessera_android_overlay_perm_prompted_v1') ===
        '1';
    } catch {
      notifPrompted = true;
      overlayPrompted = true;
    }
    void checkAndroidNotificationPermission().then(notificationsGranted => {
      if (!notificationsGranted) {
        if (!notifPrompted) {
          markNotificationsPrompted();
          showToast('Allow notifications to receive timer and todo alerts');
          void requestAndroidNotificationPermission();
        } else {
          showToast(
            'Notifications are off. Enable them in Settings → Todos → Focus & Alerts.'
          );
        }
        return;
      }
      if (reminderOnly) {
        void checkAndroidExactAlarmPermission().then(granted => {
          if (!granted)
            showToast(
              'For on-time reminders, allow Alarms & reminders in Settings → Todos → Focus & Alerts.'
            );
        });
        return;
      }
      if (!isAndroidFloatingBubbleEnabled()) return;
      if (overlayPrompted) return;
      void checkAndroidOverlayPermission().then(overlayGranted => {
        if (!overlayGranted) {
          try {
            localStorage.setItem(
              'tessera_android_overlay_perm_prompted_v1',
              '1'
            );
          } catch {
            // Ignore storage write errors
          }
          showToast(
            "Enable 'Display over other apps' for the floating timer bubble"
          );
          void requestAndroidOverlayPermission();
        }
      });
    });
  }
}
