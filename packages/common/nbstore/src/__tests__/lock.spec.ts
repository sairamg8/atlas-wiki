import { expect, test } from 'vitest';

import { SingletonLocker } from '../storage/lock';

const tick = () => Promise.resolve();

test('everyone gets the lock, one after the other, in order', async () => {
  // How long after the first one each asks makes a difference.
  for (let gap = 0; gap < 8; gap++) {
    const locker = new SingletonLocker();
    const order: number[] = [];
    let inside = 0;
    const use = async (id: number) => {
      for (let i = 0; i < id * gap; i++) await tick();
      await using _lock = await locker.lock('blob', 'picture');
      expect(++inside).toBe(1);
      for (let i = 0; i < 3; i++) await tick();
      order.push(id);
      inside--;
    };
    const all = Promise.all([0, 1, 2, 3, 4, 5].map(use));
    const end = await Promise.race([
      all.then(() => 'all done'),
      new Promise(resolve => setTimeout(resolve, 200, `stuck after ${order}`)),
    ]);
    expect(end).toBe('all done');
    expect(order).toEqual([0, 1, 2, 3, 4, 5]);
  }
});

test('letting go twice does not let go for the next one', async () => {
  const locker = new SingletonLocker();
  const first = await locker.lock('blob', 'picture');
  const second = locker.lock('blob', 'picture');
  await first[Symbol.asyncDispose]();
  await second;
  await first[Symbol.asyncDispose]();
  let third = false;
  void locker.lock('blob', 'picture').then(() => (third = true));
  await new Promise(resolve => setTimeout(resolve, 10));
  expect(third).toBe(false);
});
