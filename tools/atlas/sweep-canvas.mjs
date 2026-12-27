import assert from 'node:assert/strict';

import { click, els, newCanvas } from './calib.mjs';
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
try {
  await p.getByRole('button', { name: 'Create workspace' }).last().waitFor();
  await createWorkspace(p);
  await newCanvas(p);
  await step('CA26', 'Immediate delete', async () => {
    const ids = async () => (await els(p)).map(e => e.id).sort();
    const before = await ids();
    await p.keyboard.press('m');
    await sleep(120);
    await click(p, 0, 0);
    const placed = await ids();
    assert(placed.length > before.length);
    await p.keyboard.press('Delete');
    await until(async () => (await ids()).length === before.length);
    await p.keyboard.press('Control+z');
    await until(async () => (await ids()).length === placed.length);
    assert.deepEqual(await ids(), placed);
    await p.keyboard.press('Control+Shift+Z');
    await until(async () => (await ids()).length === before.length);
    assert.deepEqual(await ids(), before);
    return true;
  });
  await step('CA23', 'Width', async () => {
    await p.keyboard.press('Escape');
    const button = p.locator('edgeless-template-button');
    const next = p.locator(
      '.senior-nav-button-wrapper.next .senior-nav-button'
    );
    const panel = p.locator('.edgeless-templates-panel');
    const tabs = panel.locator('.category-entry');
    for (const [width, height] of [
      [1280, 800],
      [1024, 768],
      [768, 800],
      [390, 844],
      [1280, 400],
      [390, 400],
    ]) {
      await p.setViewportSize({ width, height });
      await sleep(600);
      console.log('CA23', width, height, {
        button: await button.isVisible(),
        panel: await panel.isVisible(),
      });
      // Narrow toolbars unmount tools outside the current page.
      for (let i = 0; i < 8 && !(await button.count()); i++) {
        assert(!(await next.isDisabled()), 'Template tool unreachable');
        await next.click();
      }
      if (!(await panel.isVisible())) {
        await button.click();
        await tabs.last().waitFor();
        await sleep(300);
      }
      const box = await panel.boundingBox();
      assert(
        box &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= width + 1 &&
          box.y + box.height <= height + 1,
        JSON.stringify({ width, height, box })
      );
      for (const tab of [tabs.last(), tabs.first()]) {
        await tab.click();
        assert.match(await tab.getAttribute('class'), /selected/);
      }
      const viewport = await panel.locator('.template-viewport').boundingBox();
      assert(viewport.height >= 80);
    }
    return true;
  });
} finally {
  await closeAll();
}
