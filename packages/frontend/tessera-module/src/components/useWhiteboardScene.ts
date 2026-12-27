import type { WhiteboardDoc } from '@tessera/core';
import { CaptureUpdateAction } from '@excalidraw/excalidraw';
import type {
  ExcalidrawImperativeAPI,
  ExcalidrawProps,
} from '@excalidraw/excalidraw/types';
import { useEffect, useMemo, useRef } from 'react';

import { parseWhiteboardScene, semanticDigest } from './whiteboardScene';

/** Loads the scene of the open board, saves the edits and shows those of other devices. */
export function useWhiteboardScene(
  board: WhiteboardDoc | null,
  onSaveBoardScene: (boardId: string, sceneJson: string) => void
) {
  const saveTimerRef = useRef<number | null>(null);
  const pendingPayloadRef = useRef<{ boardId: string; json: string } | null>(
    null
  );
  const lastSemanticDigestRef = useRef<string>('');
  const lastLocalSceneRef = useRef<string | null>(null);
  const lastObservedSceneRef = useRef<{ id: string; json: string } | null>(
    null
  );
  const excalidrawRef = useRef<ExcalidrawImperativeAPI | null>(null);

  const onSaveBoardSceneRef = useRef(onSaveBoardScene);
  onSaveBoardSceneRef.current = onSaveBoardScene;

  const flushPendingSave = () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (pendingPayloadRef.current) {
      lastLocalSceneRef.current = `${pendingPayloadRef.current.boardId}\u0000${pendingPayloadRef.current.json}`;
      onSaveBoardSceneRef.current(
        pendingPayloadRef.current.boardId,
        pendingPayloadRef.current.json
      );
      pendingPayloadRef.current = null;
    }
  };

  useEffect(() => {
    return () => flushPendingSave();
  }, [board?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const getPendingScene = () =>
      pendingPayloadRef.current ? { ...pendingPayloadRef.current } : null;
    const w = window as unknown as {
      __tesseraGetPendingWhiteboardScene?: () => {
        boardId: string;
        json: string;
      } | null;
      __tesseraFlushWhiteboard?: () => void;
    };
    w.__tesseraGetPendingWhiteboardScene = getPendingScene;
    w.__tesseraFlushWhiteboard = flushPendingSave;
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flushPendingSave();
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('blur', flushPendingSave);
    window.addEventListener('pagehide', flushPendingSave);
    window.addEventListener('beforeunload', flushPendingSave);
    return () => {
      flushPendingSave();
      if (w.__tesseraGetPendingWhiteboardScene === getPendingScene) {
        delete w.__tesseraGetPendingWhiteboardScene;
      }
      if (w.__tesseraFlushWhiteboard === flushPendingSave) {
        delete w.__tesseraFlushWhiteboard;
      }
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', flushPendingSave);
      window.removeEventListener('pagehide', flushPendingSave);
      window.removeEventListener('beforeunload', flushPendingSave);
    };
  }, []);

  /** The scene the open board is going to show; only what differs from it is an edit. */
  const readScene = (sceneJson: string | undefined) => {
    const scene = parseWhiteboardScene(sceneJson);
    lastSemanticDigestRef.current = semanticDigest(
      scene.elements,
      scene.appState.viewBackgroundColor,
      scene.files
    );
    return scene;
  };
  // Excalidraw reads it only when a board opens.
  const initialData = useMemo(() => readScene(board?.sceneJson), [board?.id]);

  useEffect(() => {
    if (!board) {
      lastObservedSceneRef.current = null;
      return;
    }
    const current = { id: board.id, json: board.sceneJson };
    const previous = lastObservedSceneRef.current;
    lastObservedSceneRef.current = current;
    if (
      !previous ||
      previous.id !== current.id ||
      previous.json === current.json
    )
      return;
    if (lastLocalSceneRef.current === `${current.id}\u0000${current.json}`)
      return;
    if (pendingPayloadRef.current?.boardId === current.id) {
      flushPendingSave();
      return;
    }
    const { elements, appState, files } = readScene(current.json);
    excalidrawRef.current?.addFiles(Object.values(files) as never);
    excalidrawRef.current?.updateScene({
      elements: elements as never,
      appState: appState as never,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }, [board?.id, board?.sceneJson]);

  const onChange: ExcalidrawProps['onChange'] = (elements, appState, files) => {
    if (!board) return;
    const digest = semanticDigest(
      elements as unknown as Record<string, unknown>[],
      appState.viewBackgroundColor,
      files as Record<string, unknown>
    );
    if (digest === lastSemanticDigestRef.current) return;
    lastSemanticDigestRef.current = digest;
    const payload = JSON.stringify({
      elements,
      appState: {
        viewBackgroundColor: appState.viewBackgroundColor,
      },
      files,
    });
    pendingPayloadRef.current = {
      boardId: board.id,
      json: payload,
    };
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      flushPendingSave();
    }, 350);
  };
  const onReady = (api: ExcalidrawImperativeAPI) => {
    excalidrawRef.current = api;
  };

  return { initialData, onChange, onReady, flushPendingSave };
}
