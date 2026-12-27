import type { NamespaceHandlers } from '../type';
import { WorkerManager } from './pool';

export const workerHandlers = {
  connectWorker: async (e, key: string, portId: string) => {
    const connection = await WorkerManager.instance.connectWorker(
      key,
      portId,
      e.sender
    );
    if (!connection) return;
    const { portForRenderer } = connection;
    if (e.sender.isDestroyed()) {
      portForRenderer.close();
      return;
    }
    e.sender.postMessage('worker-connect', { portId }, [portForRenderer]);
    return {
      portId: portId,
    };
  },
  disconnectWorker: async (_, key: string, portId: string) => {
    WorkerManager.instance.disconnectWorker(key, portId);
  },
} satisfies NamespaceHandlers;
