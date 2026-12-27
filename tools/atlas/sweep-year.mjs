import assert from 'node:assert/strict';

import { addH, all, mark } from './harows.mjs';
import {
  closeAll,
  createWorkspace,
  open,
  profile,
  sleep,
  step,
  until,
} from './lib.mjs';
import { contrast, SIZES } from './ui.mjs';

// The last day of a leap year needs horizontal scrolling on small screens.
const p = await open(
  await profile({ clock: '2024-12-31T12:00:00Z', timezoneId: 'UTC' })
);
globalThis.shot = p;
const page = p.getByTestId('habits-page').first();
const grid = page.getByRole('img', { name: '1 full days in 2024' });
const today = grid.locator('[title="Dec 31: 1 of 1"]');

async function checkMap() {
  await today.waitFor();
  assert.equal(await grid.locator('span[title]').count(), 366);
  assert.equal(await grid.locator('[title="Feb 29"]').count(), 1);
  const bounds = await today.evaluate(cell => {
    const box = cell.parentElement.parentElement.getBoundingClientRect();
    const rect = cell.getBoundingClientRect();
    return [rect.left, rect.right, box.left, box.right, innerWidth];
  });
  const [left, right, start, end, width] = bounds;
  assert(
    left >= Math.max(0, start) - 1 && right <= Math.min(width, end) + 1,
    JSON.stringify(bounds)
  );
  return true;
}

try {
  await p.getByTestId('start-page').waitFor();
  await createWorkspace(p);
  await p.getByTestId('sidebar-new-page-button').waitFor();
  await all(p);
  await addH(p, { name: 'Walk' });
  await (await mark(p, 'Walk', 0)).click();
  await step('HA5', 'Width', async () => {
    for (const [width, height] of [...SIZES, [390, 400]]) {
      await p.setViewportSize({ width, height });
      await sleep(600);
      await checkMap();
    }
    return true;
  });
  await step('HA5', 'Dark', async () => {
    await p.emulateMedia({ colorScheme: 'dark' });
    await sleep(500);
    const colors = await grid.evaluate(el =>
      Array.from(
        el.querySelectorAll('span[title]'),
        cell => getComputedStyle(cell).backgroundColor
      )
    );
    assert.equal(new Set(colors).size, 2);
    assert.notEqual(colors.at(-1), colors[0]);
    const issues = await contrast(p, 'section[aria-label="All habits, 2024"]');
    return { ok: !issues.length, note: JSON.stringify(issues) };
  });
  await step('HA5', 'Restart', async () => {
    await p.reload();
    await checkMap();
    await p.context().clock.fastForward('12:00:02');
    await page.getByRole('img', { name: '0 full days in 2025' }).waitFor();
    await p.reload();
    await page.getByRole('img', { name: '0 full days in 2025' }).waitFor();
    await page.getByLabel('Previous week').click();
    await until(() => grid.isVisible());
    return true;
  });
} finally {
  await closeAll();
}
