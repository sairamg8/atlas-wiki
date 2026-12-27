import type { TesseraSnapshot, Workspace } from '@tessera/core';

export type WorkspaceScope = { id: string; name: string };

function hasLiveWorkspaceContent(
  snapshot: TesseraSnapshot,
  workspaceId: string
): boolean {
  return (
    snapshot.items.some(
      item => !item.deletedAt && item.workspaceId === workspaceId
    ) ||
    snapshot.whiteboards.some(
      board => !board.deletedAt && board.workspaceId === workspaceId
    ) ||
    snapshot.sessions.some(
      session => !session.deletedAt && session.workspaceId === workspaceId
    ) ||
    (snapshot.clusters ?? []).some(
      cluster => !cluster.deletedAt && cluster.workspaceId === workspaceId
    ) ||
    (snapshot.tethers ?? []).some(
      tether => !tether.deletedAt && tether.workspaceId === workspaceId
    ) ||
    snapshot.activeFocus?.workspaceId === workspaceId
  );
}

// The open AFFiNE workspace comes first, so it owns quick adds in All
// workspaces. Older task groups remain selectable without moving their tasks,
// while deleted AFFiNE workspaces with no live items do not linger as ghosts.
export function workspaceChoices(
  snapshot: TesseraSnapshot,
  directory: readonly WorkspaceScope[]
): Workspace[] {
  const stored = new Map(snapshot.workspaces.map(w => [w.id, w]));
  const choices = directory.map(({ id, name }, sortOrder) => {
    const existing = stored.get(id);
    stored.delete(id);
    return {
      icon: '📁',
      colorHex: '#4f46e5',
      isDefault: false,
      createdAt: 0,
      updatedAt: 0,
      ...existing,
      id,
      name: name || existing?.name || id,
      sortOrder,
      deletedAt: undefined,
    };
  });
  const legacy = [...stored.values()].filter(w => !w.deletedAt);
  // Custom Todo groups (`ws_*`, except the seeded `ws_personal` placeholder when
  // AFFiNE workspaces exist) stay visible even while empty; deleted AFFiNE
  // workspaces stay visible only while they still hold live tasks/boards/sessions.
  return [
    ...choices,
    ...legacy.filter(w => {
      if (w.id === 'ws_personal') {
        return !directory.length || hasLiveWorkspaceContent(snapshot, w.id);
      }
      if (w.id.startsWith('ws_')) {
        return true;
      }
      return hasLiveWorkspaceContent(snapshot, w.id);
    }),
  ];
}

// Keep the Drive snapshot compatible with existing devices. Merely looking
// at a workspace must never dirty the snapshot or create a second directory.
export function includeReferencedWorkspaces(
  snapshot: TesseraSnapshot,
  directory: readonly WorkspaceScope[]
): TesseraSnapshot {
  const known = new Set(snapshot.workspaces.map(w => w.id));
  if (directory.every(w => known.has(w.id))) return snapshot;
  const missing = workspaceChoices(snapshot, directory).filter(
    w => !known.has(w.id) && hasLiveWorkspaceContent(snapshot, w.id)
  );
  if (!missing.length) return snapshot;
  return {
    ...snapshot,
    workspaces: [
      ...snapshot.workspaces,
      ...missing.map(w => ({
        ...w,
        createdAt: snapshot.updatedAt,
        updatedAt: snapshot.updatedAt,
      })),
    ],
  };
}
