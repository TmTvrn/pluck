# Handoff

Where things stand on 23 December 2026, for whoever picks this up next, person or AI.

## State

`main` holds everything. The game in it is **UNSTILL**, which replaced *TACET* and, before that, *Star Castle*. Both are still in the history (see the end of the README).

UNSTILL is finished, tested and freshly refactored, but **its direction is about to change**. Treat it as a base of good parts, not as the design to polish.

Read [`ARCHITECTURE.md`](ARCHITECTURE.md) first: how the code is laid out, and where to go to change something. [`DESIGN.md`](DESIGN.md) describes the pinball version, so its look and rules are partly out of date.

## Before you push to main

**Every push to `main` publishes to the public**: GitHub Pages, and the itch.io page `stevencasteel/tacet`. Both still showed TACET when this was written, because the merge was made with `[skip ci]`. The next ordinary push to `main` replaces TACET with UNSTILL in both places. Work on a branch until Steven says to publish. Publishing by hand: run *Deploy GitHub Pages* and *Publish to itch.io* from the Actions tab.

## Running it

Needs Node 22.18 or newer. The deploys use 24.

```bash
npm ci
npm run dev
```

| Command | What it proves |
|---|---|
| `npm run check` | Formatting, folder layers, types |
| `npm test` | 87 tests, including a bot that plays the whole game |
| `npm run build` | All of `check`, then the bundle in `dist/` |

`npm run capture` also needs Playwright, which is not in `package.json`.

## What Steven has asked for

- It must **not look like a pinball game**: no flippers, no literal bumpers, no table furniture.
- Keep it **bouncy**, but the bounce should come from tension: strings that stretch, pull and let go, and things getting flung.
- The reference is *Overstrung*, in the `overstrung` folder of [`stevencasteel/barrack`](https://github.com/stevencasteel/barrack). The rules are in `src/sim/core.js`, the look of the string in `src/view/strings.js`.
- **Keep the good ideas and reuse the models and materials.** The catch and throw is a favourite.
- Arrows, with **Z**, **X** and **C** as the action buttons.
- Not wanted: annoying music, moths or butterflies, castles, maps, sailboats, a paper theme, an arena where nothing changes, or parts that do not belong together.

## A proposal, not yet agreed

Each creature has strung its land shut, and you play by stretching, plucking and snapping what holds it. Hold X to hook a string, pull back with the arrows while crystals gather in the bend, let go to fling them, or fling yourself. When a string snaps, the piece of land it held springs back. Each land is elastic in its own way.

Would stay: the six creatures, the five crystals, the materials, circling a creature. Would go: everything in `src/sim/table` and `src/view/table` that reads as pinball. First step, if agreed: one string in plain grey shapes, to find out whether stretching and letting go is fun by itself.

**Do not start building this until Steven agrees to it.**

## Likely bugs, not fixed

The first four come from reading the code and were not reproduced.

1. For a moment after a flipper launches the top, some thrown crystals pass through that flipper (`src/sim/table/flippers.ts`).
2. Breaking a knuckle of the Still while it holds you may not make it let go. The Clutch does let go.
3. Knuckles of the Still that fall with a broken one raise no `break` event, so probably no sound or score, and may grow back early.
4. The `hide` surface mixes up two distances, so its fine bumps are slightly wrong (`src/view/materials/surface-heights.ts`).
5. On phones, the list of keys on the pause screen sits outside its card.

## Not checked

Nobody has listened to the sound since the refactor, and speed was only measured on a machine without a graphics card.
