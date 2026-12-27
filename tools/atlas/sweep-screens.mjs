// Run beside the extracted sweep scripts in the disposable browser job.
import assert from 'node:assert/strict';

import { addH, all, mark, openH } from './harows.mjs';
import {
  closeAll,
  pair,
  sidebar,
  simulated,
  sleep,
  step,
  until,
} from './lib.mjs';
import { checkDay, checkWeek } from './sweep-habit-input.mjs';
import { checkTodos } from './sweep-todo-screens.mjs';
import { contrast, tabWalk, widths } from './ui.mjs';

const drive = await simulated();
const { p, ws } = await pair(drive);
globalThis.shot = p;
const habits = '[data-testid="habits-page"]';
const dialog = '[role="dialog"]';
const sizes = [
  [1280, 800],
  [1024, 768],
  [768, 800],
  [390, 844],
  [1280, 400],
  [390, 400],
];

async function inspect(id, root, dimensions = sizes) {
  await step(id, 'Width', async () => {
    const issues = await widths(p, root, dimensions, async () => {
      const mask = p.getByTestId('app-sidebar-float-mask').first();
      if (await mask.isVisible()) {
        await p.mouse.click(p.viewportSize().width - 8, 50);
        await mask.waitFor({ state: 'hidden' });
      }
    });
    return { ok: !Object.keys(issues).length, note: JSON.stringify(issues) };
  });
  await step(id, 'Dark', async () => {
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

async function checkHabits() {
  await all(p);
  const page = p.locator(habits).first();
  await page.getByText('No habits yet').waitFor();
  await p.mouse.move(900, 300);
  await inspect('HA9', habits);
  const create = page.getByRole('button', { name: 'New habit' });
  await step('HA9', 'Keys', async () => {
    await create.focus();
    await p.keyboard.press('Enter');
    await p.locator(dialog).last().waitFor();
    await p.keyboard.press('Escape');
    await p.locator(dialog).last().waitFor({ state: 'hidden' });
    await sleep(400);
    return create.evaluate(e => ({
      ok: e === document.activeElement,
      note: document.activeElement?.outerHTML.slice(0, 140),
    }));
  });
  await step('HA9', 'Mouse', async () => {
    await create.click();
    await p.locator(dialog).last().waitFor();
    return true;
  });
  const form = p.locator(dialog).last();
  const input = form.locator('input[type=text]').first();
  const save = form.getByRole('button', { name: 'Add habit', exact: true });
  await step('HA3', 'Text', async () => {
    for (const blank of ['', '   ']) {
      await input.fill(blank);
      assert(await save.isDisabled());
    }
    const name = 'x'.repeat(200) + ' 🏃 < > & " / \\';
    await input.fill(name);
    await form.locator('textarea').fill(name);
    await form.getByRole('combobox', { name: 'Reminder' }).selectOption('');
    await save.click();
    await page.getByText(name, { exact: true }).first().waitFor();
    return p.evaluate(text => {
      const h = __svc('HabitsService').habits$.value[0];
      return h.name === text && h.notes === text;
    }, name);
  });
  await p.getByTestId('habit-new').last().click();
  await input.fill('Exercise');
  await inspect('HA3', dialog);
  await step('HA3', 'Focus', async () => {
    await input.focus();
    const { bad } = await tabWalk(p, 20);
    return { ok: !bad.length, note: JSON.stringify(bad) };
  });
  await form.getByRole('combobox', { name: 'Reminder' }).selectOption('');
  await save.click();
  await form.waitFor({ state: 'hidden' });
  await step('HA1', 'Keys', async () => {
    const cell = await mark(p, 'Exercise', 0);
    await cell.focus();
    for (const key of ['Enter', 'Space']) {
      await p.keyboard.press(key);
      await sleep(200);
      assert.equal(
        await cell.getAttribute('aria-pressed'),
        String(key === 'Enter')
      );
    }
    return true;
  });
  await addH(p, {
    name: 'Water',
    // Only HA8 schedules alarms. A real-time toast can cover the day list.
    lead: 0,
    add: ['06:00', '07:00', '08:00', '10:00', '12:00', '14:00', '20:00'],
  });
  await step('HA1', 'Many', async () => {
    for (let n = 4; n <= 35; n++)
      await addH(p, { name: 'Routine ' + n, lead: 0 });
    assert.equal(await page.locator('tbody tr').count(), 35);
    const last = await mark(p, 'Routine 35', 0);
    await last.click();
    await sleep(300);
    return (await last.getAttribute('aria-pressed')) === 'true';
  });
  await inspect('HA1', habits);
  await checkWeek(p, page);
  await p.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('region', { name: 'Morning' }).waitFor();
  await checkDay(p, page);
  await inspect('HA2', habits, [
    [390, 844],
    [390, 400],
    [600, 800],
  ]);
  await step('HA2', 'Many', async () => {
    for (const name of ['Morning', 'Afternoon', 'Evening']) {
      await page.getByRole('region', { name }).waitFor();
    }
    return (await page.locator('button[aria-label^="Water,"]').count()) === 8;
  });
  await p.setViewportSize({ width: 1280, height: 800 });
  await page.locator('table').waitFor();
  await openH(p, 'Exercise');
  await inspect('HA4', habits);
  await step('HA4', 'Keys', async () => {
    const today = page.getByRole('button', { name: 'Done today' });
    await today.press('Enter');
    await page.getByText('100%', { exact: true }).first().waitFor();
    await page.getByLabel('Previous month').press('Enter');
    const next = page.getByLabel('Next month');
    await until(() => next.isEnabled());
    await next.press('Enter');
    await until(() => next.isDisabled());
    await today.press('Space');
    await until(
      async () => (await today.getAttribute('aria-pressed')) === 'false'
    );
    await page.getByLabel('All habits', { exact: true }).press('Enter');
    await page.locator('table').waitFor();
    await page
      .getByRole('link', { name: /^Exercise/ })
      .first()
      .press('Enter');
    await today.waitFor();
    return true;
  });
  await step('HA4', 'Mouse', async () => {
    const today = p.getByRole('button', { name: 'Done today' });
    await today.click();
    await page.getByText('100%', { exact: true }).first().waitFor();
    await p.getByLabel('Previous month').click();
    await p.getByLabel('Next month').click();
    assert(await p.getByLabel('Next month').isDisabled());
    await today.click();
    await p.getByLabel('All habits', { exact: true }).click();
    await page.locator('table').waitFor();
    return true;
  });
  const entry = p.getByTestId('slider-bar-habits-button').first();
  for (const key of ['Mouse', 'Keys']) {
    await step('HA7', key, async () => {
      await all(p);
      await openH(p, 'Exercise');
      await sidebar(p);
      assert.equal(await entry.getAttribute('data-active'), 'true');
      if (key === 'Mouse') await entry.click();
      else {
        await entry.focus();
        await p.keyboard.press('Enter');
      }
      await page.locator('table').waitFor();
      return (await entry.getAttribute('data-active')) === 'true';
    });
  }
  await step('HA5', 'Mouse', async () => {
    await all(p);
    await openH(p, 'Exercise');
    const year = await p.evaluate(() => new Date().getFullYear());
    const month = await p.evaluate(() => new Date().getMonth());
    const grid = page.locator('[role=img][aria-label*="full days in"]');
    const day = grid.locator('span[title*=": 0 of 1"]').last();
    await day.waitFor();
    const before = await day.evaluate(e => getComputedStyle(e).backgroundColor);
    await p.getByRole('button', { name: 'Done today' }).click();
    const tick = grid.locator('span[title*=": 1 of 1"]').last();
    assert.notEqual(
      await tick.evaluate(e => getComputedStyle(e).backgroundColor),
      before
    );
    for (let i = 0; i <= month; i++)
      await p.getByLabel('Previous month').click();
    assert.match(
      await grid.getAttribute('aria-label'),
      new RegExp(String(year - 1))
    );
    for (let i = 0; i <= month; i++) await p.getByLabel('Next month').click();
    await p.setViewportSize({ width: 390, height: 844 });
    await sleep(600);
    const box = await tick.boundingBox();
    assert(box && box.x >= 0 && box.x + box.width <= 390);
    return true;
  });
  await p.setViewportSize({ width: 1280, height: 800 });
  await step('HA8', 'Mouse', async () => {
    await all(p);
    await p.bringToFront();
    await p.evaluate(() => {
      const then = new Date(Date.now() + 75_000);
      const date = then.toISOString().slice(0, 10);
      const time = then.toTimeString().slice(0, 5);
      for (const name of ['First bell', 'Second bell', 'Third bell']) {
        __svc('HabitsService').add(
          {
            name,
            notes: '',
            days: '1111111',
            times: [{ time }],
            leadMin: 0,
            everyMin: null,
          },
          date
        );
      }
      localStorage.setItem('sim-offset', '80000');
    });
    // The desktop notification stack exposes the front card first.
    const front = p.locator('[data-sonner-toast][data-front=true]');
    const actions = new Map([
      ['First bell', 'done'],
      ['Second bell', 'snooze'],
      ['Third bell', 'notification-close-button'],
    ]);
    while (actions.size) {
      const title = front.getByText(/^(First|Second|Third) bell$/);
      await title.waitFor({ timeout: 25000 });
      const name = await title.innerText();
      assert(actions.has(name));
      await front.getByTestId(actions.get(name)).click();
      await front.getByText(name, { exact: true }).waitFor({ state: 'hidden' });
      actions.delete(name);
    }
    await until(
      () =>
        p.evaluate(() => {
          const habits = __svc('HabitsService').habits$.value;
          const get = name => habits.find(h => h.name === name);
          const closed = get('Third bell');
          return (
            get('First bell').done.size === 1 &&
            get('Second bell').snoozed.size === 1 &&
            !closed.done.size &&
            !closed.snoozed.size
          );
        }),
      4000
    );
    return true;
  });
}

try {
  await step('HA9', 'Interaction run', async () => {
    await checkHabits();
    return true;
  });
  await step('TO3', 'Interaction run', async () => {
    await checkTodos(p, ws, inspect);
    return true;
  });
} finally {
  await closeAll();
  drive.close();
}
