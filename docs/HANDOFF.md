# Handoff

Where things stand on 23 December 2026, for whoever picks this up next, person or AI.

## State

`main` holds everything. The game in it is **PLUCK** (called *Unstill* until 24 December), which replaced *TACET* and, before that, *Star Castle*. Both are still in the history (see the end of the README).

PLUCK is finished, tested and freshly refactored, but **its direction is about to change**. Treat it as a base of good parts, not as the design to polish.

Read [`ARCHITECTURE.md`](ARCHITECTURE.md) first: how the code is laid out, and where to go to change something. [`DESIGN.md`](DESIGN.md) describes the pinball version, so its look and rules are partly out of date.

## Before you push to main

**Every push to `main` publishes to the public**: GitHub Pages, and the itch.io page `stevencasteel/tacet`. Both still showed TACET when this was written, because the merge was made with `[skip ci]`. The next ordinary push to `main` replaces TACET with PLUCK in both places. Work on a branch until Steven says to publish. Publishing by hand: run *Deploy GitHub Pages* and *Publish to itch.io* from the Actions tab.

## The move

The repository is to be renamed `pluck` and moved to `TmTvrn`. Until then it is `stevencasteel/star-castle`. Afterwards:

- Point local copies at the new address: `git remote set-url origin https://github.com/TmTvrn/pluck.git`
- Check that the secret `ITCH_API_KEY` came along, and that Pages is set to deploy from GitHub Actions.
- The old Pages address does not redirect. Update the repository's website link and description, which still describe TACET.
- The itch.io page is separate, and stays at `stevencasteel/tacet` until it is renamed there and in `.github/workflows/itch.yml`.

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
| `npm run fingerprint` | A change left the play exactly as it was |
| `npm run pictures` | A change left the picture exactly as it was |
| `npm run pack` | Writes the whole game as one file, `releases/pluck.html` |

`npm run capture` and `npm run pictures` also need Playwright, which is not in `package.json`. How to use the last three is at the top of each script.

## What Steven has asked for

- It must **not look like a pinball game**: no flippers, no literal bumpers, no table furniture.
- Keep it **bouncy**, but the bounce should come from tension: strings that stretch, pull and let go, and things getting flung.
- The reference is *Overstrung*, in the `overstrung` folder of [`stevencasteel/barrack`](https://github.com/stevencasteel/barrack). The rules are in `src/sim/core.js`, the look of the string in `src/view/strings.js`.
- The other reference is the guide `docs/plans/park/theme-park-visual-design.md` in `TmTvrn/esper-elfy-bopis`, a private repository. What it means for this game is below.
- **Keep the good ideas and reuse the models and materials.** The catch and throw is a favourite.
- Arrows, with **Z**, **X** and **C** as the action buttons.
- Not wanted: annoying music, moths or butterflies, castles, maps, sailboats, a paper theme, an arena where nothing changes, or parts that do not belong together.

## What Overstrung does

- Hold fire and a wire flies out both ways, square to your aim, and bites the first edges it meets. A body that crosses it in flight cuts it.
- Keep holding and you hold its middle. Walk back and it draws into a V. The harder the pull, the slower you walk, and the more the wire trembles and brightens.
- Shots it catches slide to the crook. Let go and they are all thrown at once, faster the further you drew.
- Dash from a drawn string and you are the arrow.
- A string left standing bats shots back, stops walkers, sags when leaned on, and whips when cut. Its note comes from its length.

The gap in PLUCK: its bounces happen *to* you. You never load the tension yourself.

## What the theme park guide means here

- **Nothing on show may contradict the place.** Flippers and bumpers belong to a table, not to a living land.
- **Lands must differ in ground, light, silhouette and way of moving**, not only in props and colour. Ours share too much. Each should be known from a thumbnail, and still be distinct in grey.
- **Squeeze, then reveal.** A narrow way in makes the next view feel huge. One landmark draws you on, but is not visible from everywhere.
- **Leave quiet between the big moments**, with somewhere sheltered that looks out on something open.
- **Spend colour carefully:** about 60% main family, 30% second, and 10% accent saved for what matters.
- **Mix rhythms of movement:** something always moving, something now and then, something rare.
- Much of the guide assumes a visitor standing at eye level, and this camera looks down. Overhangs and reveals need a lower camera, or things passing close in front of it.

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
