import assert from 'node:assert/strict';

import { lab, mark } from './harows.mjs';
import { step, until } from './lib.mjs';

async function press(button, keyboard) {
  if (keyboard) await button.press('Enter');
  else await button.click();
}

async function changeWeek(page, keyboard) {
  const next = page.getByLabel('Next week');
  assert(await next.isDisabled());
  await press(page.getByLabel('Previous week'), keyboard);
  await until(() => next.isEnabled());
  await press(next, keyboard);
  await until(() => next.isDisabled());
}

export async function checkWeek(p, page) {
  await step('HA1', 'Keys multiple times', async () => {
    await changeWeek(page, true);
    const cell = await mark(p, 'Water', 0);
    await cell.press('Enter');
    const first = p.getByRole('menuitem', { name: '06:00' });
    await first.waitFor();
    await first.press('Enter');
    await until(async () =>
      (await cell.getAttribute('aria-label')).includes('1/8 done')
    );
    await p.keyboard.press('Space');
    await p.keyboard.press('Escape');
    await first.waitFor({ state: 'hidden' });
    assert.match(await cell.getAttribute('aria-label'), /to do/);
    return cell.evaluate(e => e === document.activeElement);
  });
  await step('HA1', 'Mouse', async () => {
    await changeWeek(page, false);
    const single = await mark(p, 'Exercise', 0);
    for (const value of ['true', 'false']) {
      await single.click();
      assert.equal(await single.getAttribute('aria-pressed'), value);
    }
    const multiple = await mark(p, 'Water', 0);
    await multiple.click();
    for (const time of ['06:00', '20:00']) {
      await p.getByRole('menuitem', { name: time }).click();
    }
    await p.keyboard.press('Escape');
    await until(async () =>
      (await multiple.getAttribute('aria-label')).includes('2/8 done')
    );
    return true;
  });
}

export async function checkDay(p, page) {
  for (const keyboard of [false, true]) {
    await step('HA2', keyboard ? 'Keys' : 'Mouse', async () => {
      const heading = page.getByRole('heading', { level: 1 });
      const today = await lab(p);
      assert.equal(await heading.innerText(), today);
      await press(page.getByLabel('Previous week'), keyboard);
      const lastWeek = await lab(p, -7);
      await until(async () => (await heading.innerText()) === lastWeek);
      const other = page
        .getByRole('region', { name: 'Week', exact: true })
        .locator('button[aria-pressed=false]')
        .first();
      await press(other, keyboard);
      await until(async () => (await heading.innerText()) !== lastWeek);
      await press(
        page.getByRole('button', { name: lastWeek, exact: true }),
        keyboard
      );
      await press(page.getByLabel('Next week'), keyboard);
      await until(async () => (await heading.innerText()) === today);
      for (const [time, checked] of [
        ['06:00', true],
        ['14:00', false],
        ['20:00', true],
      ]) {
        const tick = page.getByLabel('Water, ' + time + ', ' + today);
        assert.equal(await tick.getAttribute('aria-pressed'), String(checked));
        await press(tick, keyboard);
        assert.equal(await tick.getAttribute('aria-pressed'), String(!checked));
        await press(tick, keyboard);
      }
      return true;
    });
  }
}
