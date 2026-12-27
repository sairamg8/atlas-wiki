import { until } from './lib.mjs';

// The table focuses its editor on the next animation frame after a click.
export async function typeCell(page, cell, value) {
  await cell.click();
  await until(
    () => cell.evaluate(td => td.contains(document.getSelection()?.anchorNode)),
    5000
  );
  await page.keyboard.type(value);
  await until(async () => (await cell.innerText()).includes(value), 5000);
}

// A link can split the surrounding whitespace into separate Y.Text deltas.
export async function checkLinks(p, q, id) {
  const read = page =>
    page.evaluate(shared => {
      const paragraphs = [];
      function visit(block) {
        if (block.flavour === 'affine:paragraph') paragraphs.push(block);
        block.children.forEach(visit);
      }
      visit(currentEditor.host.store.root);
      // The editor may append an empty paragraph after the edited line.
      const matches = paragraphs.filter(block =>
        block.text?.toString().startsWith('last line')
      );
      if (matches.length !== 1) throw new Error('Expected one edited line');
      const text = matches[0].text.yText;
      const links = text.toDelta().filter(op => op.attributes?.reference);
      return {
        words: text.toString().trim().replace(/\s+/g, ' '),
        links: links.map(op =>
          op.attributes.reference.pageId === shared &&
          op.attributes.reference.type === 'LinkedPage'
            ? op.insert.length
            : -1
        ),
      };
    }, id);
  const both = await Promise.all([read(p), read(q)]);
  return {
    ok: both.every(
      ({ words, links }) =>
        ['last line A B', 'last line B A'].includes(words) &&
        links.every(n => n > 0) &&
        links.reduce((sum, n) => sum + n, 0) === 2
    ),
    note: JSON.stringify(both),
  };
}
