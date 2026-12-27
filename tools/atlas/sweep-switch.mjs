import assert from 'node:assert/strict';

import {
  closeAll,
  createWorkspace,
  device,
  doc,
  net,
  newDoc,
  open,
  simulated,
  step,
  texts,
  until,
  wsPath,
} from './lib.mjs';

const drive = await simulated();
const writer = await device('Primary');
const reader = await device('Secondary');
const p = await open(writer);
globalThis.shot = p;

const current = page =>
  page.getByTestId('app-sidebar').getByTestId('current-workspace-card');
const card = (page, name) =>
  page.getByTestId('workspace-card').filter({ hasText: name });
const ready = (page, name) =>
  current(page).getByText(name, { exact: true }).waitFor({ timeout: 30000 });
async function menu(page, keys = false) {
  if (keys) await page.keyboard.press('Control+Shift+o');
  else await current(page).click();
  await page.getByTestId('new-workspace').waitFor();
}

async function choose(page, name, keys = false) {
  await menu(page, keys);
  const target = card(page, name);
  // A signed-in peer lists new workspaces once a minute.
  await target.waitFor({ timeout: page.context() === reader ? 85000 : 10000 });
  if (keys) await target.press('Enter');
  else await target.click();
  await ready(page, name);
  return wsPath(page);
}

try {
  await p.getByTestId('start-page').waitFor();
  const first = await createWorkspace(p, 'Primary notes');
  await ready(p, 'Primary notes');
  const id = await newDoc(p, 'Keep me', 'Existing workspace');
  await p.evaluate(() => currentWorkspace.engine.doc.waitForUpdated());
  const tab = await open(writer);
  const peer = await open(reader);
  await Promise.all([
    ready(tab, 'Primary notes'),
    ready(peer, 'Primary notes'),
  ]);

  let second;
  await step('SH6', 'Two', async () => {
    await menu(p);
    await p.getByTestId('new-workspace').click();
    const input = p.getByTestId('create-workspace-input');
    await input.fill('Shared plans');
    await input.press('Enter');
    await ready(p, 'Shared plans');
    second = wsPath(p);
    assert(second && second !== first);
    const next = await newDoc(p, 'New note', 'Second workspace');
    for (const page of [tab, peer]) {
      console.log('SH6 switching on', page === tab ? 'tab' : 'peer');
      assert.equal(await choose(page, 'Shared plans'), second);
      await doc(page, second, next);
      await until(
        async () => (await texts(page))?.includes('Second workspace'),
        30000
      );
    }
    return true;
  });

  await step('SH5', 'Two', async () => {
    for (const page of [tab, peer]) {
      if (await page.getByTestId('new-workspace').isVisible()) {
        await page.keyboard.press('Escape');
      }
      assert.equal(wsPath(page), second);
      assert.equal(await choose(page, 'Primary notes'), first);
      await doc(page, first, id);
      await until(async () =>
        (await texts(page))?.includes('Existing workspace')
      );
      assert.equal(wsPath(p), second);
    }
    return true;
  });

  await step('SH5', 'Offline', async () => {
    await net(drive, writer, false);
    try {
      assert.equal(await choose(p, 'Primary notes', true), first);
      await doc(p, first, id);
      await until(async () => (await texts(p))?.includes('Existing workspace'));
      assert.equal(await choose(p, 'Shared plans'), second);
    } finally {
      await net(drive, writer, true);
    }
    return true;
  });

  await step('SH5', 'Restart', async () => {
    await menu(p);
    await p.reload();
    await ready(p, 'Shared plans');
    assert.equal(wsPath(p), second);
    assert.equal(await choose(p, 'Primary notes', true), first);
    await p.reload();
    await ready(p, 'Primary notes');
    assert.equal(wsPath(p), first);
    return true;
  });
} finally {
  await closeAll();
  drive.close();
}
