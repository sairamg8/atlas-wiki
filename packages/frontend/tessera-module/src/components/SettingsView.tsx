import { useCallback, useEffect, useState } from 'react';
import type { AppPreferences, ToneSettings } from '@tessera/core';
import {
  checkAndroidBatteryOptimizationExemption,
  checkAndroidExactAlarmPermission,
  checkAndroidNotificationPermission,
  checkAndroidOverlayPermission,
  isAndroidNative,
} from '../services/storage';
import { AndroidPermissionSettings } from './AndroidPermissionSettings';
import { DefaultReminderSettings } from './DefaultReminderSettings';
import { FocusToneSettings } from './FocusToneSettings';
import { MediaStorageSettings } from './MediaStorageSettings';
import { TodosBackupSettings } from './TodosBackupSettings';
import { WorkflowLayoutSettings } from './WorkflowLayoutSettings';

interface SettingsViewProps {
  prefs: AppPreferences;
  toneSettings: ToneSettings;
  ambientPlaying: boolean;
  onUpdatePrefs: (updater: (prev: AppPreferences) => AppPreferences) => void;
  onUpdateTones: (next: ToneSettings) => void;
  onPreviewTone: (next: ToneSettings) => void;
  onToggleAmbient: () => void;
  onShowToast?: (message: string) => void;
  /** Shown inside Global Settings, which has its own title: drop the page heading. */
  embedded?: boolean;
}

export function SettingsView({
  prefs,
  toneSettings,
  ambientPlaying,
  onUpdatePrefs,
  onUpdateTones,
  onPreviewTone,
  onToggleAmbient,
  onShowToast,
  embedded = false,
}: SettingsViewProps) {
  const android = isAndroidNative();
  const [overlayGranted, setOverlayGranted] = useState<boolean | null>(null);
  const [notifGranted, setNotifGranted] = useState<boolean | null>(null);
  const [exactAlarmGranted, setExactAlarmGranted] = useState<boolean | null>(
    null
  );
  const [batteryExemptGranted, setBatteryExemptGranted] = useState<
    boolean | null
  >(null);

  const refreshAndroidPermissions = useCallback(async () => {
    if (!android) return;
    const [ov, nf, exact, batt] = await Promise.all([
      checkAndroidOverlayPermission(),
      checkAndroidNotificationPermission(),
      checkAndroidExactAlarmPermission(),
      checkAndroidBatteryOptimizationExemption(),
    ]);
    setOverlayGranted(ov);
    setNotifGranted(nf);
    setExactAlarmGranted(exact);
    setBatteryExemptGranted(batt);
  }, [android]);

  useEffect(() => {
    void refreshAndroidPermissions();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshAndroidPermissions();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [refreshAndroidPermissions]);

  const [section, setSection] = useState<
    'focus' | 'media' | 'layout' | 'backup'
  >('focus');
  const sections: Array<{ id: typeof section; label: string }> = [
    { id: 'focus', label: 'Focus & Alerts' },
    ...(android ? [{ id: 'media' as const, label: 'Media' }] : []),
    { id: 'layout', label: 'Layout' },
    { id: 'backup', label: 'Backup' },
  ];

  return (
    <div className="scroll-view settings-scroll-host">
      <section className="settings-view">
        <div>
          {!embedded && (
            <>
              <h2
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontSize: 'var(--text-headline)',
                  lineHeight: 1.25,
                }}
              >
                Action Settings
              </h2>
              <p
                style={{
                  margin: '4px 0 0',
                  fontSize: 'var(--fs-secondary)',
                  color: 'var(--text-secondary)',
                }}
              >
                Configure focus tones, Android permissions and workflow layout.
              </p>
            </>
          )}
          <div
            className="tasks-sub-tabs"
            role="tablist"
            aria-label="Settings sections"
            style={{ marginTop: embedded ? 0 : 12 }}
          >
            {sections.map(sec => (
              <button
                key={sec.id}
                type="button"
                role="tab"
                aria-selected={section === sec.id}
                className={`tasks-sub-tab ${section === sec.id ? 'active' : ''}`}
                onClick={() => setSection(sec.id)}
              >
                <span>{sec.label}</span>
              </button>
            ))}
          </div>
        </div>

        {section === 'focus' && (
          <>
            {android && (
              <AndroidPermissionSettings
                android={android}
                overlayGranted={overlayGranted}
                notifGranted={notifGranted}
                exactAlarmGranted={exactAlarmGranted}
                batteryExemptGranted={batteryExemptGranted}
                refreshAndroidPermissions={refreshAndroidPermissions}
              />
            )}

            <DefaultReminderSettings
              prefs={prefs}
              onUpdatePrefs={onUpdatePrefs}
            />

            <FocusToneSettings
              toneSettings={toneSettings}
              ambientPlaying={ambientPlaying}
              onUpdateTones={onUpdateTones}
              onPreviewTone={onPreviewTone}
              onToggleAmbient={onToggleAmbient}
              onShowToast={onShowToast}
            />
          </>
        )}

        {section === 'media' && (
          <MediaStorageSettings
            android={android}
            prefs={prefs}
            onUpdatePrefs={onUpdatePrefs}
            onShowToast={onShowToast}
          />
        )}

        {section === 'layout' && (
          <WorkflowLayoutSettings prefs={prefs} onUpdatePrefs={onUpdatePrefs} />
        )}

        {section === 'backup' && (
          <TodosBackupSettings onShowToast={onShowToast} />
        )}
      </section>
    </div>
  );
}
