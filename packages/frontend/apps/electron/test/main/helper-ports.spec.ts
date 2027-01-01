import { EventEmitter } from 'node:events';

import type { WebContents } from 'electron';
import { expect, it, vi } from 'vitest';

import { ensureHelperProcess } from '../../src/main/helper-process';

const { app, showMessageBox, fork, quitting, channel, relaunch } = vi.hoisted(
  () => ({
    app: { quit: vi.fn() },
    relaunch: vi.fn(),
    showMessageBox: vi.fn(async () => ({ response: 0 })),
    fork: vi.fn(),
    quitting: vi.fn(() => false),
    channel: vi.fn(),
  })
);

vi.mock('electron', () => ({
  app,
  dialog: { showMessageBox },
  utilityProcess: { fork },
  MessageChannelMain: channel,
}));
vi.mock('../../src/main/relaunch', () => ({ relaunch }));
vi.mock('../../src/main/logger', () => ({
  logger: { info: vi.fn(), error: vi.fn() },
}));
vi.mock('../../src/main/cleanup', () => ({
  beforeAppQuit: vi.fn(),
  isAppQuitting: quitting,
}));
vi.mock('../../src/main/security/open-external', () => ({}));
vi.mock('../../src/shared/utils', () => ({}));

it('asks for a restart when the helper ends while the app runs', async () => {
  const start = async () => {
    const helper = new EventEmitter();
    fork.mockReturnValue(helper);
    const pending = ensureHelperProcess();
    helper.emit('spawn');
    await pending;
    return helper;
  };
  (await start()).emit('exit', 9);
  await vi.waitFor(() => expect(app.quit).toHaveBeenCalledOnce());
  expect(showMessageBox).toHaveBeenCalledOnce();
  expect(relaunch).toHaveBeenCalledOnce();

  quitting.mockReturnValueOnce(true).mockReturnValueOnce(true);
  (await start()).emit('exit', 0);
  expect(showMessageBox).toHaveBeenCalledOnce();
});

it('transfers both ports without retaining a native close callback', async () => {
  const helper = Object.assign(new EventEmitter(), { postMessage: vi.fn() });
  fork.mockReturnValue(helper);
  const pending = ensureHelperProcess();
  helper.emit('spawn');
  const manager = await pending;

  const port1 = { close: vi.fn() };
  const port2 = { close: vi.fn() };
  channel.mockImplementation(function () {
    return { port1, port2 };
  });
  const renderer = {
    postMessage: vi.fn(),
    isDestroyed: vi.fn(() => false),
  };
  const connect = () =>
    manager.connectRenderer(renderer as unknown as WebContents);
  expect(connect()).toBeUndefined();
  expect(helper.postMessage).toHaveBeenCalledWith(
    { channel: 'renderer-connect' },
    [port1]
  );
  expect(renderer.postMessage).toHaveBeenCalledWith('helper-connection', null, [
    port2,
  ]);

  renderer.isDestroyed.mockReturnValueOnce(true);
  connect();
  quitting.mockReturnValue(true);
  connect();
  expect(channel).toHaveBeenCalledOnce();
  expect(port1.close).not.toHaveBeenCalled();
  expect(port2.close).not.toHaveBeenCalled();
});
