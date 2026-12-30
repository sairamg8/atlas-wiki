import { sanitizeSvg } from '@blocksuite/affine/shared/utils';
import { expect, test } from 'vitest';

const label = (html: string, style = 'display: table-cell') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 72"><rect width="9" height="9"/><foreignObject width="200" height="72"><div xmlns="http://www.w3.org/1999/xhtml" style="${style}"><span class="nodeLabel"><p>${html}</p></span></div></foreignObject></svg>`;

/** What stands on the page after it was inserted, as the preview does it. */
function shown(svg: string) {
  const host = document.createElement('div');
  host.innerHTML = sanitizeSvg(svg);
  return host;
}

// Android draws every Mermaid diagram with the renderer that writes HTML labels.
test('the words of a diagram stay', () => {
  const box = shown(label('Start <b>now</b><br />or later')).querySelector(
    'foreignObject'
  );
  expect(box?.textContent).toBe('Start nowor later');
  expect(box?.querySelector('p')).toBeInstanceOf(HTMLElement);
  expect(box?.querySelectorAll('b, br')).toHaveLength(2);
  expect(box?.getAttribute('width')).toBe('200');
});

test('a label holds text marks and nothing else', () => {
  const host = shown(
    label(
      '<img src="x" onerror="alert(1)"><iframe src="https://example.com"></iframe><script>alert(1)</script><style>*{display:none}</style><form><input></form><math><mtext></mtext></math><a href="javascript:alert(1)">link</a><i onclick="alert(1)">ok</i>',
      'display: table-cell; position: fixed; top: 0; background: url(https://example.com/x)'
    )
  );
  const tags = new Set(
    [...host.querySelectorAll('foreignObject *')].map(e => e.localName)
  );
  expect([...tags]).toEqual(['div', 'span', 'p', 'i']);
  expect(host.innerHTML).not.toMatch(
    /onclick|onerror|javascript|example\.com|fixed/
  );
  expect(host.textContent).toContain('ok');
});

test('the text marks are only let through inside a label', () => {
  const host = shown(
    '<svg xmlns="http://www.w3.org/2000/svg"><g><div>out</div></g><rect width="9" height="9"/></svg>'
  );
  expect(host.querySelector('div')).toBeNull();
});
