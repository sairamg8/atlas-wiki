import assert from 'node:assert/strict';

import { enter, folder, list } from './cafrows.mjs';
import {
  closeAll,
  createWorkspace,
  disk,
  newDoc,
  open,
  profile,
  sleep,
  step,
  texts,
  until,
} from './lib.mjs';

const p = await open(await profile(), '/');
globalThis.shot = p;
try {
  await p.getByRole('button', { name: 'Create workspace' }).last().waitFor();
  await createWorkspace(p);
  await p.getByTestId('sidebar-new-page-button').waitFor();
  await step('SH9', 'Resize', async () => {
    const sidebar = p.getByTestId('app-sidebar-wrapper').first();
    for (const width of [1280, 768, 390, 768, 1024]) {
      await p.setViewportSize({ width, height: 800 });
      await until(
        async () =>
          (await sidebar.getAttribute('data-open')) === String(width > 768)
      );
      assert.equal(
        await p.getByTestId('app-sidebar-float-mask').isVisible(),
        false
      );
    }
    return true;
  });
  await step('ED29', 'Redo', async () => {
    await newDoc(p, 'History', 'one');
    for (const key of ['z', 'Z']) {
      await sleep(800);
      await p.keyboard.type(' two');
      await sleep(800);
      await p.keyboard.press('Control+z');
      await until(async () => (await texts(p)).includes('one'));
      // Shift with Caps Lock produces lowercase z, without it uppercase Z.
      await p.keyboard.press('Control+Shift+' + key);
      await until(async () => (await texts(p)).includes('one two'));
      await p.keyboard.press('Control+z');
      await until(async () => (await texts(p)).includes('one'));
    }
    return true;
  });
  await step('CA7', 'Folder keyboard', async () => {
    await list(p);
    await folder(p, 'Destination');
    await folder(p, 'Source');
    const source = p
      .getByTestId('canvas-folder-item')
      .filter({ hasText: 'Source' });
    const options = source.getByTestId('canvas-folder-options');
    await options.focus();
    await p.keyboard.press('Enter');
    const move = p.getByTestId('canvas-move-menu');
    await move.waitFor();
    await move.focus();
    await p.keyboard.press('ArrowRight');
    const top = p.getByRole('menuitem', { name: 'Top level' });
    await top.waitFor();
    assert.equal(await top.getAttribute('aria-disabled'), 'true');
    await p.keyboard.press('Home');
    const target = p.getByRole('menuitem', { name: 'Destination' });
    await until(() => target.evaluate(e => e === document.activeElement));
    await p.keyboard.press('Enter');
    await source.waitFor({ state: 'hidden' });
    await enter(p, 'Destination');
    await source.waitFor();
    return true;
  });
  await step('SH36', 'Full', async () => {
    await p.setViewportSize({ width: 390, height: 400 });
    await disk(p.context(), p, true);
    try {
      await folder(p, 'Pending save');
      const warning = p.getByText('Your latest changes are not saved', {
        exact: true,
      });
      await warning.first().waitFor({ timeout: 18000 });
      await p.getByTestId('canvas-new-folder').click();
      await p.getByLabel('Folder name').fill('Another folder');
      const modal = p.getByRole('dialog').last();
      await modal
        .getByRole('button', { name: 'Create' })
        .click({ trial: true });
      await modal.getByRole('button', { name: 'Cancel' }).click();
      return await warning.first().isVisible();
    } finally {
      await disk(p.context(), p, false);
    }
  });
} finally {
  await closeAll();
}
