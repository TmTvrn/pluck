# Architecture

UNSTILL is a flat 2D game that happens to be drawn in 3D. One direction of dependency holds it together:

```
math → model → sim → camera, audio, ui, view → app → main.ts
         ↘ theme ↗ (colours and surfaces: view and ui only)
```

- **`src/math`** angles, easing, vectors, random numbers. Knows nothing about the game.
- **`src/model`** the contract: plain data, no behaviour. Start reading here.
- **`src/sim`** the game itself. Runs in plain Node at 120 ticks a second, never draws, never uses `Math.random`.
- **`src/view`** shows the model with three.js and never changes it.
- **`src/audio`**, **`src/ui`**, **`src/camera`** also only read the model and its events.
- **`src/input`** turns keys, pads and thumbs into one `Intent`.
- **`src/app`** wires it together: the clock, pausing, saving, the test hook.

## Rules

1. **A folder imports only from folders below it**, through their `index.ts`. That file is the folder's front door: if a name is not there, it is private. `npm run layers` checks this and is part of the build.
2. **The simulation tells the outside world what happened through `GameEvent`s.** Sound, effects and UI react to events; nothing calls them.
3. **One idea, one file, named after it.** Constants to tune sit at the top of the file that uses them.
4. **Files that play together sit together.** A new Hold is one file in `sim/holds`, one in `view/holds`, one entry in `sim/layout`.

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

Every part of the picture has the same two methods: `reset(world)` for a new game, and `update(frame, events)` for each frame.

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
