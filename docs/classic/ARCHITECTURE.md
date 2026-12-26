# Architecture

PLUCK is a flat 2D game that happens to be drawn in 3D. One direction of dependency holds it together:

```
math → model → sim → camera, audio, ui, view → app → main.ts
         ↘ theme ↗ (colours and surfaces: view and ui only)
```

- **`src/math`** angles, easing, vectors, random numbers. Knows nothing about the game.
- **`src/classic/model`** the contract: plain data, no behaviour. Start reading here.
- **`src/classic/sim`** the game itself. Runs in plain Node at 120 ticks a second, never draws, never uses `Math.random`.
- **`src/classic/view`** shows the model with three.js and never changes it.
- **`src/classic/audio`**, **`src/classic/ui`**, **`src/classic/camera`** also only read the model and its events.
- **`src/classic/input`** turns keys, pads and thumbs into one `Intent`.
- **`src/classic/app`** wires it together: the clock, pausing, saving, the test hook.

## Rules

1. **A folder imports only from folders listed before it** in `scripts/check-layers.ts`, through their `index.ts`. That file is the folder's front door: if a name is not there, it is private. `npm run layers` checks this and is part of the build.
2. **The simulation tells the outside world what happened through `GameEvent`s.** Sound, effects and UI react to events; nothing calls them.
3. **One idea, one file, named after it.** Constants to tune sit at the top of the file that uses them.
4. **Files that play together sit together.** A new Hold is one file in `sim/holds`, one in `view/holds`, one entry in `sim/layout`.

## I want to...

| ...do this | Go here |
|---|---|
| Add a crystal power | One file in `sim/powers` like `push.ts`, one line in `power-behaviours.ts` |
| Add a kind of pinball part | How it acts: one file in `sim/table`, one line in `part-behaviours.ts`. How it looks: one file in `view/table/toys`, one line in its `index.ts` |
| Add a Hold | `sim/holds`, `view/holds`, and where it stands in `sim/layout/hold-specs.ts` |
| Move something on the table | `sim/layout`: each land has its own `table-*.ts` |
| Change how riding feels | `sim/movement/riding-tuning.ts` |
| Change what bursts, shakes or flashes when something happens | One entry in `view/effects/reactions` |
| Change what sounds when something happens | One entry in `audio/reactions` |
| Change a warning before an attack | One function in `view/effects/warnings/acts.ts` |
| Change a colour | `theme` |
| Change any words on screen | `ui/basics/words.ts` |

## Inside the simulation

```
layout → top → table → holds/grammar → holds/habits → holds → hostiles → movement → powers → world → game.ts
```

| Folder | Holds |
|---|---|
| `layout` | Where everything stands: lands, tables, roads, lamps. Data plus questions about it |
| `top` | What the player's top is, and what can be done to it: spin, strikes, grabs |
| `table` | Pinball parts: tracing, bouncing, flippers, wells, scoring |
| `holds/grammar` | What every Hold does: sleep and waking, wind-ups, swelling cells, aimed glass, damage, letting go |
| `holds/habits` | What more than one Hold does: hands, mouths, listening |
| `holds` | The six Holds, a file each: its tuning, its body, its moves |
| `hostiles` | Shots and minions |
| `movement` | How the top moves: riding rails, flying, bumping into things |
| `powers` | Catching, throwing and wearing crystals |
| `world` | The journey: opening lands, toppling, freeing, saving, lamps |

## Inside the view

```
materials → geometry → ground → stage → crystals → land, table, holds, actors, effects → view.ts
```

Every part of the picture is a `ViewPart` with the same two methods: `reset(world)` for a new game, and `update(frame, events)` for each frame. Anything drawn many times extends `InstancedDraw` in `geometry`. Anything that adds to a material's shader does it with `patchShader` in `materials`.

## Inside the sound and the UI

- **`audio`** `synthesis` makes every sound from nothing, `mixer` plays them, `layers` are the sounds that never stop, `reactions` answer events. `sound.ts` is the front.
- **`ui`** One component a file, with its own CSS: `hud` during play, `screens` around it. They write to the page only when a value changes.

## Vocabulary

| Word | Meaning |
|---|---|
| **Top** | You |
| **Hold** | An enemy: an **organ** in the middle, **cells** around it, some carrying a crystal |
| **Rail** | A steel circle or spiral to ride |
| **Field** | What X opens to catch crystals |
| **Bank** | Drop targets, lanes or crystals that pay out when all are cleared |
| **Spin** | Life, strength and score multiplier in one |
| **Awake, freed** | A Hold that has noticed you; a Hold that has let go |
