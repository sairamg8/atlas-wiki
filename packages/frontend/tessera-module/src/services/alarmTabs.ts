import type { AlarmStateSnapshot } from './audioBase';

/** Every open Todos tab sees that the focus time is up. One rings, and the silence button of each stops it. */
const NAME = 'tessera-focus-alarm';

/** Calls `ring` in one of the tabs, and `show` in the others while that one rings. */
export function ringInOneTab(
  engine: {
    subscribeAlarmState(
      listener: (state: AlarmStateSnapshot) => void
    ): () => void;
  },
  ring: () => void,
  show: () => void
) {
  if (!navigator.locks) {
    ring();
    return;
  }
  void navigator.locks.request(NAME, { ifAvailable: true }, async lock => {
    if (!lock) {
      show();
      return;
    }
    ring();
    let unsubscribe = () => {};
    await new Promise<void>(resolve => {
      unsubscribe = engine.subscribeAlarmState(state => {
        if (!state.ringing) resolve();
      });
    });
    unsubscribe();
  });
}

export function silenceOtherTabs() {
  const channel = new BroadcastChannel(NAME);
  channel.postMessage('silence');
  channel.close();
}

/**
 * A tone that ends by itself, for something every open Todos tab notices. The others get there a
 * little later, a hidden one up to a minute, so the first one keeps the lock that long.
 */
export function playInOneTab(what: string, play: () => void) {
  if (!navigator.locks) {
    play();
    return;
  }
  void navigator.locks.request(
    `tessera-tone-${what}`,
    { ifAvailable: true },
    async lock => {
      if (!lock) return;
      play();
      await new Promise(resolve => setTimeout(resolve, 65_000));
    }
  );
}

/** Returns a function that ends the listening. */
export function onSilencedInOtherTab(silence: () => void): () => void {
  const channel = new BroadcastChannel(NAME);
  channel.onmessage = silence;
  return () => channel.close();
}
