/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, test, vi } from 'vitest';

vi.mock('@affine/component', () => ({
  MenuItem: ({ children }: { children: ReactNode }) => (
    <button>{children}</button>
  ),
  MenuSeparator: () => null,
}));
vi.mock('@affine/core/modules/workspace-property', () => ({
  WorkspacePropertyService: class {},
}));
vi.mock('@toeverything/infra', () => ({
  useService: () => ({}),
  useLiveData: () => [],
}));
vi.mock('@affine/i18n', () => ({
  useI18n: () =>
    new Proxy({}, { get: (_, key) => (text?: string) => text ?? String(key) }),
}));
vi.mock('../../workspace-property-types', () => ({
  WorkspacePropertyTypes: {
    text: { name: 'Text', icon: () => null },
    unknown: { name: 'Unknown', icon: () => null },
  },
  isSupportedWorkspacePropertyType: (type: string) => type !== 'unknown',
}));

import { CreatePropertyMenuItems } from './create-doc-property';

test('offers only the kinds of properties that can be added', () => {
  render(<CreatePropertyMenuItems />);
  expect(screen.getAllByRole('button').map(b => b.textContent)).toEqual([
    'Text',
  ]);
});
