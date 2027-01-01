import assert from 'node:assert/strict';

import {
  closeAll,
  createWorkspace,
  device,
  doc,
  go,
  net,
  newDoc,
  open,
  shift,
  simulated,
  step,
  texts,
  until,
  wsPath,
} from './lib.mjs';

const drive = await simulated();
const saved = p =>
  p.evaluate(() => currentWorkspace.engine.doc.waitForUpdated());

async function missingPages(p, ws, restart) {
  const deleted = await newDoc(p, 'Delete me', 'Temporary');
  await saved(p);
  await doc(p, ws, 'home');
  await p.getByTestId('atlas-home').waitFor();
  await p.evaluate(async id => {
    const record = __svc('DocsService').list.doc$(id).value;
    await record.moveToTrash();
    await record.deletePermanently();
  }, deleted);
  await saved(p);

  const missing = p.getByTestId('not-found');
  const hint = missing.getByText(
    /page does not exist|document is unavailable offline/i
  );
  for (const path of [
    '/404',
    '/workspace/unknown-workspace/all',
    `/workspace/${ws}/unknown-document`,
    `/workspace/${ws}/${deleted}`,
  ]) {
    console.log('Checking missing page', path);
    await go(p, path);
    await hint.waitFor();
    if (restart) {
      await shift(p.context(), 86400000);
      await hint.waitFor();
      await p.reload({ waitUntil: 'domcontentloaded' });
      await hint.waitFor();
    }
    await missing.getByRole('button', { name: /go to all docs/i }).click();
    await missing.waitFor({ state: 'hidden' });
    await p.getByTestId('sidebar-new-page-button').waitFor();
    assert.equal(wsPath(p), ws);
  }

  const size = p.viewportSize();
  await p.setViewportSize({ width: 390, height: 844 });
  await go(p, `/workspace/${ws}/unknown-document`);
  await hint.waitFor();
  for (const part of [hint, missing.getByRole('button')]) {
    const { x, width } = await part.boundingBox();
    assert(x >= 0 && x + width <= 390, `From ${x} to ${x + width} of 390`);
  }
  await p.setViewportSize(size);
}

async function homePage(p, ws, restart) {
  const home = p.getByTestId('atlas-home');
  const quote = home.locator('blockquote');
  const button = name => home.getByRole('button', { name, exact: true });
  await doc(p, ws, 'home');
  await home.waitFor();
  if (restart) {
    await shift(p.context(), 86400000);
    await home.waitFor();
    await p.reload({ waitUntil: 'domcontentloaded' });
  }
  const first = await quote.innerText();
  assert.match(first, /^“.+”$/s);
  assert.match(await home.locator('figcaption').innerText(), /^— .+/);
  await quote.click();
  await until(async () => (await quote.innerText()) !== first);
  for (const [name, path] of [
    ['All docs', 'all'],
    ['Todos', 'todos'],
  ]) {
    await button(name).click();
    await until(() => new URL(p.url()).pathname === `/workspace/${ws}/${path}`);
    if (path === 'all') {
      await p.getByTestId('new-page-button-trigger').first().waitFor();
    } else {
      await p.locator('.todos-quick-bar').first().waitFor();
    }
    await p.goBack({ waitUntil: 'domcontentloaded' });
    await home.waitFor();
  }
  await button('New doc').click();
  await p.locator('doc-title .inline-editor').click();
  await p.keyboard.type('From Home');
  await p.keyboard.press('Enter');
  await p.keyboard.type('Home content');
  await until(async () => (await texts(p))?.includes('Home content'));
  await saved(p);
  await p.reload({ waitUntil: 'domcontentloaded' });
  await until(async () => (await texts(p))?.includes('Home content'));
}

try {
  for (const [id, check] of [
    ['SH3', missingPages],
    ['SH4', homePage],
  ]) {
    for (const column of ['Offline', 'Restart']) {
      const ctx = await device(id + column, id + column + '@test.dev');
      try {
        await step(id, column, async () => {
          const p = await open(ctx);
          globalThis.shot = p;
          await p.getByTestId('start-page').waitFor();
          const ws = await createWorkspace(p);
          const keep = await newDoc(p, 'Keep me', 'Original');
          await saved(p);
          if (column === 'Offline') {
            await net(drive, ctx, false);
            assert.equal(await p.evaluate(() => navigator.onLine), false);
          }
          await check(p, ws, column === 'Restart');
          if (column === 'Offline') await net(drive, ctx, true);
          await doc(p, ws, keep);
          await until(async () => (await texts(p))?.includes('Original'));
          return true;
        });
      } finally {
        await ctx.close();
      }
    }
  }
} finally {
  await closeAll();
  drive.close();
}
