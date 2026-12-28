import assert from 'node:assert/strict';

import { canvas, cmenu, enter, folder, list, row } from './cafrows.mjs';
import {
  closeAll,
  createWorkspace,
  open,
  profile,
  sleep,
  step,
  until,
} from './lib.mjs';

const p = await open(await profile(), '/');
globalThis.shot = p;
const titles = expected =>
  until(async () => {
    const shown = await p
      .getByTestId('canvas-page')
      .getByTestId('doc-list-item-title')
      .allInnerTexts();
    assert.deepEqual(shown, expected);
    return true;
  });
try {
  await p.getByRole('button', { name: 'Create workspace' }).last().waitFor();
  await createWorkspace(p);
  await step('CA4', 'Rename', async () => {
    await list(p);
    await canvas(p, 'Old name');
    await list(p);
    await cmenu(p, 'Old name', 'Rename');
    const input = p.getByLabel('Canvas name');
    await input.waitFor();
    assert.equal(await input.inputValue(), 'Old name');
    await input.fill('New name');
    await p.keyboard.press('Enter');
    await row(p, 'New name').waitFor();
    assert.equal(await row(p, 'Old name').count(), 0);
    await sleep(2000); // the new name is saved
    await p.reload();
    await row(p, 'New name').waitFor();
    return true;
  });
  await step('CA8', 'Move', async () => {
    await list(p);
    await folder(p, 'Target');
    for (const name of ['Plan 1', 'Plan 2', 'Plan 3']) {
      await canvas(p, name);
      await list(p);
    }
    const pick = async name =>
      row(p, name).click({
        modifiers: ['Shift'],
        position: { x: 90, y: 20 },
      });
    await pick('Plan 3');
    await pick('Plan 2');
    const bar = p.getByTestId('floating-toolbar');
    await bar.getByText('2 canvases selected').waitFor();

    // Escape closes only the menu, a second one ends the selection.
    const target = p.getByRole('menuitem', { name: 'Target' });
    await p.getByTestId('list-toolbar-move').click();
    await target.waitFor();
    await p.keyboard.press('Escape');
    await target.waitFor({ state: 'hidden' });
    assert(await bar.isVisible());

    await p.getByTestId('list-toolbar-move').click();
    await target.click();
    await bar.waitFor({ state: 'hidden' });
    await titles(['Plan 1', 'New name']);
    await enter(p, 'Target');
    await titles(['Plan 3', 'Plan 2']);
    return true;
  });
} finally {
  await closeAll();
}
