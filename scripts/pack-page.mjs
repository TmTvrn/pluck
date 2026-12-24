#!/usr/bin/env node
// Packs the whole game into one HTML file that can be opened or sent by itself.
//   npm run pack                  writes releases/pluck.html
//   npm run pack -- white.html    the same for the white world: releases/white.html
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2] ?? 'index.html';
const built = mkdtempSync(join(tmpdir(), 'pluck-'));
await build({
  root,
  mode: 'single-file',
  logLevel: 'error',
  build: { outDir: built, emptyOutDir: true, rolldownOptions: { input: source } },
});

const assets = join(built, 'assets');
const only = (extension) => {
  const names = readdirSync(assets).filter((name) => name.endsWith(extension));
  if (names.length !== 1) throw new Error(`Expected one ${extension} file, found ${names.length}`);
  return readFileSync(join(assets, names[0]), 'utf8');
};
const asDataUrl = (path) =>
  `url(data:font/woff2;base64,${readFileSync(join(assets, basename(path))).toString('base64')})`;

const css = only('.css')
  .replace(/,\s*url\([^)]*?\.woff\)\s*format\([^)]*\)/g, '')
  .replace(/url\(["']?([^)"']*?\.woff2)["']?\)/g, (_, path) => asDataUrl(path));
const js = only('.js').replaceAll('</script', '<\\/script');
// Replacements are functions, so that a `$&` in the code is left alone.
const page = readFileSync(join(built, source), 'utf8')
  .replace(/\s*<script type="module".*?<\/script>/s, '')
  .replace(/\s*<link rel="stylesheet".*?>/, () => `\n    <style>${css}</style>`)
  .replace('</body>', () => `<script type="module">${js}</script></body>`);
rmSync(built, { recursive: true });

const target = join(root, 'releases', source === 'index.html' ? 'pluck.html' : source);
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, page);
console.log(`${target}  ${(page.length / 1024).toFixed(0)} kB`);
