// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';

import {
  onSilencedInOtherTab,
  playInOneTab,
  ringInOneTab,
  silenceOtherTabs,
} from './alarmTabs';

afterEach(() => vi.unstubAllGlobals());

/** What the browser shares between tabs: one holder at a time. */
function stubLocks() {
  let held = false;
  const request = async (
    _name: string,
    _options: object,
    run: (lock: object | null) => Promise<void>
  ) => {
    if (held) return run(null);
    held = true;
    await run({});
    held = false;
  };
  vi.stubGlobal('navigator', { locks: { request } });
}

/** A Todos tab whose focus time can be up. */
function openTab() {
  const listeners = new Set<(state: never) => void>();
  const tab = { ringing: false, shown: false };
  const set = (ringing: boolean) => {
    tab.ringing = ringing;
    listeners.forEach(tell => tell({ ringing } as never));
  };
  const engine = {
    subscribeAlarmState(listener: (state: never) => void) {
      listeners.add(listener);
      listener({ ringing: tab.ringing } as never);
      return () => listeners.delete(listener);
    },
  };
  const timeUp = () =>
    ringInOneTab(
      engine as never,
      () => set(true),
      () => (tab.shown = true)
    );
  return { tab, timeUp, stop: () => set(false) };
}

it('rings in one tab and only shows the alarm in the other', () => {
  stubLocks();
  const [first, second] = [openTab(), openTab()];
  first.timeUp();
  second.timeUp();
  expect(first.tab).toEqual({ ringing: true, shown: false });
  expect(second.tab).toEqual({ ringing: false, shown: true });
});

it('rings again for the next focus, in any tab', async () => {
  stubLocks();
  const [first, second] = [openTab(), openTab()];
  first.timeUp();
  first.stop();
  await new Promise(resolve => setTimeout(resolve));
  second.timeUp();
  expect(second.tab).toEqual({ ringing: true, shown: false });
});

it('plays a short tone in one tab, also when the other is late', () => {
  stubLocks();
  const [first, second] = [vi.fn(), vi.fn()];
  playInOneTab('break', first);
  playInOneTab('break', second);
  expect(first).toHaveBeenCalledTimes(1);
  expect(second).not.toHaveBeenCalled();
});

it('silences the tab that rings from another one', async () => {
  const silenced = vi.fn();
  const close = onSilencedInOtherTab(silenced);
  silenceOtherTabs();
  await vi.waitFor(() => expect(silenced).toHaveBeenCalledTimes(1));
  close();
});

it.each([0, 1])(
  'TO40 either tab can silence both, from tab %i',
  async index => {
    stubLocks();
    const tabs = [openTab(), openTab()];
    const stop = tabs.map(({ tab, stop }) => () => {
      stop();
      tab.shown = false;
    });
    const close = stop.map(onSilencedInOtherTab);
    try {
      tabs.forEach(t => t.timeUp());
      expect(tabs.filter(t => t.tab.ringing)).toHaveLength(1);
      expect(tabs.filter(t => t.tab.shown)).toHaveLength(1);
      const silence = stop[index];
      if (!silence) throw new Error('Missing alarm tab');
      silence();
      silenceOtherTabs();
      await vi.waitFor(() => {
        for (const { tab } of tabs) {
          expect(tab).toEqual({ ringing: false, shown: false });
        }
      });
    } finally {
      close.forEach(unsubscribe => unsubscribe());
    }
  }
);
