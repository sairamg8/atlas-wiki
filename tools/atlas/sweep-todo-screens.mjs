import assert from 'node:assert/strict';

import { step } from './lib.mjs';
import { add, todos } from './todolib.mjs';

export async function checkTodos(p, ws, inspect) {
  await todos(p, ws);
  const input = p.getByLabel('New todo title').first();
  await input.click();
  await inspect('TO3', '.todos-quick-bar');
  await step('TO3', 'Text', async () => {
    for (const blank of ['', '   ']) {
      await input.fill(blank);
      await input.press('Enter');
      assert.equal(await p.locator('.todos-quick-submit').count(), 0);
    }
    for (const title of [
      'Z'.repeat(200),
      '🥕 < > & " / \\',
      'Long '.repeat(60).trim(),
    ]) {
      await input.fill(title);
      assert.equal(await input.inputValue(), title);
      await input.press('Enter');
      await p.getByText(title, { exact: true }).first().waitFor();
    }
    return true;
  });
  await input.fill('With details');
  await p.getByText('More options', { exact: true }).first().click();
  await p.getByLabel('New subtask').first().waitFor();
  await p.locator('.toast-pill').first().waitFor({ state: 'hidden' });
  await inspect('TO4', '.todos-quick-bar');

  await p.reload();
  await input.waitFor();
  const title = 'Open the editor';
  await add(p, title);
  await p.locator('.toast-pill').first().waitFor({ state: 'hidden' });
  await inspect('TO2', '.todos-header-bar');
  await inspect('TO5', '.todos-date-groups');
  await step('TO5', 'Navigation', async () => {
    try {
      for (const height of [844, 400]) {
        await p.setViewportSize({ width: 390, height });
        const create = p.locator('.android-fab');
        await create.waitFor();
        const nav = p.locator('.android-bottom-nav');
        const box = await nav.boundingBox();
        const button = await create.boundingBox();
        assert(
          button.y >= box.y && button.y + button.height <= box.y + box.height
        );
        await create.click({ trial: true });
        await nav.getByRole('button', { name: 'More' }).click({ trial: true });
      }
      return true;
    } finally {
      await p.setViewportSize({ width: 1280, height: 800 });
    }
  });
  await inspect('TO6', '.todo-card-row');
  await p.getByText(title, { exact: true }).first().click();
  const field = p.getByLabel('Task title');
  await field.waitFor();
  await inspect('TO11', '.zen-sheet');
  await step('TO11', 'Save', async () => {
    const updated = title + ' twice';
    await field.fill(updated);
    await p.keyboard.press('Control+s');
    await p.getByText(updated, { exact: true }).first().waitFor();
    await p.reload();
    await p.getByText(updated, { exact: true }).first().waitFor();
    return true;
  });
}
