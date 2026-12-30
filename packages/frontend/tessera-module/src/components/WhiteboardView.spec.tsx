// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import type { WhiteboardDoc } from '@tessera/core';
import { Component, useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { WhiteboardView } from './WhiteboardView';

type Shape = { id: string; version: number };
type Props = {
  excalidrawAPI: (api: object) => void;
  initialData: { elements: Shape[] };
  onChange: (elements: Shape[], appState: object, files: object) => void;
};

/** Like the real one it reads the scene once, and reports its own shapes after every update. */
class Excalidraw extends Component<Props> {
  static open: Excalidraw;
  shapes = this.props.initialData.elements;
  override componentDidMount() {
    Excalidraw.open = this;
    this.props.excalidrawAPI(this);
    this.report();
  }
  override componentDidUpdate() {
    this.report();
  }
  report() {
    this.props.onChange(this.shapes, { viewBackgroundColor: '#ffffff' }, {});
  }
  draw(id: string) {
    this.shapes = [...this.shapes, { id, version: 1 }];
    this.report();
  }
  addFiles() {}
  updateScene({ elements }: { elements: Shape[] }) {
    this.shapes = elements;
    this.forceUpdate();
  }
  override render() {
    return this.shapes.map(shape => shape.id).join();
  }
}
vi.mock('@excalidraw/excalidraw', () => ({
  CaptureUpdateAction: {},
  Excalidraw: (props: Props) => <Excalidraw {...props} />,
}));

const scene = (...ids: string[]) =>
  JSON.stringify({ elements: ids.map(id => ({ id, version: 1 })) });
const board = (sceneJson: string) =>
  ({
    id: 'b',
    name: 'Plan',
    workspaceId: 'w',
    sceneJson,
    createdAt: 1,
    updatedAt: 1,
  }) as WhiteboardDoc;

const saved = vi.fn();
let arrive: (sceneJson: string) => void;
function Page() {
  const [json, setJson] = useState(scene('mine'));
  arrive = setJson;
  return (
    <WhiteboardView
      boards={[board(json)]}
      workspaces={[]}
      items={[]}
      activeWorkspaceId="w"
      activeBoardId="b"
      sidebarCollapsed
      collapsedFolders={{}}
      theme="warm"
      onSelectBoard={vi.fn()}
      onToggleSidebar={vi.fn()}
      onToggleFolder={vi.fn()}
      onSaveBoardScene={(_, next) => {
        saved(JSON.parse(next).elements.map((s: Shape) => s.id));
        setJson(next);
      }}
      onOpenNewBoardModal={vi.fn()}
      onRenameBoard={vi.fn()}
      onDeleteBoard={vi.fn()}
    />
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  saved.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const wait = () => act(async () => vi.advanceTimersByTime(1000));

test('a shape from another device appears on an open board and is not sent back', async () => {
  render(<Page />);
  await wait();
  act(() => arrive(scene('mine', 'theirs')));
  await wait();
  expect(Excalidraw.open.shapes.map(s => s.id)).toEqual(['mine', 'theirs']);
  expect(saved).not.toHaveBeenCalled();
});

test('a shape drawn just before is saved when another one arrives', async () => {
  render(<Page />);
  await wait();
  act(() => Excalidraw.open.draw('new'));
  act(() => arrive(scene('mine', 'theirs')));
  await wait();
  expect(saved.mock.calls).toEqual([[['mine', 'new']]]);
  // The next sync brings both.
  act(() => arrive(scene('mine', 'theirs', 'new')));
  await wait();
  expect(Excalidraw.open.shapes).toHaveLength(3);
  expect(saved).toHaveBeenCalledTimes(1);
});
