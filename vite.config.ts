import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub project Pages and itch.io both host the game beneath a subdirectory.
  base: './',
  build: {
    // The three.js renderer is a single 600 kB piece, all of it needed for the first frame. Splitting it further
    // would only add requests, so the size warning starts just above it and still guards the game's own code.
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      output: {
        // three.js changes far less often than the game, so returning players keep it in their cache.
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] },
      },
    },
  },
});
