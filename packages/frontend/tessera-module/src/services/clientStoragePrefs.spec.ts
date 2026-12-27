// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest';

import { loadPreferences } from './clientStoragePrefs';
import { PREFS_STORAGE_KEY } from './clientStorageSnapshot';

const CARRY_KEY = 'tessera_auto_carry_todos_v1';

beforeEach(() => localStorage.clear());

it('an old copy of the carry-forward switch does not beat the saved settings', () => {
  // The browser storage was full when the switch was turned off, so its own copy is old.
  localStorage.setItem(CARRY_KEY, 'true');
  localStorage.setItem(
    PREFS_STORAGE_KEY,
    JSON.stringify({ autoCarryForwardTodos: false })
  );
  expect(loadPreferences().autoCarryForwardTodos).toBe(false);
});

it('the copy counts while the saved settings do not know the switch', () => {
  localStorage.setItem(CARRY_KEY, 'false');
  localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({}));
  expect(loadPreferences().autoCarryForwardTodos).toBe(false);
});
