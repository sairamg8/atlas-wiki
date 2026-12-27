import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppPreferences, ToneSettings } from '@tessera/core';
import { DEFAULT_TONES } from '../hooks/useAppState';
import { AudioEngine } from '../services/audio';
import { PREFS_UPDATED_EVENT } from '../services/clientStoragePrefs.ts';
import { PREFS_KEY } from '../services/clientStorageSnapshot.ts';
import {
  loadPreferences,
  loadPreferencesFromIdb,
  loadPreferencesUpdatedAt,
  savePreferences,
} from '../services/storage';
import { SettingsView } from './SettingsView';

interface TodosGlobalSettingsProps {
  onShowToast?: (message: string) => void;
}

/** Tell Todos (if mounted in this window) about the latest in-memory prefs (survives QuotaExceededError). */
function announcePrefsWrite(next: AppPreferences): void {
  window.dispatchEvent(
    new CustomEvent<AppPreferences>(PREFS_UPDATED_EVENT, { detail: next })
  );
}

/**
 * Atlas: the Todos settings, shown in Global Settings › Todos instead of a view inside Todos.
 * Works whether or not Todos is open: it reads and writes the stored preferences, and Todos picks
 * changes up through its existing `storage` listener (this window is told with a synthetic event).
 * Waits for the IndexedDB copy first, which can be newer and is the only one holding large custom
 * tones, so a save here never drops them.
 */
export function TodosGlobalSettings({ onShowToast }: TodosGlobalSettingsProps) {
  const [prefs, setPrefsState] = useState<AppPreferences | null>(null);
  const prefsRef = useRef<AppPreferences | null>(null);
  const [ambientPlaying, setAmbientPlaying] = useState(
    AudioEngine.ambientEnabled
  );

  useEffect(() => {
    let active = true;
    const apply = (next: AppPreferences) => {
      prefsRef.current = next;
      setPrefsState(next);
    };
    void loadPreferencesFromIdb()
      .catch(() => null)
      .then(idb => {
        if (!active) return;
        apply(
          idb && idb.updatedAt > loadPreferencesUpdatedAt()
            ? idb.prefs
            : loadPreferences()
        );
      });
    const onStorage = (e: StorageEvent) => {
      if (e.key === PREFS_KEY && e.newValue && prefsRef.current)
        apply(loadPreferences());
    };
    const onPrefsEvent = (e: Event) => {
      const detail = (e as CustomEvent<AppPreferences>).detail;
      if (detail && detail !== prefsRef.current) apply(detail);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(PREFS_UPDATED_EVENT, onPrefsEvent);
    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(PREFS_UPDATED_EVENT, onPrefsEvent);
    };
  }, []);

  const updatePrefs = useCallback(
    (updater: (prev: AppPreferences) => AppPreferences) => {
      const prev = prefsRef.current;
      if (!prev) return;
      const next = updater(prev);
      prefsRef.current = next;
      setPrefsState(next);
      savePreferences(next);
      announcePrefsWrite(next);
    },
    []
  );

  const onUpdateTones = useCallback(
    (next: ToneSettings) => updatePrefs(p => ({ ...p, toneSettings: next })),
    [updatePrefs]
  );
  const onToggleAmbient = useCallback(() => {
    const next = AudioEngine.toggleAmbient();
    setAmbientPlaying(next);
    onShowToast?.(next ? 'Focus Hum Playing' : 'Focus Hum Paused');
  }, [onShowToast]);

  if (!prefs) return null;
  return (
    <SettingsView
      embedded
      prefs={prefs}
      toneSettings={prefs.toneSettings ?? DEFAULT_TONES}
      ambientPlaying={ambientPlaying}
      onUpdatePrefs={updatePrefs}
      onUpdateTones={onUpdateTones}
      onPreviewTone={next => AudioEngine.playCompletionTone(next)}
      onToggleAmbient={onToggleAmbient}
      onShowToast={onShowToast}
    />
  );
}
