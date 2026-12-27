// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { EditCollection } from './edit-collection';

vi.mock('@affine/i18n', () => ({
  useI18n: () => new Proxy({}, { get: (_, key) => () => String(key) }),
}));
// The list starts with the docs it gets and tells each change.
vi.mock('@affine/core/components/page-list/docs/select-page', () => ({
  SelectPage: (props: {
    init: string[];
    onChange: (ids: string[]) => void;
    header: React.ReactNode;
    buttons: React.ReactNode;
  }) => (
    <div>
      {props.header}
      <p>chosen: {props.init.join()}</p>
      <button onClick={() => props.onChange([...props.init, 'new'])}>
        choose
      </button>
      {props.buttons}
    </div>
  ),
}));
vi.mock('./rules-mode', () => ({
  RulesMode: (props: { switchMode: React.ReactNode }) => (
    <div>{props.switchMode}</div>
  ),
}));

afterEach(cleanup);

const collection = (allowList: string[]) => ({
  id: 'c',
  name: 'Name',
  rules: { filters: [] },
  allowList,
});
const noop = () => {};
const tab = (name: string) =>
  screen.getByTestId(`edit-collection-${name}-button`);

test('chosen docs stay after a look at the rules', () => {
  render(
    <EditCollection
      init={collection(['old'])}
      onCancel={noop}
      onConfirm={noop}
    />
  );
  fireEvent.click(screen.getByText('choose'));
  fireEvent.click(tab('rules'));
  fireEvent.click(tab('pages'));
  expect(screen.getByText('chosen: old,new')).toBeTruthy();
});

test('chosen docs stay when another device changes the collection', () => {
  const onConfirm = vi.fn();
  const dialog = (allowList: string[]) => (
    <EditCollection
      init={collection(allowList)}
      onCancel={noop}
      onConfirm={onConfirm}
    />
  );
  const { rerender } = render(dialog(['old']));
  fireEvent.click(screen.getByText('choose'));
  rerender(dialog(['old', 'other']));
  expect(screen.getByText('chosen: old,new')).toBeTruthy();
  fireEvent.click(screen.getByTestId('save-collection'));
  expect(onConfirm).toBeCalledWith(collection(['old', 'new']));
});
