// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react';
import { LiveData } from '@toeverything/infra';
import { afterEach, expect, it, vi } from 'vitest';

import { useExportPage } from './use-export-page';

const editor = vi.hoisted(() => ({ value: {} as object }));
vi.mock('@toeverything/infra', async original => ({
  ...(await original<object>()),
  useService: () => ({ editor: editor.value }),
}));
vi.mock('@affine/component', () => ({
  notify: { success: vi.fn(), error: vi.fn() },
}));

afterEach(() => document.body.replaceChildren());

/** An editor on the page; `exportPng` tells which one was asked for a picture. */
function addEditor() {
  const exportPng = vi.fn(async () => {});
  const host = Object.assign(document.createElement('editor-host'), {
    std: { get: () => ({ exportPng }) },
  });
  document.body.append(host);
  return { host, exportPng };
}

it('exports the picture of its own side in split view', async () => {
  const left = addEditor();
  const right = addEditor();
  editor.value = {
    editorContainer$: new LiveData({
      host: right.host,
      origin: document.createElement('div'),
    }),
    doc: { blockSuiteDoc: {} },
  };
  const { result } = renderHook(() => useExportPage());
  result.current('png');
  await vi.waitFor(() =>
    expect(
      left.exportPng.mock.calls.length + right.exportPng.mock.calls.length
    ).toBe(1)
  );
  expect(right.exportPng).toHaveBeenCalledTimes(1);
});
