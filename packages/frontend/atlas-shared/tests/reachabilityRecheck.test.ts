import test from "node:test";
import assert from "node:assert/strict";
import { ReachabilityMonitor } from "../src/index.ts";
import {
  DEFAULT_RECHECK_BASE_MS,
  DEFAULT_RECHECK_MAX_MS,
  OfflineRecheckLoop,
  offlineRecheckDelay,
} from "../src/sync/reachabilityRecheck.ts";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Polls `cond` every 5 ms; fails after `ms`. */
async function until(cond: () => boolean, ms = 1_000) {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error("condition not met in time");
    await wait(5);
  }
}

test("offlineRecheckDelay doubles from the base and stops at the cap", () => {
  const delays = [0, 1, 2, 3, 4, 20].map((n) =>
    offlineRecheckDelay(n, DEFAULT_RECHECK_BASE_MS, DEFAULT_RECHECK_MAX_MS)
  );
  assert.deepEqual(delays, [2_000, 4_000, 8_000, 15_000, 15_000, 15_000]);
});

test("an OS online signal restarts the re-check cadence at its base delay", async () => {
  // Emulator measurement: after a 3 min outage the re-check had backed off to
  // its cap, the probe fired by `online` failed while the network settled,
  // and the next check came ~30 s later. `online` must restart at baseMs.
  const g = globalThis as unknown as { window?: EventTarget };
  const hadWindow = "window" in g;
  const prevWindow = g.window;
  g.window = new EventTarget();
  let up = false;
  let probes = 0;
  const reach = new ReachabilityMonitor({
    probeFn: async () => {
      probes += 1;
      return up;
    },
    offlineRecheck: { baseMs: 10, maxMs: 5_000 },
  });
  try {
    await reach.refresh({ probe: true, force: true });
    // Let the loop back off well past baseMs (10, 20, 40, 80 ms ...).
    await until(() => probes >= 6, 3_000);
    up = true;
    g.window.dispatchEvent(new Event("online"));
    await until(() => reach.getStatus().online, 500);
    // Network back but the first probe fails: next check is baseMs away.
    up = false;
    await reach.refresh({ probe: true, force: true });
    for (let i = 0; i < 6; i++) await reach.refresh({ probe: true, force: true });
    const before = probes;
    up = true;
    g.window.dispatchEvent(new Event("atlasnetworkonline"));
    await until(() => reach.getStatus().online, 200);
    assert.ok(probes > before);
  } finally {
    reach.destroy();
    if (hadWindow) g.window = prevWindow;
    else delete g.window;
  }
});

test("a failed probe right after `online` is retried within baseMs", async () => {
  const g = globalThis as unknown as { window?: EventTarget };
  const hadWindow = "window" in g;
  const prevWindow = g.window;
  g.window = new EventTarget();
  let answers: boolean[] = [];
  const reach = new ReachabilityMonitor({
    probeFn: async () => answers.shift() ?? false,
    offlineRecheck: { baseMs: 20, maxMs: 60_000 },
  });
  try {
    await reach.refresh({ probe: true, force: true });
    // Let the loop back off: checks at 20, 60, 140, 300, 620, 1260 ms; the
    // next one would be ~1.3 s away without the reset.
    await wait(1_300);
    answers = [false, true]; // `online` probe fails, the next one succeeds
    const t = Date.now();
    g.window.dispatchEvent(new Event("online"));
    await until(() => reach.getStatus().online, 1_000);
    assert.ok(Date.now() - t < 500, `recovered after ${Date.now() - t} ms`);
  } finally {
    reach.destroy();
    if (hadWindow) g.window = prevWindow;
    else delete g.window;
  }
});

test("ReachabilityMonitor comes back online by itself after a failed probe (no OS online event)", async () => {
  // Network down for the first three probes, then back. Nothing fires
  // `online`: only the re-check loop can notice the recovery.
  let probes = 0;
  const reach = new ReachabilityMonitor({
    probeFn: async () => ++probes > 3,
    offlineRecheck: { baseMs: 5, maxMs: 20 },
  });
  const seen: boolean[] = [];
  reach.subscribe((st) => {
    if (seen.at(-1) !== st.online) seen.push(st.online);
  });
  try {
    // Two network failures in a row = offline (the sync's hysteresis).
    reach.noteNetworkFailure();
    reach.noteNetworkFailure();
    assert.equal(reach.getStatus().online, false);

    await until(() => reach.getStatus().online);
    assert.ok(probes >= 4, `expected re-probes until success, got ${probes}`);
    assert.deepEqual(seen.filter((v, i) => i === 0 || v !== seen[i - 1]).slice(-2), [false, true]);
  } finally {
    reach.destroy();
  }
});

test("ReachabilityMonitor re-check ignores the probe cooldown while offline", async () => {
  let probes = 0;
  const reach = new ReachabilityMonitor({
    // A long cooldown used to block every later probe for 10 s.
    probeCooldownMs: 60_000,
    probeFn: async () => ++probes > 1,
    offlineRecheck: { baseMs: 5, maxMs: 10 },
  });
  try {
    await reach.refresh({ probe: true, force: true });
    assert.equal(reach.getStatus().online, false);
    await until(() => reach.getStatus().online);
    assert.equal(probes, 2);
  } finally {
    reach.destroy();
  }
});

test("ReachabilityMonitor schedules no re-checks while online", async () => {
  let probes = 0;
  const reach = new ReachabilityMonitor({
    probeFn: async () => {
      probes += 1;
      return true;
    },
    offlineRecheck: { baseMs: 5, maxMs: 5 },
  });
  try {
    await wait(40);
    assert.equal(probes, 0);
  } finally {
    reach.destroy();
  }
});

test("ReachabilityMonitor.destroy stops the offline re-check loop", async () => {
  let probes = 0;
  const reach = new ReachabilityMonitor({
    probeFn: async () => {
      probes += 1;
      return false;
    },
    offlineRecheck: { baseMs: 5, maxMs: 5 },
  });
  await reach.refresh({ probe: true, force: true });
  await until(() => probes >= 3);
  reach.destroy();
  const after = probes;
  await wait(40);
  assert.equal(probes, after);
});

test("OfflineRecheckLoop keeps one check at a time and backs off while it fails", async () => {
  const startedAt: number[] = [];
  const t0 = Date.now();
  let release: (() => void) | null = null;
  const loop = new OfflineRecheckLoop(
    () => {
      startedAt.push(Date.now() - t0);
      return new Promise<boolean>((resolve) => {
        release = () => resolve(false);
      });
    },
    { baseMs: 10, maxMs: 40 }
  );
  loop.ensure();
  await until(() => startedAt.length === 1);
  // A check is in flight: further ensure() calls must not stack timers.
  loop.ensure();
  loop.ensure();
  assert.equal(loop.active, false);
  release!();
  await until(() => startedAt.length === 2);
  assert.ok(startedAt[1] - startedAt[0] >= 18, `second wait should double, got ${startedAt}`);
  loop.stop();
  release!();
  await wait(60);
  assert.equal(startedAt.length, 2);
});

test("OfflineRecheckLoop.reset starts the next outage at the base delay", async () => {
  let checks = 0;
  const loop = new OfflineRecheckLoop(async () => {
    checks += 1;
    return false;
  }, { baseMs: 5, maxMs: 1_000 });
  loop.ensure();
  await until(() => checks >= 3);
  loop.reset();
  const before = checks;
  const t = Date.now();
  loop.ensure();
  await until(() => checks > before);
  assert.ok(Date.now() - t < 200, "after reset the first re-check uses baseMs again");
  loop.stop();
});
