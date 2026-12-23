# The Folded Sky

*The Eyes folded up the sky so nothing could leave. They missed a corner.*

![A paper ship riding a groove around a castle with a living Eye at its centre](docs/play.png)

A browser action game about swinging round paper fortresses, catching what they fire at you, and throwing it back into the Eye. TypeScript, Canvas 2D and Web Audio. Every shape and sound is made in code; only a typeface is imported.

## How it plays

- **Ride.** Castles are ringed by grooves. Hold an arrow and you swing all the way round.
- **Catch.** The Eye looks at you, and the cells in its line of sight swell and fire what they hold. Hold **X** to open your net. **Red can never be caught.** Catch something at the last moment and it is *hot*: stronger.
- **Throw it or wear it.** Let go of X to throw everything at the castle, or press **C** while holding to use the last one on yourself.
- **Break in.** Broken cells take their attack with them and open a way to the Eye. Hit it while it takes aim for double.
- **Let go.** Push away from the castle and you sling off across the sky. **Z** surges. Latch on to any groove you pass.

Close an Eye and a fold of the sky opens. Six Eyes, five countries, twelve lost scraps of the map.

| Power | Thrown | Worn |
|---|---|---|
| Slug, orange | Breaks a cell | A plate that takes one hit |
| Split, pink | Splinters into the neighbours | Orbiting blades |
| Drill, blue | Bores through walls | A dash through anything |
| Bomb, violet | Blasts a gap | A ring that clears shots |
| Mend, green | Stuns the Eye | Restores a light |

## Controls

Arrows ride and steer. **Z** surge, **X** net and throw, **C** wear. `Tab` map, `P` pause, `M` mute. Gamepads and touch work too.

## Working on it

```bash
npm ci && npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Rules, geometry, map, colour and sound checks, plus a pilot that flies the whole journey to the ending |
| `npm run balance` | How three skill levels of bot fare against each Eye |
| `npm run build` | Typecheck and bundle to `dist/` |
| `npm run capture` | Flies the journey in a real browser and photographs it into `captures/` (needs Playwright) |

[`docs/DESIGN.md`](docs/DESIGN.md) holds the story, the colour law and the rules. `src/types.ts` is the contract between modules: `src/sim` changes the world and never draws, `src/view` draws it and never changes it. Fights are data in `src/sim/wardens.ts`; the map is data in `src/sim/places.ts`.

## Where it came from

This repository has held two earlier games, both in its history: *Star Castle*, a vector shooter (`06be02e`, notes in [`docs/archive`](docs/archive)), and *TACET*, a cut-paper music game (`0694306`). This one takes the shooter's rings, cannon, drones and impact, the second game's paper and catching, and the colour law of its sibling [Box Battle](https://github.com/stevencasteel/boxbattle).
