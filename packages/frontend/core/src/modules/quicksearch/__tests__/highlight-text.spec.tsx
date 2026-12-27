// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';

import { HighlightText } from '../views/highlight-text';

afterEach(cleanup);

test('a result shows its own text after each typed letter', () => {
  const show = (text: string) => (
    <HighlightText text={text} start="<b>" end="</b>" />
  );
  const { container, rerender } = render(show('x'));
  for (const text of [
    'New "<b>to</b>" to "<b>to</b>" page',
    'a <b>to</b> a <b>to</b> a ',
    ' a<b>tod</b> a <b>to</b> a a',
    'a <b>x</b> a ',
    'New "" page',
  ]) {
    rerender(show(text));
    expect(container.textContent).toBe(text.replace(/<\/?b>/g, ''));
  }
});
