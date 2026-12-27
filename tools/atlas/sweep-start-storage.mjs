import assert from 'node:assert/strict';

import {
  closeAll,
  createWorkspace,
  device,
  disk,
  doc,
  go,
  lsFull,
  net,
  newDoc,
  open,
  profile,
  simulated,
  step,
  texts,
  until,
  wsPath,
} from './lib.mjs';

const drive = await simulated();
const name = 'Offline notebook';
const ids = p =>
  p.evaluate(() =>
    JSON.parse(localStorage.getItem('affine-local-workspace') ?? '[]')
  );
const ready = async p => {
  await p.getByTestId('sidebar-new-page-button').waitFor();
  await until(() =>
    p.evaluate(n => globalThis.currentWorkspace?.name$.value === n, name)
  );
};
const saved = p =>
  p.evaluate(() => currentWorkspace.engine.doc.waitForUpdated());
const hasText = (p, text) =>
  until(async () => (await texts(p))?.includes(text));

async function start(ctx) {
  const p = await open(ctx);
  await p.getByTestId('start-page').waitFor();
  globalThis.shot = p;
  return p;
}

async function check(id, col, fn, ctx = null) {
  ctx ??= await profile();
  try {
    await step(id, col, async () => {
      const p = await start(ctx);
      await fn(p, ctx);
      return true;
    });
  } finally {
    drive.fault = null;
    await ctx.close();
  }
}

async function recover(p, ctx, storage) {
  const input = p.getByTestId('first-workspace-name');
  const create = p.getByTestId('first-workspace-create');
  await p.getByTestId('start-create-workspace').click();
  await input.fill(name);
  const quota = full =>
    storage === 'disk' ? disk(ctx, p, full) : lsFull(p, full);
  await quota(true);
  try {
    await create.click();
    const alert = p.getByTestId('first-workspace-prompt').getByRole('alert');
    await alert.waitFor({ timeout: 15000 });
    const message = await alert.innerText();
    console.log(storage, message);
    assert.match(message, /quota|full|space left/i);
    assert.equal(await input.inputValue(), name);
    assert(await create.isEnabled());
    assert.deepEqual(await ids(p), []);
  } finally {
    await quota(false);
  }
  await create.click();
  await ready(p);
  const ws = wsPath(p);
  assert.deepEqual(await ids(p), [ws]);
  await p.reload();
  await ready(p);
  assert.equal(wsPath(p), ws);
}

try {
  await check(
    'SH1',
    'Offline',
    async (p, ctx) => {
      await net(drive, ctx, false);
      drive.fault = () => 'reset';
      await p.getByRole('button', { name: 'Sign in with Google' }).click();
      const signIn = p.getByTestId('gdrive-sign-in');
      await signIn.click();
      await p
        .getByTestId('start-page')
        .getByText(/error|failed|offline/i)
        .first()
        .waitFor();
      await net(drive, ctx, true);
      drive.fault = null;
      await signIn.click();
      await p.getByTestId('gdrive-user-code').waitFor();
      await p.getByRole('button', { name: 'Cancel', exact: true }).click();
      await signIn.waitFor();
      assert.deepEqual(await ids(p), []);
    },
    await device('Start', null)
  );

  await check(
    'SH2',
    'Offline',
    async (p, ctx) => {
      await net(drive, ctx, false);
      assert.equal(await p.evaluate(() => navigator.onLine), false);
      const ws = await createWorkspace(p, name);
      await ready(p);
      const id = await newDoc(p, 'First offline', 'Created offline');
      await saved(p);
      await go(p, '/onboarding');
      await ready(p);
      await doc(p, ws, id);
      await hasText(p, 'Created offline');
      await net(drive, ctx, true);
      const peer = await device('Reader', 'offline@test.dev');
      try {
        const q = await open(peer);
        await until(() => wsPath(q) === ws, 35000);
        await doc(q, ws, id);
        await hasText(q, 'Created offline');
      } finally {
        await peer.close();
      }
    },
    await device('Writer', 'offline@test.dev')
  );

  for (const storage of ['localStorage', 'disk']) {
    await check('SH1', 'Full ' + storage, (p, ctx) => recover(p, ctx, storage));
    await check('SH2', 'Full ' + storage, async (p, ctx) => {
      const ws = await createWorkspace(p, name);
      await ready(p);
      const id = await newDoc(p, 'First note', 'Original');
      await saved(p);
      const quota = full =>
        storage === 'disk' ? disk(ctx, p, full) : lsFull(p, full);
      await quota(true);
      try {
        const line = p
          .locator('affine-paragraph .inline-editor')
          .filter({ hasText: 'Original' })
          .first();
        await line.click();
        await p.keyboard.press('End');
        await p.keyboard.type(' and new');
        if (storage === 'disk') {
          await p
            .getByText('Your latest changes are not saved', { exact: true })
            .first()
            .waitFor({ timeout: 18000 });
        } else {
          await p.getByTestId('sidebar-new-page-button').click();
          await p
            .getByText('The storage for settings is full')
            .first()
            .waitFor();
        }
      } finally {
        await quota(false);
      }
      await saved(p);
      await doc(p, ws, id);
      await hasText(p, 'Original and new');
      assert.deepEqual(await ids(p), [ws]);
    });
  }

  await check('SH1', 'Two tabs', async (p, ctx) => {
    const q = await start(ctx);
    const ws = await createWorkspace(p, name);
    await Promise.all([ready(p), ready(q)]);
    assert.equal(wsPath(q), ws);
    assert.deepEqual(await ids(q), [ws]);
  });
} finally {
  await closeAll();
  drive.close();
}
