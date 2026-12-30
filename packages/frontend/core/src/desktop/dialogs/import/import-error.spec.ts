import { expect, test } from 'vitest';

import { toImportErrorState } from './import-error';

const messageOf = (text: string) => toImportErrorState(new Error(text)).message;

test('says in plain words that a zip is broken', () => {
  const plain =
    'This file cannot be read. It is not a zip file, or it is damaged.';
  expect(
    messageOf(
      "Error invoking remote method 'affine-ipc-api': Error: zip error: invalid Zip archive: Could not find EOCD"
    )
  ).toBe(plain);
  expect(messageOf('invalid zip data')).toBe(plain);
});

test('leaves out the names of inner parts, and keeps the reason', () => {
  expect(
    messageOf(
      "Error invoking remote method 'affine-ipc-api': Error: No space left"
    )
  ).toBe('No space left');
  expect(messageOf('No file selected')).toBe('No file selected');
});
