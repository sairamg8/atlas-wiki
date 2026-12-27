import test from "node:test";
import assert from "node:assert/strict";
import {
  buildResetSnapshot,
  canonicalItemContent,
  createBlankSnapshot,
  createInitialSnapshot,
  isSnapshotEquivalent,
  mergeItems3Way,
  mergeItemsWithConflicts,
  mergeSnapshots3Way,
} from "../src/index.ts";

test("mergeItemsWithConflicts preserves local in prompt mode until resolved and forks in copy mode", () => {
  const now = 1_700_000_000_000;
  const local = createInitialSnapshot(now).items.slice(0, 1);
  const remote = structuredClone(local);
  remote[0]!.title = "Android offline edit";
  remote[0]!.tags = ["android"];
  remote[0]!.updatedAt = now + 2000;

  const promptRes = mergeItemsWithConflicts(local, remote, "prompt");
  assert.equal(promptRes.conflicts.length, 1);
  assert.equal(promptRes.items[0]!.title, local[0]!.title);
  assert.ok(promptRes.items[0]!.tags.includes("android"));
  assert.ok(promptRes.items[0]!.tags.includes("architecture"));

  const copyRes = mergeItemsWithConflicts(local, remote, "copy");
  assert.equal(copyRes.conflicts.length, 0);
  assert.equal(copyRes.items.length, 2);
  assert.ok(copyRes.items.some((i) => i.tags.includes("conflict-copy")));
});

test("3-way merge eliminates false conflicts, auto-resolves bidirectional edits, and resets demo cleanly", () => {
  const now = 1_700_000_000_000;
  const base = createInitialSnapshot(now);
  const remote = structuredClone(base);
  const local = structuredClone(base);

  // Rapid single-device status changes on local while remote still matches base -> 0 conflicts
  local.items[0]!.status = "inprogress";
  local.items[0]!.updatedAt = now + 1000;
  local.items[0]!.status = "done";
  local.items[0]!.updatedAt = now + 2000;

  const rapidRes = mergeSnapshots3Way(base, local, remote, "auto");
  assert.equal(rapidRes.conflicts.length, 0);
  assert.equal(rapidRes.merged.items.find((i) => i.id === local.items[0]!.id)?.status, "done");

  // Bidirectional orthogonal edits: local edits status, remote edits title on same item -> auto-merges with 0 conflicts
  remote.items[0]!.title = "Updated Title on Android";
  remote.items[0]!.updatedAt = now + 3000;
  const orthoRes = mergeSnapshots3Way(base, local, remote, "auto");
  assert.equal(orthoRes.conflicts.length, 0);
  const mergedItem0 = orthoRes.merged.items.find((i) => i.id === local.items[0]!.id);
  assert.equal(mergedItem0?.status, "done");
  assert.equal(mergedItem0?.title, "Updated Title on Android");

  // Same-field collision in default "auto" mode resolves cleanly via LWW without blocking modal
  local.items[0]!.title = "Local Title Edit";
  local.items[0]!.updatedAt = now + 4000;
  const autoCollision = mergeSnapshots3Way(base, local, remote, "auto");
  assert.equal(autoCollision.conflicts.length, 0);
  assert.equal(autoCollision.merged.items.find((i) => i.id === local.items[0]!.id)?.title, "Local Title Edit");
  assert.ok(autoCollision.stats.autoResolved >= 1);

  // Explicit "prompt" mode emits SyncConflict for manual modal
  const promptCollision = mergeSnapshots3Way(base, local, remote, "prompt");
  assert.equal(promptCollision.conflicts.length, 1);

  // Demo reset tombstones custom items and overwrites older remote edits with 0 conflicts
  const extraItem = { ...structuredClone(local.items[0]!), id: "custom_extra_1", key: "TES-99", updatedAt: now + 5000 };
  const dirtyRemote = structuredClone(local);
  dirtyRemote.items.push(extraItem);
  const resetSnap = buildResetSnapshot(createInitialSnapshot(now + 10_000), dirtyRemote, dirtyRemote, now + 10_000);
  const afterResetMerge = mergeSnapshots3Way(null, resetSnap, dirtyRemote, "auto");
  assert.equal(afterResetMerge.conflicts.length, 0);
  assert.equal(afterResetMerge.merged.items.find((i) => i.id === "custom_extra_1")?.deletedAt, now + 10_000);

  assert.equal(isSnapshotEquivalent(base, structuredClone(base)), true);
  const renamedWs = structuredClone(base);
  renamedWs.workspaces[0]!.name = "Renamed";
  assert.equal(isSnapshotEquivalent(base, renamedWs), false);

  // Blank factory reset tombstones all demo/custom items & boards and stays blank after cloud merge
  const blankReset = buildResetSnapshot(createBlankSnapshot(now + 20_000), dirtyRemote, dirtyRemote, now + 20_000);
  const afterBlankMerge = mergeSnapshots3Way(null, blankReset, dirtyRemote, "auto");
  assert.equal(afterBlankMerge.conflicts.length, 0);
  assert.equal(afterBlankMerge.merged.items.filter((i) => !i.deletedAt).length, 0);
  assert.equal(afterBlankMerge.merged.whiteboards.filter((b) => !b.deletedAt).length, 0);
  assert.equal(afterBlankMerge.merged.workspaces.filter((w) => !w.deletedAt).length, 1);
});

test("canonicalItemContent detects attachment dataUrl replacement and copy policy deduplicates keys", () => {
  const baseSnap = createInitialSnapshot(1_000_000);
  const item = {
    ...baseSnap.items[0]!,
    attachments: [{ id: "att1", name: "spec.png", size: 12, type: "image/png", dataUrl: "data:image/png;base64,AAAA" }]
  };
  const replaced = {
    ...item,
    attachments: [{ id: "att1", name: "spec.png", size: 12, type: "image/png", dataUrl: "data:image/png;base64,BBBB" }]
  };
  assert.notEqual(canonicalItemContent(item), canonicalItemContent(replaced));

  // Existing -COPY key in local should force -COPY-2 on a second conflict
  const baseItem = { ...baseSnap.items[0]!, key: "TES-1", title: "Base", updatedAt: 1000 };
  const existingCopy = { ...baseSnap.items[1]!, key: "TES-1-COPY", title: "Older Copy", updatedAt: 1000 };
  const localItem = { ...baseItem, title: "Local Edit", updatedAt: 2000 };
  const remoteItem = { ...baseItem, title: "Remote Edit", updatedAt: 3000 };

  const res = mergeItems3Way([baseItem, existingCopy], [localItem, existingCopy], [remoteItem, existingCopy], "copy");
  const copyKeys = res.items.filter((i) => i.title.includes("(Conflict Copy)")).map((i) => i.key);
  assert.deepEqual(copyKeys, ["TES-1-COPY-2"]);
});

test("mergeItems3Way preserves tag deletions against non-conflicting remote edits", () => {
  const base = createInitialSnapshot(1000);
  const item = { ...base.items[0]!, tags: ["urgent", "design"], updatedAt: 1000 };
  const local = { ...item, tags: ["design"], updatedAt: 2000 };
  const remote = { ...item, title: "Updated Title", updatedAt: 1500 };

  const { items, conflicts } = mergeItems3Way([item], [local], [remote], "prompt");
  assert.equal(conflicts.length, 0);
  assert.deepEqual(items[0]!.tags, ["design"]);
  assert.equal(items[0]!.title, "Updated Title");
});

test("canonicalItemContent detects same-length middle attachment dataUrl changes", () => {
  const base = createInitialSnapshot(1000);
  const prefix = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg";
  const suffix = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
  const a = {
    ...base.items[0]!,
    attachments: [{ id: "att1", name: "a.png", size: 100, type: "image/png", dataUrl: `${prefix}1111${suffix}` }]
  };
  const b = {
    ...base.items[0]!,
    attachments: [{ id: "att1", name: "a.png", size: 100, type: "image/png", dataUrl: `${prefix}2222${suffix}` }]
  };
  assert.notEqual(canonicalItemContent(a), canonicalItemContent(b));
});

test("mergeItems3Way respects prompt and copy policies on delete-vs-edit collisions and fast-forwards uncontested deletes", () => {
  const base = createInitialSnapshot(1_000).items[0]!;
  const localEdited = { ...base, title: "Edited Locally", updatedAt: 2_000 };
  const remoteDeleted = { ...base, deletedAt: 3_000, updatedAt: 3_000 };

  const promptRes = mergeItems3Way([base], [localEdited], [remoteDeleted], "prompt");
  assert.equal(promptRes.conflicts.length, 1);
  assert.equal(promptRes.items[0]?.title, "Edited Locally");
  assert.equal(promptRes.items[0]?.deletedAt, undefined);

  const copyRes = mergeItems3Way([base], [localEdited], [remoteDeleted], "copy");
  assert.equal(copyRes.conflicts.length, 0);
  assert.equal(copyRes.items.length, 2);
  assert.ok(copyRes.items.some((i) => i.id === base.id && Boolean(i.deletedAt)));
  assert.ok(copyRes.items.some((i) => i.title.includes("(Conflict Copy)") && !i.deletedAt));

  // Uncontested deletion fast-forwards cleanly without raising conflict
  const fastForwardRes = mergeItems3Way([base], [base], [remoteDeleted], "prompt");
  assert.equal(fastForwardRes.conflicts.length, 0);
  assert.equal(fastForwardRes.items[0]?.deletedAt, 3_000);
});
