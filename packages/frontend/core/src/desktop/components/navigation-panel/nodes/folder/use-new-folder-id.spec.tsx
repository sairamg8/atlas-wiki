/**
 * @vitest-environment happy-dom
 */
import { act, render } from '@testing-library/react';
import { useState } from 'react';
import { expect, test } from 'vitest';

import { useNewFolderId } from './use-new-folder-id';

test('the name of a new folder is asked for once, not when the folder is restored', () => {
  let show: (ids: string[]) => void = () => {};
  let create: (id: string) => void = () => {};
  const Folder = ({ isNew }: { isNew: boolean }) => (
    <i>{useState(isNew)[0] ? 'asks' : 'shown'}</i>
  );
  const Sidebar = () => {
    const [folders, setFolders] = useState<{ id: string }[]>([]);
    const [newId, setNewId] = useNewFolderId(folders);
    show = ids => setFolders(ids.map(id => ({ id })));
    create = setNewId;
    return folders.map(({ id }) => <Folder key={id} isNew={id === newId} />);
  };
  const { container } = render(<Sidebar />);

  act(() => {
    show(['a']);
    create('a');
  });
  expect(container.textContent).toBe('asks');
  act(() => show([]));
  act(() => show(['a']));
  expect(container.textContent).toBe('shown');
});
