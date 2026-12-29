// @vitest-environment happy-dom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import type { Attachment } from '@tessera/core';
import { afterEach, expect, it, vi } from 'vitest';

import { AttachmentPreviewModal } from './AttachmentPreviewModal';

const native = vi.hoisted(() => ({ android: false }));
vi.mock('../services/storage', async original => ({
  ...(await original<object>()),
  isAndroidNative: () => native.android,
}));
const blobs = vi.hoisted(() => new Map<string, string>());
vi.mock('../services/idbStore', async original => ({
  ...(await original<object>()),
  idbGetBlob: async (hash: string) => blobs.get(hash) ?? null,
}));
const pdf = {
  id: 'p',
  name: 'plan.pdf',
  type: 'application/pdf',
  size: 3,
  dataUrl: 'data:application/pdf;base64,cGRm',
} as Attachment;
const download = () => screen.getByText('↓ Download Attachment');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('on the phone a PDF goes to "Save as" instead of an empty frame', async () => {
  native.android = true;
  const save = vi.fn(async (_blob: Blob, _name: string) => {});
  vi.stubGlobal('__AFFINE_NATIVE_FILE_SAVER__', save);
  render(<AttachmentPreviewModal attachment={pdf} onClose={vi.fn()} />);
  expect(document.querySelector('iframe')).toBeNull();
  await act(async () => void fireEvent.click(download()));
  await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
  const [blob, name] = save.mock.calls[0]!;
  expect([await blob.text(), name]).toEqual(['pdf', 'plan.pdf']);
});

it('on the PC it is shown, and the browser downloads it', () => {
  native.android = false;
  render(<AttachmentPreviewModal attachment={pdf} onClose={vi.fn()} />);
  expect(document.querySelector('iframe')).not.toBeNull();
  expect(download().getAttribute('download')).toBe('plan.pdf');
});

it('shows a file that arrives from Drive while its window is open', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  native.android = false;
  try {
    const waiting = { ...pdf, dataUrl: null, blobHash: 'later' } as Attachment;
    render(<AttachmentPreviewModal attachment={waiting} onClose={vi.fn()} />);
    await act(async () => {});
    expect(document.querySelector('iframe')).toBeNull();
    blobs.set('later', pdf.dataUrl!);
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(document.querySelector('iframe')).not.toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it('TO34 the keyboard is in the window, not in the editor behind it', () => {
  render(<AttachmentPreviewModal attachment={pdf} onClose={vi.fn()} />);
  expect(document.activeElement).toBe(screen.getByText('Close'));
});
