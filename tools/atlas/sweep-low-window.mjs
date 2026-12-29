import {
  closeAll,
  createWorkspace,
  newDoc,
  open,
  profile,
  settings,
  sleep,
  step,
} from './lib.mjs';

const p = await open(await profile(), '/');
globalThis.shot = p;
const dialog = () => p.locator('[role=dialog]').last();
/** The entry can be scrolled to and is really the thing under the mouse. */
const inReach = async entry => {
  await entry.scrollIntoViewIfNeeded();
  return entry.evaluate(element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const hit = document.elementFromPoint(x + width / 2, y + height / 2);
    return element.contains(hit);
  });
};

try {
  await p.getByRole('button', { name: 'Create workspace' }).last().waitFor();
  await createWorkspace(p);
  await newDoc(p, 'Low window', 'one');
  await p.setViewportSize({ width: 1280, height: 400 });

  await step(
    'SH38',
    'the last entry of a long menu in a low window',
    async () => {
      await p.getByTestId('header-dropDownButton').click();
      await sleep(300);
      const trash = await inReach(p.getByTestId('editor-option-menu-delete'));
      await p.keyboard.press('Escape');
      await p.evaluate(() => __svc('WorkbenchService').workbench.openAll());
      await p.getByTestId('explorer-display-menu-button').click();
      await sleep(300);
      const last = await inReach(
        p.locator('[role=menu] [role=menuitem]').last()
      );
      await p.keyboard.press('Escape');
      return { ok: trash && last, note: `doc menu ${trash}, display ${last}` };
    }
  );

  await p.setViewportSize({ width: 1280, height: 800 });
  await step('SH25', 'Tab: every stop can be seen', async () => {
    await settings(p, 'Editor');
    const bad = [];
    let switches = 0;
    for (let i = 0; i < 70; i++) {
      await p.keyboard.press('Tab');
      const stop = await p.evaluate(() => {
        const e = document.activeElement;
        const box = e.matches('input[type=checkbox]')
          ? e.nextElementSibling
          : e;
        const { outlineStyle, outlineWidth } = getComputedStyle(box);
        return {
          name: e.tagName,
          isSwitch: box !== e,
          ring: outlineStyle !== 'none' && outlineWidth !== '0px',
        };
      });
      if (stop.isSwitch) switches++;
      if (stop.name === 'EDITOR-HOST' || (stop.isSwitch && !stop.ring)) {
        bad.push(stop.name);
      }
    }
    await dialog().press('Escape');
    return { ok: switches > 5 && !bad.length, note: `${switches} · ${bad}` };
  });
} finally {
  await closeAll();
}
