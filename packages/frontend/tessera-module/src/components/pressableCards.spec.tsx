// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createBlankSnapshot, type TesseraItem } from '@tessera/core';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { DeskView } from './DeskView';
import { RiverView } from './RiverView';
import { todo } from './zenSheetTestkit';

const open = vi.fn();
const startFocus = vi.fn();
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const item: TesseraItem = { ...todo, x: 100, y: 100 };
const { workspaces } = createBlankSnapshot();
const desk = () =>
  render(
    <DeskView
      {...({
        items: [item],
        allItems: [item],
        clusters: [],
        tethers: [],
        workspaces,
        deskTabs: [],
        clusterFilter: 'all',
        activeFocus: null,
        deskTimeFilter: 'all',
        vitalityFilter: 'all',
        onSelectItem: open,
        onStartFocus: startFocus,
      } as unknown as ComponentProps<typeof DeskView>)}
    />
  ).container;
const river = () =>
  render(
    <RiverView
      {...({
        items: [item],
        sessions: [],
        workspaces,
        onSelectItem: open,
        onUpdateItem: vi.fn(),
      } as unknown as ComponentProps<typeof RiverView>)}
    />
  ).container;

it.each([
  ['TO27 Desk', desk, '.desk-card'],
  ['TO30 River', river, '.kanban-card'],
])('%s: a card opens with Enter', (_, view, selector) => {
  const card = view().querySelector<HTMLElement>(selector)!;
  card.focus();
  fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
  expect(open).toHaveBeenCalledWith(item.id);
});

it('TO27 the timer button of a Desk card does not open the todo', () => {
  desk();
  fireEvent.click(screen.getByText('▶ 25m'));
  expect(startFocus).toHaveBeenCalledWith(item.id);
  expect(open).not.toHaveBeenCalled();
});

it('TO27 Tab to a card outside moves the Desk and not its frame', () => {
  const frame = desk().querySelector<HTMLElement>('.desk-viewport')!;
  const world = frame.querySelector<HTMLElement>('.desk-world')!;
  const before = world.style.transform;
  frame.scrollLeft = 60;
  fireEvent.scroll(frame);
  expect(frame.scrollLeft).toBe(0);
  expect(world.style.transform).not.toBe(before);
});
