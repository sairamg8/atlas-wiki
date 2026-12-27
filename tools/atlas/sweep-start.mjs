import assert from 'node:assert/strict';

import {
  closeAll,
  createWorkspace,
  go,
  newDoc,
  open,
  profile,
  sleep,
  step,
  texts,
  until,
  wsPath,
} from './lib.mjs';
import { holdWrite, reloadDuringEdit } from './sweep-reload.mjs';
import { contrast, SIZES, widths } from './ui.mjs';

const root = '[data-testid="start-page"]';
const p = await open(await profile());
globalThis.shot = p;
const welcome = p.getByRole('heading', { name: 'Welcome to Atlas Wiki' });
const input = p.getByTestId('first-workspace-name');
const settings = p.getByRole('button', { name: 'Settings', exact: true });
const create = p.getByTestId('start-create-workspace');

async function inspect(view) {
  await step('SH1', 'Width ' + view, async () => {
    const issues = await widths(p, root, [...SIZES, [390, 400]]);
    return { ok: !Object.keys(issues).length, note: JSON.stringify(issues) };
  });
  await step('SH1', 'Dark ' + view, async () => {
    try {
      await p.emulateMedia({ colorScheme: 'dark' });
      await sleep(500);
      const issues = await contrast(p, root);
      return { ok: !issues.length, note: JSON.stringify(issues) };
    } finally {
      await p.emulateMedia({ colorScheme: 'light' });
    }
  });
}

try {
  await welcome.waitFor();
  await inspect('welcome');
  await settings.click();
  await p.getByRole('heading', { name: 'Settings' }).waitFor();
  await inspect('settings');
  await create.click();
  await input.waitFor();
  await inspect('name');
  await step('SH1', 'Restart', async () => {
    await input.fill('Unsubmitted');
    await p.reload();
    await welcome.waitFor();
    await create.click();
    assert.equal(await input.inputValue(), '');
    await p.getByRole('button', { name: 'Cancel', exact: true }).click();
    await welcome.waitFor();
    await settings.click();
    await p.reload();
    await welcome.waitFor();
    assert.equal(wsPath(p), undefined);
    return true;
  });

  await step('SH2', 'Restart', async () => {
    const ws = await createWorkspace(p, 'Fresh start');
    const ready = async () => {
      await p.getByTestId('sidebar-new-page-button').waitFor();
      await until(() =>
        p.evaluate(
          () => globalThis.currentWorkspace?.name$.value === 'Fresh start'
        )
      );
      assert.equal(wsPath(p), ws);
    };
    await ready();
    await p.reload();
    await ready();
    assert.equal(
      await p.evaluate(() => __svc('DocsService').list.docs$.value.length),
      0
    );
    const id = await newDoc(p, 'First note', '');
    await holdWrite(p);
    await p.keyboard.type('Keep this text');
    const url = p.url();
    const verify = async phase => {
      await until(() =>
        p.evaluate(id => globalThis.currentEditor?.host?.store?.id === id, id)
      );
      await p.evaluate(
        id => currentWorkspace.engine.doc.waitForDocReady(id),
        id
      );
      const content = await texts(p);
      console.log('SH2', phase, content);
      assert(content.includes('Keep this text'), phase);
    };
    assert((await texts(p))?.includes('Keep this text'), 'before reload');
    await reloadDuringEdit(p, true);
    await verify('after reload');
    await go(p, '/onboarding');
    await ready();
    assert.equal(
      await p.evaluate(() => __svc('DocsService').list.docs$.value.length),
      1
    );
    await p.goto(url, { waitUntil: 'domcontentloaded' });
    await verify('after onboarding');
    return true;
  });

  await step('SH1', 'Text', async () => {
    for (const name of [
      '',
      '    ',
      'word '.repeat(40),
      'x'.repeat(200),
      '  🍃 < > & " / \\  ',
    ]) {
      const ctx = await profile();
      try {
        const tab = await open(ctx);
        await tab.getByTestId('start-page').waitFor();
        await createWorkspace(tab, name);
        const expected = name.slice(0, 64).trim() || 'my-space';
        await until(() =>
          tab.evaluate(
            expected => globalThis.currentWorkspace?.name$.value === expected,
            expected
          )
        );
      } finally {
        await ctx.close();
      }
    }
    return true;
  });
} finally {
  await closeAll();
}
