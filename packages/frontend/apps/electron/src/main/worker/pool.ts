import { join } from 'node:path';

import { BrowserWindow, MessageChannelMain, type WebContents } from 'electron';

import { backgroundWorkerViewUrl } from '../../shared/internal-origin';
import { isAppQuitting } from '../cleanup';
import { ensureHelperProcess } from '../helper-process';
import { logger } from '../logger';
import { buildWebPreferences } from '../web-preferences';

async function getAdditionalArguments(
  helperProcessManager: Awaited<ReturnType<typeof ensureHelperProcess>>
) {
  const { getExposedMeta } = await import('../exposed');
  const mainExposedMeta = getExposedMeta();
  const helperExposedMeta = await helperProcessManager.rpc?.getMeta();
  return [
    `--main-exposed-meta=` + JSON.stringify(mainExposedMeta),
    `--helper-exposed-meta=` + JSON.stringify(helperExposedMeta),
    `--window-name=worker`,
  ];
}

export class WorkerManager {
  static readonly instance = new WorkerManager();

  workers = new Map<
    string,
    {
      browserWindow: BrowserWindow;
      ports: Set<string>;
      key: string;
      loaded: PromiseWithResolvers<void>;
    }
  >();

  private async getOrCreateWorker(key: string) {
    if (isAppQuitting()) return;
    const helperProcessManager = await ensureHelperProcess();
    const additionalArguments =
      await getAdditionalArguments(helperProcessManager);
    if (isAppQuitting()) return;
    const exists = this.workers.get(key);
    if (exists) {
      return exists;
    } else {
      const worker = new BrowserWindow({
        width: 1200,
        height: 600,
        webPreferences: buildWebPreferences({
          preload: join(__dirname, './preload.js'),
          additionalArguments: additionalArguments,
        }),
        show: false,
      });

      const record = {
        browserWindow: worker,
        ports: new Set<string>(),
        key,
        loaded: Promise.withResolvers<void>(),
      };

      let cleanedUp = false;
      const cleanup = () => {
        if (cleanedUp) {
          return;
        }
        cleanedUp = true;
        // Release clients still waiting for did-finish-load on shutdown.
        record.loaded.resolve();
        this.workers.delete(key);
      };
      const handleWorkerFailure = (reason: string) => {
        if (cleanedUp || worker.isDestroyed()) return;
        logger.error('[worker] renderer process gone', { key, reason });
        record.loaded.reject(new Error(`worker ${key} failed: ${reason}`));
        cleanup();
        try {
          worker.destroy();
        } catch (err) {
          logger.warn('failed to destroy worker window', err);
        }
      };
      worker.on('closed', cleanup);
      worker.webContents.on('render-process-gone', (_event, details) => {
        handleWorkerFailure(details.reason ?? 'unknown');
      });
      worker.webContents.on('unresponsive', () => {
        handleWorkerFailure('unresponsive');
      });
      worker.loadURL(backgroundWorkerViewUrl).catch(e => {
        logger.error('failed to load url', e);
      });
      worker.webContents.addListener('did-finish-load', () => {
        if (cleanedUp || worker.isDestroyed()) return;
        helperProcessManager.connectRenderer(worker.webContents);
        record.loaded.resolve();
      });

      this.workers.set(key, record);
      return record;
    }
  }

  async connectWorker(
    key: string,
    portId: string,
    bindWebContent: WebContents
  ) {
    const worker = await this.getOrCreateWorker(key);
    if (!worker || worker.browserWindow.isDestroyed()) return;
    worker.ports.add(portId);
    if (bindWebContent.isDestroyed()) {
      this.disconnectWorker(key, portId);
      return;
    }
    bindWebContent.once('destroyed', () => this.disconnectWorker(key, portId));
    await worker.loaded.promise;
    if (
      isAppQuitting() ||
      bindWebContent.isDestroyed() ||
      worker.browserWindow.isDestroyed() ||
      !worker.ports.has(portId)
    )
      return;

    const { port1: portForWorker, port2: portForRenderer } =
      new MessageChannelMain();
    worker.browserWindow.webContents.postMessage('worker-connect', { portId }, [
      portForWorker,
    ]);
    return { portForRenderer, portId };
  }

  disconnectWorker(key: string, portId: string) {
    const worker = this.workers.get(key);
    if (worker) {
      worker.ports.delete(portId);
      if (worker.ports.size === 0) {
        if (!worker.browserWindow.isDestroyed()) worker.browserWindow.destroy();
        this.workers.delete(key);
      }
    }
  }
}
