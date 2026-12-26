// Builds the game out of the project above into game/, with only the page that is played here.
import { rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = resolve(here, '..');
const { build } = await import(pathToFileURL(createRequire(root + '/').resolve('vite')).href);
rmSync(resolve(here, 'game'), { recursive: true, force: true });
await build({
  root,
  // Leaves out the old page, and keeps the code in one piece: here nothing has to be fetched.
  mode: 'single-file',
  logLevel: 'error',
  build: { outDir: resolve(here, 'game'), emptyOutDir: true, rolldownOptions: { input: 'white.html' } },
});
console.log('The game is in desktop/game');
