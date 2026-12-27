import test from "node:test";
import assert from "node:assert/strict";
import {
  buildImportedSnapshot,
  buildResetSnapshot,
  createBlankSnapshot,
  createInitialSnapshot,
  mergeSnapshots3Way,
  sanitizeSnapshot,
} from "../src/index.ts";

test("sanitizeSnapshot repairs missing arrays, invalid sceneJson, non-positive estimates, and orphaned activeFocus", () => {
  const defaults = createBlankSnapshot(9999);
  const repaired = sanitizeSnapshot(
    {
      workspaces: [{ id: "ws_1", name: "Personal" }],
      items: [
        { id: "it_1", key: "", title: "   ", estimatedMin: -5, loggedMin: -10 },
        { id: "it_del", key: "TES-2", title: "Deleted", deletedAt: 1234 }
      ],
      whiteboards: [{ id: "wb_1", name: "Broken", sceneJson: "{not-json" }],
      activeFocus: { itemId: "it_del", workspaceId: "ws_1", running: true }
    },
    9999
  );

  assert.equal(repaired.items.length, 2);
  assert.equal(repaired.items[0]?.key, "TES-1");
  assert.equal(repaired.items[0]?.title, "Untitled");
  assert.equal(repaired.items[0]?.estimatedMin, 1);
  assert.equal(repaired.items[0]?.loggedMin, 0);
  assert.deepEqual(repaired.items[0]?.tags, []);
  assert.deepEqual(repaired.items[0]?.attachments, []);
  assert.deepEqual(repaired.sessions, []);
  assert.deepEqual(repaired.boardTabs, defaults.boardTabs);
  assert.deepEqual(repaired.deskTabs, defaults.deskTabs);
  assert.equal(repaired.whiteboards[0]?.sceneJson, "");
  assert.equal(repaired.activeFocus, null);
});

test("sanitizeSnapshot strips NaN activeFocusUpdatedAt and lastResumedAt", () => {
  const base = createInitialSnapshot(1000);
  const sanitized = sanitizeSnapshot({
    ...base,
    activeFocusUpdatedAt: Number.NaN,
    activeFocus: {
      itemId: base.items[0]!.id,
      workspaceId: base.items[0]!.workspaceId,
      running: true,
      lastResumedAt: Number.NaN
    }
  }, 5000);
  assert.equal(sanitized.activeFocusUpdatedAt, undefined);
  assert.equal(sanitized.activeFocus?.lastResumedAt, null);
});

test("buildResetSnapshot tombstones prior focus sessions so cloud sync does not resurrect them", () => {
  const base = createInitialSnapshot(1000);
  const seed = createInitialSnapshot(2000);
  const customSession = {
    id: "sess_custom_1",
    itemId: base.items[0]!.id,
    itemKey: base.items[0]!.key,
    itemTitle: base.items[0]!.title,
    workspaceId: base.items[0]!.workspaceId,
    startTime: 1100,
    endTime: 1600,
    plannedMinutes: 25,
    actualMinutes: 25,
    interruptions: [],
    fqs: 95,
    completed: true,
    updatedAt: 1600
  };
  const current = { ...base, sessions: [...base.sessions, customSession] };
  const reset = buildResetSnapshot(seed, current, base, 5000);
  const tombstoned = reset.sessions.find((s) => s.id === "sess_custom_1");
  assert.ok(tombstoned);
  assert.equal(tombstoned.deletedAt, 5000);
});

test("default createInitialSnapshot uses historical epoch timestamps so fresh installs never clobber older cloud edits", () => {
  const freshInstall = createInitialSnapshot();
  const priorCloudEditTs = new Date(2026, 0, 15, 12, 0, 0).getTime();
  assert.ok(freshInstall.updatedAt < priorCloudEditTs);
  assert.ok(freshInstall.items.every((it) => it.updatedAt < priorCloudEditTs));
  assert.ok(freshInstall.whiteboards.every((wb) => wb.updatedAt < priorCloudEditTs));
});

test("buildImportedSnapshot stamps older backup entities with now so cloud sync does not overwrite restored backup", () => {
  const oldBackup = createInitialSnapshot(1_000);
  oldBackup.items[0] = { ...oldBackup.items[0]!, title: "Restored Backup Title", updatedAt: 1_000 };
  const newerCloud = createInitialSnapshot(5_000);
  newerCloud.items[0] = { ...newerCloud.items[0]!, title: "Newer Cloud Title", updatedAt: 5_000 };
  newerCloud.items.push({ ...newerCloud.items[0]!, id: "cloud-extra", key: "TES-99", title: "Extra Cloud", updatedAt: 5_000 });

  const imported = buildImportedSnapshot(oldBackup, newerCloud, newerCloud, 10_000);
  const merged = mergeSnapshots3Way(null, imported, newerCloud, "auto");
  const restored = merged.merged.items.find((i) => i.id === oldBackup.items[0]!.id);
  const extra = merged.merged.items.find((i) => i.id === "cloud-extra");
  assert.equal(restored?.title, "Restored Backup Title");
  assert.ok(extra?.deletedAt);
});
