import { spawn } from 'node:child_process';

import { chromium } from '@playwright/test';

import { activeTab, freePort, until } from './desktop.mjs';

if (process.platform !== 'win32' || !process.env.RUNNER_TEMP)
  throw new Error('Requires a disposable Windows runner');

for (let attempt = 0; attempt < 2; attempt++) {
  const port = await freePort();
  const child = spawn(process.argv[2], [`--remote-debugging-port=${port}`], {
    stdio: 'inherit',
  });
  const exit = new Promise(resolve => child.once('exit', resolve));
  try {
    const browser = await until('Windows renderer', () =>
      chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 2000 })
    );
    const page = await activeTab(browser);
    const login = page.getByRole('button', { name: 'Sign in with Google' });
    await login.waitFor({ timeout: 30000 });
    await login.click({ trial: true });
    await page.screenshot({ path: `windows-launch-${attempt}.png` });
    const session = await browser.newBrowserCDPSession();
    await session.send('Browser.close');
    if ((await exit) !== 0) throw new Error('Windows application crashed');
  } finally {
    if (child.exitCode === null) child.kill();
  }
}
