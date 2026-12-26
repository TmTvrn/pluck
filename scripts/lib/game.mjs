// What every script needs that opens the game in a browser: the words of the command line, the lock, a server and pages.
// Needs Playwright, which is not one of the packages of the project.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const LOCK = '/tmp/pluck-heavy';

const words = process.argv.slice(2);
/** The words that are not options. */
export const names = words.filter((word) => !word.startsWith('--'));
/** `--name` */
export const has = (name) => words.includes(`--${name}`);
/** `--name=value` */
export const option = (name, normal) =>
  words.find((word) => word.startsWith(`--${name}=`))?.slice(name.length + 3) ?? normal;
export const sizeOr = (normal) => {
  const [width, height] = option('size', normal).split('x').map(Number);
  return { width, height };
};

/** A picture takes a whole machine. Everybody who opens a browser waits for the others: it begins anew once it is its turn. */
function waitForTurn() {
  if (process.env.PLUCK_LOCKED || spawnSync('which', ['flock']).status !== 0) return;
  const run = spawnSync('flock', [LOCK, process.execPath, ...process.argv.slice(1)], {
    stdio: 'inherit',
    env: { ...process.env, PLUCK_LOCKED: '1' },
  });
  process.exit(run.status ?? 1);
}

/** Pictures go to `--out`, or into `folder` in captures. */
export async function openGame(folder) {
  waitForTurn();
  const out = resolve(option('out', join(ROOT, 'captures', folder)));
  mkdirSync(out, { recursive: true });
  const { chromium } = createRequire(import.meta.url)('playwright');
  const server = await createServer({
    root: ROOT,
    // Port 0: whichever is free. Not strict, because in a worktree node_modules may be a link to another folder.
    server: { port: 0, host: '127.0.0.1', hmr: false, watch: null, fs: { strict: false } },
    logLevel: 'error',
  });
  await server.listen();
  const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const game = {
    browser,
    /** What went wrong so far. */
    failures: 0,
    file: (name) => join(out, name),
    url: (query) => `http://127.0.0.1:${server.httpServer.address().port}/white.html?${query}`,
    fail(what) {
      game.failures++;
      console.error(`! ${what}`);
    },
    /** Every error in the page counts. */
    listen(page, name = '') {
      page.on('pageerror', (error) => game.fail(`${name} ${error.stack}`));
      page.on(
        'console',
        (line) => line.type() === 'error' && game.fail(`${name} ${line.text().slice(0, 900)}`),
      );
      return page;
    },
    /** A page that stands still until window.__white moves it. */
    async still(name, query, options, isBare = has('bare')) {
      const page = game.listen(await browser.newPage(options), name);
      await page.goto(game.url(`qa=1&${query}`), { timeout: 180_000 });
      await page.waitForFunction(() => window.__white);
      await page.addStyleTag({
        content: `#ui *, #cover { transition: none !important } ${isBare ? '#ui { display: none }' : ''}`,
      });
      return page;
    },
    /** Ends the script. */
    async close() {
      await browser.close();
      await server.close();
      process.exit(game.failures ? 1 : 0);
    },
  };
  return game;
}
