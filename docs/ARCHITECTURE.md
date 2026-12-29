# How the code is laid out

```
src/math        numbers: angles, easing, noise, seeded luck
src/shaders     our own lines among three's shaders
src/engine      what every land runs on
  model           plain data: the world, the land you are on, everything that can happen (events.ts)
  sim             the game itself, 120 ticks a second, in plain Node, never Math.random
  audio  view  ui what you hear, see and read. They read the world and its events and never change it
src/lands       garden, loom, wheel, pool, box: each a sim/ and a view/ of its own
src/games       carousel
src/journey     the way through it all: title, home, story, the Cup, saves, settings. Its main.ts starts the game
src/classic     the pinball game before this one, whole and by itself. A source of parts
desktop         the wrapper for Windows, macOS and Linux
test            the same folders as src. test/support holds what several use
scripts         photographs (shots, scene-sheet), walk-pages, measure, trace, checks. scripts/classic for the old game
docs/classic, docs/archive   pages about the old game, and handoffs whose work is done
```

## Rules

1. **A folder imports only from folders above it in `scripts/check-layers.ts`, through their `index.ts`.** Lands do not know each other. `npm run check` holds everybody to it.
2. **The simulation says what happened through events** (`tell`). Picture, sound and words react to them; nothing calls them.
3. **One idea, one file, named after it.** Numbers that decide how it feels go into that folder's `tuning.ts`.
4. **State of a land's own** hangs on its world, never in a global that outlives a game.
5. **Tidying must not change play.** `npm run trace` before and after; the codes are the proof.

## I want to...

| ...do this | Go here |
|---|---|
| Change how the top moves | `engine/sim/top.ts`, numbers in `engine/sim/tuning.ts` |
| Add a land | [How a land is built](JOURNEY.md#how-a-land-is-built), then one line in `journey/places.ts` |
| Add a thief | `kinds` of a land's `Country`; its body in that land's `view` |
| Add a charm | `engine/sim/charms.ts`, its toy in `engine/view/charms/models.ts` |
| Add a marble | One entry in `journey/deeds.ts` |
| Add a sound | A voice in its family in `engine/audio/voices`, and which event plays it in `engine/audio/cues.ts` |
| Change a page | Its file in `journey/pages`, its look beside it |
| Photograph something | `scripts/shots.mjs`, its scenes by land in `scripts/shots`; `scripts/scene-sheet.mjs` for how a scene moves |
| Change what is saved | `journey/save.ts`. Old saves must still load |
