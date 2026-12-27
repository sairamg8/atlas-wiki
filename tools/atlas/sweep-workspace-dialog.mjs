import assert from 'node:assert/strict';

import {
  closeAll,
  createWorkspace,
  disk,
  doc,
  lsFull,
  newDoc,
  open,
  profile,
  step,
  texts,
  until,
} from './lib.mjs';

const ids = page =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem('affine-local-workspace') ?? '[]')
  );

async function openDialog(page) {
  await page
    .getByTestId('app-sidebar')
    .getByTestId('current-workspace-card')
    .click();
  await page.getByTestId('new-workspace').click();
  const input = page.getByTestId('create-workspace-input');
  await input.waitFor();
  return input;
}

async function check(scenario) {
  const ctx = await profile();
  const p = await open(ctx);
  globalThis.shot = p;
  try {
    await p.getByTestId('start-page').waitFor();
    const ws = await createWorkspace(p, 'Original');
    await p.getByTestId('sidebar-new-page-button').waitFor();
    const id = await newDoc(p, 'Existing note', 'Still here');
    await p.evaluate(() => currentWorkspace.engine.doc.waitForUpdated());

    const draft = await openDialog(p);
    await draft.fill('Unsubmitted');
    if (scenario === 'Restart') {
      await p.reload();
      await p.getByTestId('sidebar-new-page-button').waitFor();
    } else {
      await p
        .getByRole('dialog')
        .getByRole('button', { name: 'Cancel', exact: true })
        .click();
    }
    await draft.waitFor({ state: 'hidden' });
    assert.deepEqual(await ids(p), [ws]);
    const input = await openDialog(p);
    const create = p.getByTestId('create-workspace-create-button');
    assert.equal(await input.inputValue(), '');
    await input.fill('Second workspace');

    if (scenario === 'Offline') {
      // Keep the app assets available while blocking external requests.
      await ctx.route(/^https?:\/\/(?!localhost:8080\/)/, route =>
        route.abort('internetdisconnected')
      );
      await p.evaluate(() => {
        Object.defineProperty(navigator, 'onLine', { value: false });
        window.dispatchEvent(new Event('offline'));
      });
    } else if (scenario !== 'Restart') {
      const quota = full =>
        scenario === 'disk' ? disk(ctx, p, full) : lsFull(p, full);
      await quota(true);
      try {
        await create.click();
        const warning = p.getByText('Failed to create workspace', {
          exact: true,
        });
        await warning.first().waitFor({ timeout: 15000 });
        await p
          .getByText(/quota|storage .*full|space left/i)
          .first()
          .waitFor();
        assert.equal(await input.inputValue(), 'Second workspace');
        assert.deepEqual(await ids(p), [ws]);
      } finally {
        await quota(false);
      }
    }
    await create.click();
    await input.waitFor({ state: 'hidden' });
    await until(async () => (await ids(p)).length === 2);
    const list = await ids(p);
    assert(list.includes(ws));
    const second = list.find(i => i !== ws);
    await doc(p, second, 'all');
    await until(() =>
      p.evaluate(
        () => globalThis.currentWorkspace?.name$.value === 'Second workspace'
      )
    );
    await doc(p, ws, id);
    await until(async () => (await texts(p))?.includes('Still here'));
    assert.deepEqual(await ids(p), list);
    return true;
  } finally {
    await ctx.close();
  }
}

try {
  for (const scenario of ['Restart', 'Offline', 'localStorage', 'disk']) {
    await step('SH6', scenario, () => check(scenario));
  }
} finally {
  await closeAll();
}
