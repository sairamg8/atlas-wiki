// Starts an installed app twice and looks at its first page, like a person after the
// installation:
//
//   node tools/atlas/app-check/launch.mjs <program> [<option> ...]
import { spawn } from 'node:child_process';

import { chromium } from '@playwright/test';

import { activeTab, freePort, sleep, until } from './desktop.mjs';

if (!process.env.RUNNER_TEMP) throw new Error('Requires a disposable runner');
const [program, ...options] = process.argv.slice(2);

/** A page without an address would never answer Playwright. */
async function addressEmptyPages(port) {
  const list = await fetch(`http://127.0.0.1:${port}/json/list`);
  const pages = (await list.json()).filter(({ type }) => type === 'page');
  const ready = /^assets:\/\/\.\/(?!shell|background)/;
  if (!pages.some(({ url }) => ready.test(url))) return false;
  for (const page of pages.filter(({ url }) => !url)) {
    const socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((done, failed) => {
      socket.onopen = done;
      socket.onerror = failed;
    });
    const answer = new Promise(done => {
      socket.onmessage = done;
    });
    const params = { url: 'about:blank' };
    socket.send(JSON.stringify({ id: 1, method: 'Page.navigate', params }));
    await Promise.race([answer, sleep(1500)]);
    socket.close();
  }
  return true;
}

for (let attempt = 0; attempt < 2; attempt++) {
  const port = await freePort();
  const child = spawn(
    program,
    [...options, `--remote-debugging-port=${port}`],
    {
      stdio: 'inherit',
    }
  );
  const exit = new Promise(resolve => child.once('exit', resolve));
  try {
    await until('first page', () => addressEmptyPages(port));
    const browser = await until('renderer', () =>
      chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 2000 })
    );
    const page = await activeTab(browser);
    const login = page.getByRole('button', { name: 'Sign in with Google' });
    await login.waitFor({ timeout: 30000 });
    await login.click({ trial: true });
    await page.screenshot({ path: `launch-${attempt}.png` });
    const session = await browser.newBrowserCDPSession();
    // The app may be gone before it answers. Its exit code tells the result.
    await session.send('Browser.close').catch(() => {});
    if ((await exit) !== 0) throw new Error('The app crashed');
  } finally {
    if (child.exitCode === null) child.kill();
  }
}
