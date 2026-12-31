import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  closeAll,
  createWorkspace,
  newDoc,
  open,
  profile,
  sleep,
  step,
  until,
} from './lib.mjs';

const p = await open(await profile(), '/');
globalThis.shot = p;

const code = p.locator('affine-code');
const words = code.locator('rich-text');
const toggle = p.getByTestId('toggle-diagram-code');

/** A new doc with one code block, and its preview. */
async function diagram(language, text) {
  await newDoc(p, language, '');
  await p.keyboard.type('```' + language + ' ');
  await code.waitFor();
  await p.evaluate(value => navigator.clipboard.writeText(value), text);
  await p.keyboard.press('Control+V');
  await code.hover({ position: { x: 155, y: 40 } });
  await p.locator('affine-code-toolbar').getByText('Preview').click();
}

async function download(type) {
  const [file] = await Promise.all([
    p.waitForEvent('download'),
    p.getByTestId(`download-diagram-${type}`).click(),
  ]);
  return {
    name: file.suggestedFilename(),
    bytes: await readFile(await file.path()),
  };
}

async function downloadsBoth(language) {
  const svg = await download('svg');
  assert.equal(svg.name, `${language}-diagram.svg`);
  assert.match(svg.bytes.toString(), /^<svg [^>]*width="\d/);
  const png = await download('png');
  assert.equal(png.name, `${language}-diagram.png`);
  assert.equal(png.bytes.subarray(1, 4).toString(), 'PNG');
  return svg.bytes.toString();
}

try {
  await p.getByRole('button', { name: 'Create workspace' }).last().waitFor();
  await createWorkspace(p);

  await step('ED10', 'ASCII', async () => {
    await diagram('ascii', 'app/\n├── src/\n└── 📁 docs/');
    const picture = p.locator('ascii-preview img');
    await picture.waitFor();
    assert(await picture.evaluate(image => image.naturalWidth > 0));
    assert(!(await words.isVisible()));

    await toggle.click();
    await words.waitFor();
    assert((await words.boundingBox()).y > (await picture.boundingBox()).y);
    await words.locator('v-line').first().click();
    await p.keyboard.press('End');
    await p.keyboard.type(' edited');
    await until(async () =>
      decodeURIComponent(await picture.getAttribute('src')).includes('edited')
    );

    const svg = await downloadsBoth('ascii');
    assert.match(svg, /<path /);
    assert.doesNotMatch(svg, /[├└─]/);

    await sleep(2000); // the open code is saved
    await p.reload();
    await words.waitFor({ timeout: 30000 });
    await toggle.click();
    await words.waitFor({ state: 'hidden' });
    return true;
  });

  await step('ED10', 'Mermaid', async () => {
    await diagram('mermaid', 'graph TD\n  A --> B');
    await p.locator('.mermaid-preview-svg svg').waitFor({ timeout: 30000 });
    await downloadsBoth('mermaid');
    return true;
  });

  await step('ED10', 'Typst', async () => {
    await diagram('typst', '= Title');
    await p.locator('.typst-preview-svg svg').waitFor({ timeout: 30000 });
    assert.doesNotMatch(await downloadsBoth('typst'), /foreignObject/);
    return true;
  });

  await step('ED10', 'HTML', async () => {
    await diagram('html', '<b>bold</b>');
    await p.locator('iframe[title="HTML Preview"]').waitFor();
    assert.equal(await toggle.count(), 0);
    return true;
  });
} finally {
  await closeAll();
}
