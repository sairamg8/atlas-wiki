import test from "node:test";
import assert from "node:assert/strict";
import {
  createActiveFocus,
  createBlankSnapshot,
  createInitialSnapshot,
  mergeSnapshots,
  mergeSnapshots3Way,
} from "../src/index.ts";

test("mergeSnapshots merges boardTabs/deskTabs and preserves deletedAt tombstones", () => {
  const now = 1_700_000_000_000;
  const local = createInitialSnapshot(now);
  const remote = structuredClone(local);

  remote.items[0]!.title = "Updated from Android";
  remote.items[0]!.updatedAt = now + 5000;
  remote.items[1]!.deletedAt = now + 4000;
  remote.items[1]!.updatedAt = now + 4000;
  remote.boardTabs!.push({
    id: "btab_remote",
    label: "Mobile Triage",
    field: "status",
    locked: false,
    columns: [{ key: "todo", label: "To Do", color: "var(--spark)" }],
    updatedAt: now + 3000
  });

  const merged = mergeSnapshots(local, remote, "lww");
  const item0 = merged.items.find((i) => i.id === local.items[0]!.id);
  const item1 = merged.items.find((i) => i.id === local.items[1]!.id);

  assert.equal(item0?.title, "Updated from Android");
  assert.equal(item1?.deletedAt, now + 4000);
  assert.ok(merged.boardTabs?.some((t) => t.id === "btab_remote"));
});

test("mergeSnapshots syncs newer activeFocus across devices", () => {
  const now = 1_700_000_000_000;
  const local = createInitialSnapshot(now);
  const remote = structuredClone(local);
  const focus = createActiveFocus(remote.items[0]!, now + 10_000, "android");
  remote.activeFocus = focus;
  remote.activeFocusUpdatedAt = now + 10_000;
  local.activeFocus = null;
  local.activeFocusUpdatedAt = now;

  const merged = mergeSnapshots(local, remote, "lww");
  assert.equal(merged.activeFocus?.itemId, remote.items[0]!.id);
  assert.equal(merged.activeFocus?.deviceId, "android");
});

test("mergeSnapshots3Way respects newer cleared activeFocus and nullifies focus on tombstoned items", () => {
  const base = createInitialSnapshot(1000);
  const item = base.items[0]!;
  const remoteFocus = createActiveFocus(item, 1500, "android");
  const baseWithFocus = { ...base, activeFocus: remoteFocus, activeFocusUpdatedAt: 1500, updatedAt: 1500 };
  const localStopped = { ...base, activeFocus: null, activeFocusUpdatedAt: 2000, updatedAt: 2000 };
  const remoteRunning = { ...base, activeFocus: remoteFocus, activeFocusUpdatedAt: 1500, updatedAt: 1500 };

  const resStopped = mergeSnapshots3Way(baseWithFocus, localStopped, remoteRunning, "auto");
  assert.equal(resStopped.merged.activeFocus, null);
  assert.equal(resStopped.merged.activeFocusUpdatedAt, 2000);

  // Idle device that never saw remoteFocus must NOT overwrite it with null even with clock skew
  const resIdleClockSkew = mergeSnapshots3Way(base, localStopped, remoteRunning, "auto");
  assert.equal(resIdleClockSkew.merged.activeFocus?.itemId, item.id);
  assert.equal(resIdleClockSkew.merged.activeFocus?.running, true);

  const localDeletedItem = {
    ...base,
    items: base.items.map((it, idx) => (idx === 0 ? { ...it, deletedAt: 2500, updatedAt: 2500 } : it)),
    activeFocus: null,
    activeFocusUpdatedAt: 1000,
    updatedAt: 2500
  };
  const remoteLaterFocus = { ...base, activeFocus: remoteFocus, activeFocusUpdatedAt: 2600, updatedAt: 2600 };
  const resTombstoned = mergeSnapshots3Way(base, localDeletedItem, remoteLaterFocus, "auto");
  assert.equal(resTombstoned.merged.activeFocus, null);
});

test("mergeSnapshots3Way deduplicates concurrent offline TES-# keys and merges whiteboard elements by ID", () => {
  const base = createBlankSnapshot(1_000);
  const templateItem = createInitialSnapshot(1_000).items[0]!;
  const localItem = {
    ...templateItem,
    id: "local-item-1",
    key: "TES-10",
    title: "Created on Phone Offline",
    createdAt: 2_000,
    updatedAt: 2_000
  };
  const remoteItem = {
    ...templateItem,
    id: "remote-item-2",
    key: "TES-10",
    title: "Created on Desktop Offline",
    createdAt: 3_000,
    updatedAt: 3_000
  };

  const localWb = {
    id: "wb-1",
    workspaceId: base.workspaces[0]!.id,
    taskId: "remote-item-2",
    taskKey: "TES-10",
    name: "Architecture",
    sceneJson: JSON.stringify({
      elements: [{ id: "el-a", version: 1, updated: 2_000 }],
      files: { f1: { id: "f1" } }
    }),
    updatedAt: 2_000
  };
  const remoteWb = {
    id: "wb-1",
    workspaceId: base.workspaces[0]!.id,
    taskId: "remote-item-2",
    taskKey: "TES-10",
    name: "Architecture",
    sceneJson: JSON.stringify({
      elements: [
        { id: "el-a", version: 2, updated: 3_000 },
        { id: "el-b", version: 1, updated: 3_000 }
      ],
      files: { f2: { id: "f2" } }
    }),
    updatedAt: 2_500
  };

  const res = mergeSnapshots3Way(
    base,
    { ...base, items: [localItem], whiteboards: [localWb] },
    { ...base, items: [remoteItem], whiteboards: [remoteWb] },
    "auto"
  );

  const mergedLocal = res.merged.items.find((i) => i.id === "local-item-1");
  const mergedRemote = res.merged.items.find((i) => i.id === "remote-item-2");
  assert.equal(mergedLocal?.key, "TES-10");
  assert.equal(mergedRemote?.key, "TES-11");

  const mergedWb = res.merged.whiteboards.find((w) => w.id === "wb-1");
  assert.equal(mergedWb?.taskKey, "TES-11");
  const parsedScene = JSON.parse(mergedWb?.sceneJson || "{}") as {
    elements: Array<{ id: string; version: number }>;
    files: Record<string, unknown>;
  };
  assert.equal(parsedScene.elements.length, 2);
  assert.equal(parsedScene.elements.find((e) => e.id === "el-a")?.version, 2);
  assert.ok(parsedScene.files.f1 && parsedScene.files.f2);
});
