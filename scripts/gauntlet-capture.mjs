#!/usr/bin/env node
// Gauntlet capture harness: serves the production build, drives the gated
// ?qa=1 bridge to deterministic peak frames, and writes numbered full-viewport
// screenshots plus a machine-readable telemetry.json.
//
//   npm run build && node scripts/gauntlet-capture.mjs [outDir]
//
// Nothing here changes game behaviour; the bridge only exists with ?qa=1.
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

// Playwright may be installed globally (NODE_PATH) rather than in node_modules.
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(new URL('..', import.meta.url).pathname);
const outDir = resolve(process.argv[2] ?? join(root, 'gauntlet', 'latest'));
const port = 4317 + Math.floor(Math.random() * 400);
const viewport = { width: 1440, height: 900 };

const SCENARIOS = [
  ['00', 'opening'],
  ['01', 'sniper_duel'],
  ['02', 'phase_blob'],
  ['03', 'round2_gravity'],
  ['04', 'critical_boss'],
  ['05', 'castle_climax'],
  ['06', 'game_over'],
];

if (!existsSync(join(root, 'dist', 'index.html'))) {
  console.error('dist/ is missing: run `npm run build` first.');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const server = spawn(join(root, 'node_modules', '.bin', 'vite'), ['preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
});
const ready = new Promise((ok, fail) => {
  const timer = setTimeout(() => fail(new Error('vite preview did not start')), 20000);
  server.stdout.on('data', (chunk) => { if (String(chunk).includes(String(port))) { clearTimeout(timer); ok(); } });
  server.on('exit', (code) => fail(new Error(`vite preview exited ${code}`)));
});

const consoleErrors = [];
const consoleWarnings = [];
const pageErrors = [];
const failedRequests = [];
let browser;
try {
  await ready;
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  // Cosmetic particles use Math.random. Seed it before any page script so
  // captures are repeatable and screenshot diffs between builds are meaningful.
  await context.addInitScript(() => {
    let seed = 0x5eed1980;
    Math.random = () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
  const page = await context.newPage();
  page.on('console', (msg) => {
    const entry = `[${page.url().includes('qa=1') ? 'qa' : 'live'}] ${msg.text()}`;
    if (msg.type() === 'error') consoleErrors.push(entry);
    else if (msg.type() === 'warning') consoleWarnings.push(entry);
  });
  page.on('pageerror', (err) => pageErrors.push(String(err?.stack ?? err)));
  page.on('requestfailed', (req) => failedRequests.push(`${req.url()} ${req.failure()?.errorText ?? ''}`));

  const base = `http://127.0.0.1:${port}/`;
  await page.goto(`${base}?qa=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => Boolean(window.__starCastleQA), null, { timeout: 15000 });

  // Two animation frames so the canvas is composited before the screenshot.
  const settle = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))));

  const scenarios = [];
  for (const [index, name] of SCENARIOS) {
    const started = Date.now();
    const telemetry = await page.evaluate((scenario) => window.__starCastleQA.jumpTo(scenario), name);
    await settle();
    const drawMs = await page.evaluate(() => {
      const qa = window.__starCastleQA;
      const t0 = performance.now();
      for (let i = 0; i < 10; i++) qa.drawNow(1);
      return (performance.now() - t0) / 10;
    });
    await settle();
    const file = `${index}_${name}.png`;
    await page.screenshot({ path: join(outDir, file) });
    scenarios.push({ index, file, captureMs: Date.now() - started, drawMsAvg: Number(drawMs.toFixed(2)), telemetry });
    console.log(`captured ${file} (${telemetry.state}, core ${telemetry.coreHealth}/${telemetry.coreMax}, draw ${drawMs.toFixed(1)} ms)`);
  }

  // Deterministic simulation soak: 120 simulated seconds of scripted orbit-and-fire
  // input, checking that every telemetry number stays finite.
  const soak = await page.evaluate(() => {
    const qa = window.__starCastleQA;
    qa.restoreState();
    const seen = new Set();
    let maxShots = 0; let maxParticlesHint = 0; let nonFinite = [];
    const t0 = performance.now();
    for (let second = 0; second < 120; second++) {
      const phase = second % 8;
      const input = {
        left: phase === 1 || phase === 5,
        right: phase === 3,
        thrust: phase !== 4 && phase !== 7,
        brake: phase === 7,
        fire: true,
        firePressed: phase === 0,
        boostPressed: phase === 6,
      };
      const events = qa.stepSim(1, input);
      for (const e of events) seen.add(e.type);
      const t = qa.getTelemetry();
      if (t.state === 'game-over') { qa.restoreState(); }
      maxShots = Math.max(maxShots, t.counts.playerProjectiles);
      maxParticlesHint = Math.max(maxParticlesHint, t.counts.sparks);
      const walk = (value, path) => {
        if (typeof value === 'number' && !Number.isFinite(value) && !path.endsWith('slowmoTotal')) nonFinite.push(`${second}s ${path}=${value}`);
        else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`);
      };
      walk(t, 't');
    }
    return { simulatedSeconds: 120, wallMs: Math.round(performance.now() - t0), eventTypes: [...seen].sort(), maxShots, nonFinite: nonFinite.slice(0, 20) };
  });

  // Live real-time soak without the QA bridge: real rAF loop + real keyboard.
  await page.goto(base, { waitUntil: 'load' });
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.evaluate(() => {
    window.__frameTimes = [];
    let last = performance.now();
    const tick = (now) => { window.__frameTimes.push(now - last); last = now; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const keys = ['ArrowUp', 'ArrowLeft', 'KeyX', 'ArrowRight', 'KeyC', 'KeyV'];
  await page.keyboard.down('KeyX');
  for (let i = 0; i < 24; i++) {
    const key = keys[i % keys.length];
    if (key !== 'KeyX') { await page.keyboard.down(key); await page.waitForTimeout(220); await page.keyboard.up(key); }
    else await page.waitForTimeout(120);
  }
  await page.keyboard.up('KeyX');
  const frames = await page.evaluate(() => window.__frameTimes.slice(5));
  frames.sort((a, b) => a - b);
  const pct = (p) => Number((frames[Math.min(frames.length - 1, Math.floor(frames.length * p))] ?? 0).toFixed(2));
  const live = { frames: frames.length, p50FrameMs: pct(0.5), p95FrameMs: pct(0.95), p99FrameMs: pct(0.99), note: 'headless software rendering; frame times are indicative only' };

  let commit = 'unknown';
  try { commit = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch { /* not a checkout */ }
  const telemetry = {
    generatedAt: new Date().toISOString(),
    commit,
    viewport,
    consoleErrors,
    consoleWarnings,
    pageErrors,
    failedRequests,
    scenarios,
    simulationSoak: soak,
    liveSoak: live,
  };
  writeFileSync(join(outDir, 'telemetry.json'), JSON.stringify(telemetry, null, 2));
  console.log(`\nconsoleErrors=${consoleErrors.length} pageErrors=${pageErrors.length} failedRequests=${failedRequests.length}`);
  console.log(`sim soak: ${soak.simulatedSeconds}s in ${soak.wallMs} ms, nonFinite=${soak.nonFinite.length}`);
  console.log(`live soak: ${live.frames} frames, p50 ${live.p50FrameMs} ms, p95 ${live.p95FrameMs} ms`);
  console.log(`wrote ${outDir}`);
  if (consoleErrors.length || pageErrors.length || soak.nonFinite.length) process.exitCode = 2;
} finally {
  await browser?.close();
  server.kill();
}
