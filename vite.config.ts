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
    // The three.js renderer is a single 600 kB piece, all of it needed for the first frame. Splitting it further
    // would only add requests, so the size warning starts just above it and still guards the game's own code.
    chunkSizeWarningLimit: 650,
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
