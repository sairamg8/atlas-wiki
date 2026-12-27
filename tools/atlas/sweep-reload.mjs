import assert from 'node:assert/strict';

import { until } from './lib.mjs';

// Keep a real local write in flight until the first navigation is cancelled.
export async function holdWrite(page) {
  await page.evaluate(() => {
    const storage = currentWorkspace.engine.doc.storage;
    const push = storage.pushDocUpdate.bind(storage);
    const gate = new Promise(resolve => {
      globalThis.releaseWrite = resolve;
    });
    storage.pushDocUpdate = async (...args) => {
      await gate;
      return push(...args);
    };
  });
}

export async function reloadDuringEdit(page, held = false) {
  // The archived harness accepts every dialog, including "Leave site?".
  const listeners = page.listeners('dialog');
  for (const listener of listeners) page.off('dialog', listener);
  let warnings = 0;
  const stay = async dialog => {
    if (dialog.type() === 'beforeunload') warnings++;
    await dialog.dismiss();
  };
  page.on('dialog', stay);
  try {
    await page.reload({ timeout: 5000 }).catch(error => {
      if (!warnings) throw error;
    });
    if (held) assert.equal(warnings, 1, 'Missing pending write warning');
    if (warnings) {
      await page.evaluate(() => globalThis.releaseWrite?.());
      await until(() =>
        page.evaluate(() => !currentWorkspace.engine.doc.hasPendingWrites)
      );
      await page.reload();
      assert.equal(warnings, 1, 'Unexpected warning after save');
    }
    console.log('Reload warnings', warnings);
  } finally {
    page.off('dialog', stay);
    for (const listener of listeners) page.on('dialog', listener);
  }
}
