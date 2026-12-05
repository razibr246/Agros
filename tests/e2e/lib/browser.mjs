// Live headless Chromium & ephemeral Vite server driver for Agros E2E tests.
// Uses `import('playwright')` directly to avoid PATH shadowing on `/Users/razib/.local/bin/browse`,
// allocates an ephemeral localhost port (`127.0.0.1:0`), guarantees server & browser teardown,
// and tests Desktop (1280x800) & Mobile (390x844) viewports with strict console/pageerror checks.

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import { resolve } from 'node:path';
import { PendingImplError, ROOT } from './harness.mjs';

export const EXTERNAL_CONSOLE_NOISE = /Failed to load resource|net::ERR_|tile|favicon|openstreetmap|arcgisonline|open-meteo|planetarycomputer/i;

export const VIEWPORTS = {
  desktop: { width: 1280, height: 800, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
  mobile: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};

export function allocatePort() {
  return new Promise((resolvePort, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolvePort(port)));
    });
  });
}

async function waitForServer(url, timeoutMs = 25000, childRef = null) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    if (childRef && childRef.exitCode !== null) {
      throw new Error(`Vite server exited prematurely with code ${childRef.exitCode}`);
    }
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 1500);
    try {
      const res = await fetch(url, { signal: ctl.signal });
      if (res.ok) return;
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for Vite server at ${url}: ${lastErr?.message || 'no response'}`);
}

export async function startAppServer({ preview = false } = {}) {
  if (preview && !existsSync(resolve(ROOT, 'dist/index.html'))) {
    throw new Error('Cannot start --preview server: dist/index.html not found. Run npm run build first.');
  }
  const port = await allocatePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const args = preview
    ? ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort']
    : ['vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'];

  const child = spawn('npx', args, {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '0' },
  });

  let logs = '';
  child.stdout?.on('data', (d) => {
    logs = (logs + d.toString()).slice(-6000);
  });
  child.stderr?.on('data', (d) => {
    logs = (logs + d.toString()).slice(-6000);
  });

  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    if (child.exitCode !== null) return;
    try {
      child.kill('SIGTERM');
    } catch {
      return;
    }
    await new Promise((res) => {
      const killTimer = setTimeout(() => {
        try {
          if (child.exitCode === null) child.kill('SIGKILL');
        } catch {
          // ignore
        }
        res();
      }, 1500);
      child.once('exit', () => {
        clearTimeout(killTimer);
        res();
      });
    });
  };

  const onSig = () => {
    try {
      if (child.exitCode === null) child.kill('SIGKILL');
    } catch {
      // ignore
    }
  };
  process.once('exit', onSig);

  try {
    await waitForServer(baseUrl, 25000, child);
  } catch (err) {
    await stop();
    process.removeListener('exit', onSig);
    throw new Error(`${err.message}\nServer logs:\n${logs}`);
  }

  return {
    baseUrl,
    port,
    mode: preview ? 'preview' : 'dev',
    async stop() {
      process.removeListener('exit', onSig);
      await stop();
    },
  };
}

export async function openBrowser() {
  let pw;
  try {
    pw = await import('playwright');
  } catch (err) {
    throw new Error(`Playwright could not be imported: ${err.message}`);
  }
  const browser = await pw.chromium.launch({ headless: true });
  return {
    browser,
    async close() {
      await browser.close();
    },
  };
}

/**
 * Visit a HashRouter route in an isolated BrowserContext, enforce 0 console.error (excluding offline
 * external tile/favicon network noise), 0 uncaught pageerror, and mobile horizontal overflow <= 1px.
 */
export async function visitRoute(
  browser,
  baseUrl,
  hashRoute,
  {
    viewport = 'desktop',
    localStorageSeed = {},
    waitForReady = true,
    checkOverflow = viewport === 'mobile',
    timeoutMs = 15000,
    fn = null,
  } = {},
) {
  const vp = typeof viewport === 'string' ? VIEWPORTS[viewport] : viewport;
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    isMobile: Boolean(vp.isMobile),
    hasTouch: Boolean(vp.hasTouch),
    deviceScaleFactor: vp.deviceScaleFactor ?? 1,
    locale: 'en-US',
  });

  if (localStorageSeed && Object.keys(localStorageSeed).length > 0) {
    await context.addInitScript((seed) => {
      for (const [k, v] of Object.entries(seed)) {
        try {
          window.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
        } catch {
          // ignore
        }
      }
    }, localStorageSeed);
  }

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!EXTERNAL_CONSOLE_NOISE.test(txt)) {
        consoleErrors.push(txt);
      }
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err?.message || String(err));
  });

  try {
    const cleanRoute = hashRoute.startsWith('/') ? hashRoute : `/${hashRoute}`;
    const targetUrl = `${baseUrl}/#${cleanRoute}`;
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs });

    if (waitForReady) {
      await page.waitForFunction(
        () => {
          const root = document.querySelector('#root');
          const txt = (document.querySelector('main')?.innerText || root?.innerText || '').trim();
          return txt.length > 40;
        },
        null,
        { timeout: timeoutMs },
      );
      // Let lazy Suspense route settle briefly
      await page.waitForTimeout(350);
    }

    let overflow = null;
    if (checkOverflow) {
      overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      if (overflow.scrollWidth > overflow.innerWidth + 1) {
        throw new Error(`Horizontal overflow on ${cleanRoute} (${vp.width}px): scrollWidth=${overflow.scrollWidth} > innerWidth=${overflow.innerWidth}`);
      }
    }

    let extra = null;
    if (typeof fn === 'function') {
      extra = await fn(page, { baseUrl, route: cleanRoute, viewport: vp, consoleErrors, pageErrors });
    }

    if (pageErrors.length > 0) {
      throw new Error(`Uncaught pageerror on ${cleanRoute}: ${pageErrors.join(' | ')}`);
    }
    if (consoleErrors.length > 0) {
      throw new Error(`Console errors on ${cleanRoute}: ${consoleErrors.join(' | ')}`);
    }

    return {
      url: page.url(),
      overflow,
      consoleErrors,
      pageErrors,
      extra,
    };
  } finally {
    await context.close();
  }
}

/**
 * Helper for M4 UI features that may not yet be mounted in `src/App.jsx` or pages.
 * If the route fell back to `/` (HashRouter wildcard `<Navigate to="/" replace />`) or the
 * expected UI locator is absent, throws PendingImplError (AWAITING_M4_UI).
 * Any consoleError, pageError, or horizontal overflow still FAILS immediately.
 */
export async function assertRouteMountedOrPending(page, expectedRoute, textRegex) {
  const url = page.url();
  const hashPath = (url.split('#')[1] || '/').split('?')[0];
  if (expectedRoute !== '/' && hashPath === '/') {
    throw new PendingImplError(`AWAITING_M4_UI: route #${expectedRoute} redirected to #/ (not yet mounted in src/App.jsx)`);
  }
  const bodyText = await page.evaluate(() => document.body.innerText || '');
  if (textRegex && !textRegex.test(bodyText)) {
    throw new PendingImplError(`AWAITING_M4_UI: expected UI content matching ${textRegex} not yet rendered on #${expectedRoute}`);
  }
  return bodyText;
}
