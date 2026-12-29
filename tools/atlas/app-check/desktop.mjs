// Starts a build of the desktop app with a data folder of its own and drives it like a person.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const require = createRequire(join(root, 'package.json'));
const { chromium } = require('@playwright/test');

export const sleep = ms => new Promise(done => setTimeout(done, ms));

/** Asks `look` until it answers with something, at most `limit` ms. */
export async function until(what, look, limit = 20_000) {
  const end = Date.now() + limit;
  let last;
  while (Date.now() < end) {
    try {
      last = await look();
      if (last) return last;
    } catch (error) {
      last = error;
    }
    await sleep(200);
  }
  throw new Error(`${what}: not after ${limit / 1000} s (${last})`);
}

const freePort = () =>
  new Promise(done => {
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

/** Runs `code` in the main process of the app, with `electron` at hand. */
async function mainProcess(port) {
  const [target] = await until('main process', async () => {
    const list = await fetch(`http://127.0.0.1:${port}/json/list`);
    return list.json();
  });
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, failed) => {
    socket.onopen = done;
    socket.onerror = failed;
  });
  let count = 0;
  const run = async code => {
    const id = ++count;
    const answer = new Promise(done => {
      const listener = ({ data }) => {
        const message = JSON.parse(data);
        if (message.id !== id) return;
        socket.removeEventListener('message', listener);
        done(message.result ?? { exceptionDetails: message.error });
      };
      socket.addEventListener('message', listener);
    });
    const params = {
      expression: `(electron => { ${code} })(process.mainModule.require('electron'))`,
      awaitPromise: true,
      returnByValue: true,
    };
    socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params }));
    const { result, exceptionDetails } = await answer;
    if (exceptionDetails)
      throw new Error(
        exceptionDetails.exception?.description ??
          JSON.stringify(exceptionDetails)
      );
    return result.value;
  };
  return { run, letGo: () => socket.close() };
}

/** The tab on the screen. Each tab of the app is a page of its own. */
const activeTab = browser =>
  until(
    'window',
    async () => {
      for (const page of browser.contexts().flatMap(c => c.pages())) {
        const active = await Promise.race([
          page
            .evaluate(() => window.__apis?.ui?.isActiveTab?.())
            .catch(() => 0),
          sleep(800),
        ]);
        if (active === true) return page;
      }
      return undefined;
    },
    30_000
  );

/** Host names of every address the whole app asked for. */
export function askedHosts(file) {
  // The app may end in the middle of the last line.
  const urls = readFileSync(file, 'utf8').match(/"url":"https?:[^"]+/g) ?? [];
  return new Set(urls.map(text => new URL(text.slice(7)).hostname));
}

export async function startApp({ build, home, google, fresh = false }) {
  if (fresh) rmSync(home, { recursive: true, force: true });
  for (const name of ['config', 'cache', 'documents'])
    mkdirSync(join(home, name), { recursive: true });
  const env = {
    PATH: process.env.PATH,
    DISPLAY: process.env.DISPLAY,
    XAUTHORITY: process.env.XAUTHORITY,
    LANG: 'en_US.UTF-8',
    HOME: home,
    XDG_CONFIG_HOME: join(home, 'config'),
    XDG_CACHE_HOME: join(home, 'cache'),
    XDG_DOCUMENTS_DIR: join(home, 'documents'),
    SKIP_ONBOARDING: '1',
    ATLAS_GOOGLE_CLIENT_ID: 'check',
    ATLAS_GOOGLE_CLIENT_SECRET: 'check',
  };
  const [mainPort, pagePort] = [await freePort(), await freePort()];
  const netLog = join(home, `net-${Date.now()}.json`);
  const child = spawn(
    require('electron'),
    [
      `--inspect=${mainPort}`,
      `--remote-debugging-port=${pagePort}`,
      `--log-net-log=${netLog}`,
      // Chromium has no sandbox for root.
      ...(process.getuid() ? [] : ['--no-sandbox']),
      '--no-proxy-server',
      '--password-store=basic',
      ...google.args,
      build,
    ],
    { env, cwd: home, detached: true, stdio: 'ignore' }
  );
  let ended = false;
  const exit = new Promise(done => {
    child.on('exit', () => {
      ended = true;
      done();
    });
  });
  const kill = () => {
    if (!ended) process.kill(-child.pid, 'SIGKILL');
  };
  try {
    const { run: main, letGo } = await mainProcess(mainPort);
    // An answer to each question, and no window of another program.
    await until('modules', () =>
      main(`
      electron.dialog.showMessageBox = async () => ({ response: 0 });
      electron.dialog.showErrorBox = () => {};
      electron.shell.openExternal = async () => {};
      return true;`)
    );
    await until('first page', () =>
      main(`
      return electron.webContents.getAllWebContents().some(page =>
        /^assets:\\/\\/\\.\\/(?!shell|background)/.test(page.getURL()) &&
        !page.isLoading());`)
    );
    // A page without an address would never answer Playwright.
    await main(`
      return Promise.all(electron.webContents.getAllWebContents()
        .filter(page => !page.getURL())
        .map(page => Promise.race([
          page.loadURL('about:blank').catch(() => {}),
          new Promise(done => setTimeout(done, 1500)),
        ]))).then(() => true);`);
    const browser = await until('pages', () =>
      chromium.connectOverCDP(`http://127.0.0.1:${pagePort}`, { timeout: 6000 })
    );
    const page = await activeTab(browser);
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    return {
      version: await main('return electron.app.getVersion();'),
      page,
      errors,
      home,
      netLog,
      async quit() {
        await Promise.race([browser.close().catch(() => {}), sleep(1500)]);
        // Without an answer when the app is faster.
        main('setTimeout(() => electron.app.quit(), 50);').catch(() => {});
        await sleep(500);
        // An app with a debugger waits for it at the end.
        letGo();
        await Promise.race([exit, sleep(10_000)]);
        const clean = ended;
        kill();
        return clean;
      },
    };
  } catch (error) {
    kill();
    throw error;
  }
}
