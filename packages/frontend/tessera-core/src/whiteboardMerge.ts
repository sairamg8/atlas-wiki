import type { WhiteboardDoc } from './types.ts';
import { latestEntity } from './itemSync.ts';

/** Merging Excalidraw whiteboards element by element (re-exported from snapshotMerge.ts). */

export interface ExcalidrawElementLike {
  id: string;
  version?: number;
  updated?: number;
  isDeleted?: boolean;
  [key: string]: unknown;
}

export interface ExcalidrawSceneLike {
  elements?: ExcalidrawElementLike[];
  appState?: Record<string, unknown>;
  files?: Record<string, unknown>;
  [key: string]: unknown;
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map(k => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

function elementOrderKey(
  elements: ExcalidrawElementLike[] | undefined
): string {
  if (!Array.isArray(elements)) return '';
  return elements
    .filter(el => el && typeof el.id === 'string')
    .map(el => el.id)
    .join(',');
}

function newerElement(
  candidate: ExcalidrawElementLike,
  current: ExcalidrawElementLike,
  candidateBoardTime: number,
  currentBoardTime: number
): boolean {
  const version = (candidate.version ?? 0) - (current.version ?? 0);
  if (version) return version > 0;
  const time =
    (candidate.updated ?? candidateBoardTime) -
    (current.updated ?? currentBoardTime);
  if (time) return time > 0;
  if (Boolean(candidate.isDeleted) !== Boolean(current.isDeleted))
    return Boolean(candidate.isDeleted);
  return canonicalJson(candidate) > canonicalJson(current);
}

export function mergeWhiteboardsSafely(
  localBoards: WhiteboardDoc[],
  remoteBoards: WhiteboardDoc[],
  baseBoards: WhiteboardDoc[] = []
): WhiteboardDoc[] {
  const previous = new Map(baseBoards.map(board => [board.id, board]));
  const map = new Map<string, WhiteboardDoc>();
  for (const lb of localBoards) map.set(lb.id, lb);

  for (const rb of remoteBoards) {
    const lb = map.get(rb.id);
    if (!lb) {
      map.set(rb.id, rb);
      continue;
    }
    const baseBoard = previous.get(rb.id);
    const winner = latestEntity(lb, rb, baseBoard);
    // Deleting a todo takes its link off the board, also when the other device drew on it later.
    const unlinked = baseBoard?.taskId && !(lb.taskId && rb.taskId);
    // A new name stays, also when the other device drew on the board later.
    const name =
      winner.name === baseBoard?.name
        ? (winner === rb ? lb : rb).name
        : winner.name;
    const board = {
      ...winner,
      name,
      ...(unlinked ? { taskId: null, taskKey: null } : {}),
    };
    if (
      lb.deletedAt ||
      rb.deletedAt ||
      lb.sceneJson === rb.sceneJson ||
      !lb.sceneJson ||
      !rb.sceneJson
    ) {
      map.set(rb.id, board);
      continue;
    }

    try {
      const lScene = JSON.parse(lb.sceneJson) as ExcalidrawSceneLike;
      const rScene = JSON.parse(rb.sceneJson) as ExcalidrawSceneLike;
      if (!Array.isArray(lScene.elements) || !Array.isArray(rScene.elements)) {
        map.set(rb.id, board);
        continue;
      }
      // Preserve a 3-way z-order change even if the other device edited a shape later.
      let baseOrder: string | null = null;
      if (baseBoard?.sceneJson) {
        try {
          const bScene = JSON.parse(baseBoard.sceneJson) as ExcalidrawSceneLike;
          if (Array.isArray(bScene.elements)) {
            baseOrder = elementOrderKey(bScene.elements);
          }
        } catch {
          baseOrder = null;
        }
      }
      const lOrder = elementOrderKey(lScene.elements);
      const rOrder = elementOrderKey(rScene.elements);
      let remoteFirst: boolean;
      if (baseOrder !== null && lOrder !== rOrder) {
        const lMoved = lOrder !== baseOrder;
        const rMoved = rOrder !== baseOrder;
        if (lMoved && !rMoved) {
          remoteFirst = false;
        } else if (!lMoved && rMoved) {
          remoteFirst = true;
        } else {
          remoteFirst =
            rb.updatedAt === lb.updatedAt &&
            rScene.elements.length !== lScene.elements.length
              ? rScene.elements.length > lScene.elements.length
              : winner === rb;
        }
      } else {
        remoteFirst =
          rb.updatedAt === lb.updatedAt &&
          rScene.elements.length !== lScene.elements.length
            ? rScene.elements.length > lScene.elements.length
            : winner === rb;
      }
      const first = remoteFirst ? rScene.elements : lScene.elements;
      const second = remoteFirst ? lScene.elements : rScene.elements;
      const firstTs = remoteFirst ? rb.updatedAt : lb.updatedAt;
      const secondTs = remoteFirst ? lb.updatedAt : rb.updatedAt;
      const elemMap = new Map<string, ExcalidrawElementLike>();
      for (const el of first) {
        if (el && typeof el.id === 'string') elemMap.set(el.id, el);
      }
      for (const el of second) {
        if (!el || typeof el.id !== 'string') continue;
        const current = elemMap.get(el.id);
        if (!current || newerElement(el, current, secondTs, firstTs)) {
          elemMap.set(el.id, el);
        }
      }
      const winnerScene = winner === rb ? rScene : lScene;
      const otherScene = winner === rb ? lScene : rScene;
      // Snapshot equality compares the serialized scene, including file order.
      const files = { ...otherScene.files, ...winnerScene.files };
      const mergedScene: ExcalidrawSceneLike = {
        ...winnerScene,
        elements: Array.from(elemMap.values()),
        files: Object.fromEntries(
          Object.keys(files)
            .sort()
            .map(id => [id, files[id]])
        ),
      };
      map.set(rb.id, {
        ...board,
        sceneJson: JSON.stringify(mergedScene),
        updatedAt: Math.max(lb.updatedAt ?? 0, rb.updatedAt ?? 0),
      });
    } catch {
      map.set(rb.id, board);
    }
  }
  return Array.from(map.values());
}
