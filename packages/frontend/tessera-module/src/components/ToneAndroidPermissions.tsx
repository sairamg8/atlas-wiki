import {
  checkAndroidBatteryOptimizationExemption,
  checkAndroidExactAlarmPermission,
  checkAndroidNotificationPermission,
  checkAndroidOverlayPermission,
  requestAndroidBatteryOptimizationExemption,
  requestAndroidExactAlarmPermission,
  requestAndroidNotificationPermission,
  requestAndroidOverlayPermission,
} from '../services/storage';

/**
 * Android permissions the focus alarm needs, each with a button that asks
 * only when it is not granted yet. Rendered by ToneSettingsModal on Android.
 */
export function ToneAndroidPermissions() {
  return (
    <>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          fontSize: 'var(--text-meta)',
        }}
      >
        <span>Floating Bubble (Display over other apps):</span>
        <button
          type="button"
          className="pill-btn"
          onClick={async () => {
            const granted = await checkAndroidOverlayPermission();
            if (!granted) {
              await requestAndroidOverlayPermission();
            }
          }}
        >
          Grant Permission
        </button>
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          fontSize: 'var(--text-meta)',
        }}
      >
        <span>Focus Notifications (Android 13+):</span>
        <button
          type="button"
          className="pill-btn"
          onClick={async () => {
            const granted = await checkAndroidNotificationPermission();
            if (!granted) {
              await requestAndroidNotificationPermission();
            }
          }}
        >
          Allow Alerts
        </button>
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          fontSize: 'var(--text-meta)',
        }}
      >
        <span>Exact Focus Alarms (Android 12+):</span>
        <button
          type="button"
          className="pill-btn"
          onClick={async () => {
            const granted = await checkAndroidExactAlarmPermission();
            if (!granted) {
              await requestAndroidExactAlarmPermission();
            }
          }}
        >
          Allow Exact Alarm
        </button>
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          fontSize: 'var(--text-meta)',
        }}
      >
        <span>Unrestricted Background (Battery):</span>
        <button
          type="button"
          className="pill-btn"
          onClick={async () => {
            const granted = await checkAndroidBatteryOptimizationExemption();
            if (!granted) {
              await requestAndroidBatteryOptimizationExemption();
            }
          }}
        >
          Allow Background
        </button>
      </div>
    </>
  );
}
