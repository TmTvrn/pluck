import { realpathSync } from 'node:fs';
import { defineConfig } from 'vite';

/** `vite build --mode single-file` keeps all code in one script, for packing the game into a single page. */
const SINGLE_FILE = 'single-file';

export default defineConfig(({ mode }) => ({
  // GitHub project Pages and itch.io both host the game beneath a subdirectory.
  base: './',
  // In a copy for another builder node_modules is a link, and the letters live behind it.
  server: { fs: { allow: ['.', realpathSync(new URL('./node_modules', import.meta.url))] } },
  build: {
    // three.js is one piece of 620 kB, the journey one of 810: home on the title has somebody from every land, and all lands
    // together are a third of it. In pieces it would only come in more requests, and a land would have to be waited for
    // twice. The warning starts just above it, and still guards against something large coming in unnoticed.
    chunkSizeWarningLimit: 850,
    rolldownOptions: {
      // The white world is a page of its own until it takes over from the old game.
      ...(mode !== SINGLE_FILE && { input: ['index.html', 'white.html'] }),
      output: {
        // three.js changes far less often than the game, so returning players keep it in their cache.
        codeSplitting: mode !== SINGLE_FILE && {
          groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
}));
