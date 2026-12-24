# PLUCK

*Something is holding everything still. It missed you.*

![A spinning top riding steel rails around a rubber creature ringed with crystals](docs/play.png)

A browser action game about a spinning top in a soft, crystalline pinball world. TypeScript, three.js and Web Audio. Every model, texture and sound is made in code; only a typeface is imported.

## How it plays

- **Ride.** Steel rails circle every Hold. Hold an arrow and you swing all the way round. Push outward to let go.
- **Bounce.** Between them the world is a pinball table: bumpers, slings, flippers, wells, ramps. Everything you hit winds you up.
- **Spin is everything.** It is your life, your strength and your score multiplier. Run out and you topple.
- **Catch.** Hold **X** to catch the crystals a Hold throws. **Black glass can never be caught.** Catch one at the last moment and it is *hot*: stronger.
- **Throw it or wear it.** Let go of X to throw, or press **C** while holding to use the last one on yourself.
- **Free it.** Break through, hit the organ while it is open, and the land around it starts to move again.

| Crystal | Thrown | Worn |
|---|---|---|
| Push, orange cube | Breaks a cell | A shell that takes one hit |
| Split, pink trillion | Shatters into three | Orbiting blades |
| Bore, blue shard | Goes through cells | A dash through anything |
| Burst, violet round | Blasts a gap | A shockwave that clears glass |
| Mend, green clover | Stuns the organ | Winds you up |

There are six Holds, each the organ of one enormous thing: an eye, an ear, a mouth, a heart, a hand, and then all of it.

## Controls

Arrows ride and steer. **Z** surge, or flip a flipper. **X** catch and throw. **C** wear. `P` pause, `M` mute. Gamepads and touch work too.

## Working on it

```bash
npm ci && npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Physics, parts, fights, layout and sound checks, plus a bot that plays the whole game to the ending |
| `npm run balance` | How three skill levels of bot fare against each Hold |
| `npm run check` | Formatting, folder layers and types |
| `npm run build` | All of `check`, then bundle to `dist/` |
| `npm run capture` | Plays every fight in a real browser and photographs it into `captures/` (needs Playwright) |
| `npm run pack` | The whole game in one HTML file, `releases/pluck.html` |
| `npm run fingerprint` | A hash of everything that happens in play. The same before and after a change means the same game |
| `npm run pictures` | Eight fixed moments, to compare before and after a change (needs Playwright) |

[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) shows how the code is laid out and where to go to change something. [`docs/DESIGN.md`](docs/DESIGN.md) holds the world, the material and colour laws and the rules. [`docs/PLAYTEST.md`](docs/PLAYTEST.md) is what to look for when playing. The materials can be seen on their own at `/lookdev/` while the dev server runs; that page is not part of the build.

## Archive tags

- [Star Castle](https://github.com/TmTvrn/pluck/tree/archive/star-castle) — `archive/star-castle`
- [TACET](https://github.com/TmTvrn/pluck/tree/archive/tacet) — `archive/tacet`
- [The Folded Sky](https://github.com/TmTvrn/pluck/tree/archive/folded-sky) — `archive/folded-sky`
- [Pluck pinball](https://github.com/TmTvrn/pluck/tree/archive/pluck-pinball) — `archive/pluck-pinball`
