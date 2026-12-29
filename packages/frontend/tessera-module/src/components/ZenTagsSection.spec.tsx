// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { TesseraItem } from '@tessera/core';
import { createRef } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { ZenTagsSection } from './ZenTagsSection';

afterEach(cleanup);

it.each([
  ['Gar', 'garden'],
  ['', 'garden'],
  ['home', 'home,garden'],
])('TO17 "%s" typed, then #garden picked: adds %s', (typed, added) => {
  const addTag = vi.fn();
  render(
    <ZenTagsSection
      draft={{ tags: [] as string[] } as TesseraItem}
      patchDraft={vi.fn()}
      tagInput={typed}
      setTagInput={vi.fn()}
      tagInputRef={createRef()}
      suggestedTags={['garden']}
      addTag={addTag}
    />
  );
  const input = screen.getByPlaceholderText('Type tag name…');
  input.focus();
  const pick = screen.getByText('+ #garden');
  // As in a browser: the press takes the focus unless the button refuses it.
  if (fireEvent.mouseDown(pick)) input.blur();
  fireEvent.click(pick);
  expect(addTag.mock.calls).toEqual([[added]]);
});
