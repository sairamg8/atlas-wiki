// @vitest-environment happy-dom
import { Menu } from '@affine/component';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { TagsEditor } from './tags-editor';

vi.mock('@affine/i18n', () => ({
  useI18n: () => new Proxy({}, { get: (_, key) => () => String(key) }),
}));

const onSelectTag = vi.fn();
const onCreateTag = vi.fn((name: string, color: string) => ({
  id: 'made',
  name,
  color,
}));

beforeEach(() => {
  vi.stubGlobal('BUILD_CONFIG', { isMobileEdition: false });
  const editor = (
    <TagsEditor
      tags={[
        { id: '1', name: 'red one', color: 'red' },
        { id: '2', name: 'red', color: 'red' },
      ]}
      selectedTags={[]}
      tagColors={[{ id: 'red', name: 'red', value: 'red' }]}
      tagMode="inline-tag"
      onSelectTag={onSelectTag}
      onDeselectTag={() => {}}
      onCreateTag={onCreateTag}
      onDeleteTag={() => {}}
      onTagChange={() => {}}
    />
  );
  render(
    <Menu rootOptions={{ open: true }} items={editor}>
      <button />
    </Menu>
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const input = () => screen.getByPlaceholderText('Type here ...');
const type = (value: string) =>
  fireEvent.change(input(), { target: { value } });
const enter = () => fireEvent.keyDown(input(), { key: 'Enter' });

test('Enter takes the tag with the typed name', () => {
  type('red');
  enter();
  expect(onSelectTag).toBeCalledWith('2');
  expect(onCreateTag).not.toBeCalled();
});

test('Enter makes the tag if there is none with this name', () => {
  type('blue');
  enter();
  expect(onCreateTag.mock.calls[0][0]).toBe('blue');
  expect(onSelectTag).toBeCalledWith('made');
});

test('Enter does nothing while nothing is typed or chosen', () => {
  type('blue');
  type('');
  enter();
  expect(onSelectTag).not.toBeCalled();
});
