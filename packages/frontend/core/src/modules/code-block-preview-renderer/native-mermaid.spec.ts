import { expect, test, vi } from 'vitest';

import { renderNativeMermaid } from './native-mermaid';

const light = '<svg style="max-width: 9px; background-color: white;"></svg>';

test('the dark theme reaches the native renderer', async () => {
  const render = vi.fn(async () => ({ svg: light }));
  const options = { theme: 'dark' as const };
  const code = 'flowchart LR\n  A --> B';

  expect(await renderNativeMermaid(render, { code, options })).toEqual({
    svg: '<svg style="max-width: 9px; "></svg>',
  });
  expect(render).toHaveBeenCalledWith({
    code: `%%{init: {"theme": "dark"}}%%\n${code}`,
    options,
  });
});

test('light diagrams and diagrams with a setup stay as they are', async () => {
  const render = vi.fn(async () => ({ svg: light }));
  for (const request of [
    { code: 'pie', options: { theme: 'default' as const } },
    {
      code: '---\ntitle: Pets\n---\npie',
      options: { theme: 'dark' as const },
    },
    {
      code: '%%{init: {"theme": "forest"}}%%\npie',
      options: { theme: 'dark' as const },
    },
  ]) {
    expect(await renderNativeMermaid(render, request)).toEqual({ svg: light });
    expect(render).toHaveBeenLastCalledWith(request);
  }
});
