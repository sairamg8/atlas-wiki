import path from 'node:path';

import type { _AsyncVersionOf } from 'async-call-rpc';
import { AsyncCall } from 'async-call-rpc';
import type {
  BaseWindow,
  OpenDialogOptions,
  SaveDialogOptions,
  UtilityProcess,
  WebContents,
} from 'electron';
import {
  app,
  dialog,
  MessageChannelMain,
  shell,
  utilityProcess,
} from 'electron';

import type { HelperToMain, MainToHelper } from '../shared/type';
import { MessageEventChannel } from '../shared/utils';
import { beforeAppQuit, isAppQuitting } from './cleanup';
import { sendNothing } from './last-changes';
import { logger } from './logger';
import { relaunch } from './relaunch';
import { openExternalSafely } from './security/open-external';

const HELPER_PROCESS_PATH = path.join(__dirname, './helper.js');

const isDev = process.env.NODE_ENV === 'development';

function pickAndBind<T extends object, U extends keyof T>(
  obj: T,
  keys: U[]
): { [K in U]: T[K] } {
  return keys.reduce((acc, key) => {
    const prop = obj[key];
    acc[key] = typeof prop === 'function' ? prop.bind(obj) : prop;
    return acc;
  }, {} as any);
}

/**
 * The helper process owns the databases. The pages and the main process are
 * connected to the one that ended, so a new one alone would not save anything.
 */
async function askForRestart(code: number) {
  const { response } = await dialog.showMessageBox({
    type: 'error',
    message: 'Atlas Wiki has to restart',
    detail: `The part of the app that saves your notes stopped (exit code ${code}). What you type now is not saved. Copy your last changes if you need them, then restart.`,
    buttons: ['Restart', 'Quit'],
  });
  sendNothing();
  if (response === 0) relaunch();
  app.quit();
}

class HelperProcessManager {
  ready: Promise<void>;
  readonly #process: UtilityProcess;

  // a rpc server for the main process -> helper process
  rpc?: _AsyncVersionOf<HelperToMain>;

  static _instance: HelperProcessManager | null = null;

  static get instance() {
    if (!this._instance) {
      this._instance = new HelperProcessManager();
    }
    return this._instance;
  }

  private constructor() {
    const helperProcess = utilityProcess.fork(HELPER_PROCESS_PATH, [], {
      // todo: port number should not being used
      execArgv: isDev ? ['--inspect=40894'] : [],
      serviceName: 'affine-helper',
    });
    this.#process = helperProcess;
    this.ready = new Promise((resolve, reject) => {
      helperProcess.once('spawn', () => {
        try {
          logger.info('[helper] forked', helperProcess.pid);
          resolve();
        } catch (err) {
          logger.error('[helper] connectMain error', err);
          reject(err);
        }
      });
    });

    beforeAppQuit(() => {
      this.#process.kill();
    });

    this.#process.on('exit', code => {
      if (code !== 0 || !isAppQuitting()) {
        logger.error('[helper] process exited', { code });
      }
      HelperProcessManager._instance = null;
      if (!isAppQuitting()) askForRestart(code).catch(console.error);
    });

    this.#process.on('error', err => {
      logger.error('[helper] process error', err);
      HelperProcessManager._instance = null;
    });
  }

  // bridge renderer <-> helper process
  connectRenderer(renderer: WebContents): void {
    if (isAppQuitting() || renderer.isDestroyed()) return;
    // postMessage transfers ownership. Closing either detached port here or
    // during WebContents teardown can crash Electron's native MessagePort.
    // The helper observes the peer closing when the renderer unloads.
    const { port1: helperPort, port2: rendererPort } = new MessageChannelMain();
    this.#process.postMessage({ channel: 'renderer-connect' }, [helperPort]);
    renderer.postMessage('helper-connection', null, [rendererPort]);
  }

  // bridge main <-> helper process
  // also set up the RPC to the helper process
  connectMain(window: BaseWindow) {
    const dialogMethods = {
      showOpenDialog: async (opts: OpenDialogOptions) => {
        return dialog.showOpenDialog(window, opts);
      },
      showSaveDialog: async (opts: SaveDialogOptions) => {
        return dialog.showSaveDialog(window, opts);
      },
    };
    const shellMethods = {
      openExternal: openExternalSafely as typeof shell.openExternal,
      showItemInFolder: shell.showItemInFolder.bind(shell),
    };
    const appMethods = pickAndBind(app, ['getPath']);

    const mainToHelperServer: MainToHelper = {
      ...dialogMethods,
      ...shellMethods,
      ...appMethods,
    };

    this.rpc = AsyncCall<HelperToMain>(mainToHelperServer, {
      strict: {
        // the channel is shared for other purposes as well so that we do not want to
        // restrict to only JSONRPC messages
        unknownMessage: false,
      },
      channel: new MessageEventChannel(this.#process),
      log: false,
    });
  }
}

export async function ensureHelperProcess() {
  const helperProcessManager = HelperProcessManager.instance;
  await helperProcessManager.ready;
  return helperProcessManager;
}
