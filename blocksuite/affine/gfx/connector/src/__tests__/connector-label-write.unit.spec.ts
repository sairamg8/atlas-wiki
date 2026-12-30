import { ConnectorElementModel, ConnectorMode } from '@blocksuite/affine-model';
import { expect, test } from 'vitest';

import { ConnectorPathGenerator } from '../connector-manager';

test('the label is written only when it moves', () => {
  let label: number[] = [0, 0, 20, 10];
  let writes = 0;
  const values: Record<string, unknown> = {
    mode: ConnectorMode.Straight,
    source: { position: [0, 0] },
    target: { position: [100, 0] },
    xywh: '[0,0,0,0]',
    path: [],
    updatingPath: false,
    labelOffset: { distance: 0.5 },
    hasLabel: () => true,
    getPointByOffsetDistance: () => [
      (values.target as { position: number[] }).position[0] / 2,
      0,
    ],
  };
  const connector = Object.create(
    ConnectorElementModel.prototype,
    Object.fromEntries(
      Object.keys(values).map(key => [
        key,
        { get: () => values[key], set: value => (values[key] = value) },
      ])
    )
  );
  Object.defineProperty(connector, 'labelXYWH', {
    get: () => label,
    set: (value: number[]) => {
      label = value;
      writes++;
    },
  });
  const update = () => ConnectorPathGenerator.updatePath(connector, null);

  update();
  expect(label).toEqual([40, -5, 20, 10]);
  update(); // a canvas is opened, a step is done again, another device sends its change
  expect(writes).toBe(1);

  values.target = { position: [200, 0] };
  update();
  expect(label).toEqual([90, -5, 20, 10]);
  expect(writes).toBe(2);
});
