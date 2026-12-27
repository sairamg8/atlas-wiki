import assert from 'node:assert/strict';

import {
  closeAll,
  createWorkspace,
  go,
  open,
  profile,
  step,
  texts,
  until,
} from './lib.mjs';
import { reloadDuringEdit } from './sweep-reload.mjs';

const ctx = await profile({ timezoneId: 'UTC' });
const p = await open(ctx);
globalThis.shot = p;
try {
  await p.getByTestId('start-page').waitFor();
  const ws = await createWorkspace(p);
  await p.getByTestId('sidebar-new-page-button').waitFor();
  const route = '/workspace/' + ws + '/journals';
  const today = date =>
    p.locator(
      '[data-testid="week-picker-day"][data-active="true"][data-today="true"][data-value="' +
        date +
        '"]:visible'
    );
  const create = p.getByTestId('confirm-create-journal-button');
  await step('DO24', 'Restart', async () => {
    // Cross both a week and a month boundary while the undated route is open.
    await ctx.clock.install({ time: new Date('2026-01-31T23:57:00Z') });
    await go(p, route);
    await today('2026-01-31').waitFor();
    await create.waitFor();
    await ctx.clock.fastForward(181000);
    await today('2026-02-01').waitFor();
    await create.click();
    await p.waitForURL(url => !url.pathname.endsWith('/journals'));
    const journal = p.url();
    const paragraph = p
      .locator('affine-paragraph .inline-editor:visible')
      .last();
    await paragraph.click();
    await p.keyboard.type('Sunday journal');
    const saved = async () => (await texts(p))?.includes('Sunday journal');
    await until(saved);
    await reloadDuringEdit(p);
    await until(saved);
    await go(p, route + '?date=2026-01-31');
    await create.waitFor();
    await go(p, route);
    await until(saved);
    assert.equal(new URL(p.url()).pathname, new URL(journal).pathname);
    return true;
  });
} finally {
  await closeAll();
}
