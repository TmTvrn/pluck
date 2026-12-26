# The journey

PLUCK is growing from one land into a whole game: a journey of lands, each with its own thieves, its own way of moving and one great creature to free. This page is the plan and the contract. The rules of play and taste in [`WHITE.md`](WHITE.md) hold for every land.

**In one breath:** you are a spinning top. Thieves have drunk the colour out of the world. In every land they fill one gentle creature with it until it is frightened and dangerous. Break the thieves, free the creature, and it throws you on to the next land.

## The lands

| | Land | Creature | What its fight is about | What moving there is about | From a thumbnail |
|---|---|---|---|---|---|
| 1 | The White World | The Still | Turning rings. Break a way in | Grooves: whirl, sling, ram | White porcelain, low gold sun |
| 2 | The Shy Garden | The Bud | Rhythm. It opens and shuts | Being tossed and carried: flowers that throw you, streams of pollen wind | Pale jade glaze in morning mist, tall soft flowers |
| 3 | The Loom | The Weaver, a shy giant spider from somewhere else | Tension. Tug its threads, unravel it | Threads: lean in, draw them back, let go | Dusk. Deep indigo lacquer, bright silk, lanterns |

Later lands follow the same recipe. A land lasts 6 to 12 minutes the first time: shore, three hollows or more with an idea each, a quiet stretch, the bowl.

**Every land must**
- teach one new thing in its first quiet minute, by itself, without words; then ask for it in three hollows, each in another way; then ask for all of it in the fight with its creature;
- bring at least two kinds of thief of its own, whose answer is the new thing, besides a few old friends;
- be known from a thumbnail, and still be another place in grey: other ground, light, shapes and way of moving;
- keep every promise of the first land: never stuck, clear warnings before every attack, what the ground shows is what is hit, you never make colour, small creatures are only scenery;
- have one landmark that draws you on, squeeze before it reveals, and leave quiet between the big moments;
- have a bot in its tests that wins it honestly, a random masher that never gets stuck, and a test of its new thing.

## Charms

Between hollows you choose. When a hollow is yours, two charms rise beside its spring: roll over one, and it is yours for the rest of the journey. A charm changes how you play, never only a number: two different players end up with two different tops. Which ones are offered comes from the luck of the journey.

- The rule of each is one entry in `src/white/sim/charms.ts`. What a charm may answer or listen to is in `hooks.ts`, its numbers are in `CHARM` in `tuning.ts`. A new one also needs a toy in `src/white/view/charms/models.ts`.
- They work in every land by themselves. A creature that wants to be frozen by the Snow Globe needs nothing: its time runs slower. A creature with its own thieves only has to put them in `world.foes`.
- A land without hollows offers none: raise them yourself with `raiseGifts` when something is won.
- Without charms the game plays exactly as it does without this system. Tests hold every pair together.

## Round the lands

`src/journey` holds everything round the playing. `journey.ts` decides what comes next and what is kept, `save.ts` keeps it (one versioned entry, a spare one, and whatever is broken is left out piece by piece), `shell.ts` shows the pages, `stage.ts` runs one land, `cover.ts` hides the making of one. A new land only needs its line in `places.ts`.

- **Restless**: a freed land again, faster and harder, with a medal of its own. All its numbers are in `RESTLESS` in `tuning.ts`; ask `world.way`.
- **Creatures**: `world.way === 'creature'` leaves out the thieves and starts at the last rest. A creature must be able to live without them.
- `node scripts/journey-run.mjs` walks every way on the real page with real keys. Run it after any change here.
- `white.html?qa=live` plays as always with `window.__white` beside it; `?qa=1` stands still and keeps nothing.

## How a land is built

```
src/white      the engine and the first land: movement, fighting, thieves, colour, points, picture, sound, words
src/<land>     a land: sim/ (its map, thieves, creature) and view/ (its look, plants, creatures)
src/journey    the order of the lands, travelling, what is saved
```

- **`Land`** (`src/white/model/land.ts`) is the map: floor, hollows, grooves, trails, stalks, where which colour sleeps. The creature is always at 0, 0. You come from the south, y downward.
- **`Country`** (`src/white/sim/country.ts`) is the land with everybody in it: who is there first, the second waves, its own `kinds` of thief, its `creature`, and `update` for whatever else goes on (wind, threads). `world.boss` is the creature's body, so that camera, sound, aim and warnings understand it.
- **`Scenery`** (`src/white/view/scenery.ts`) is its `Look` (clay, sun, air, sky, what is painted under the glaze) and its parts. Ground, light, hero, shots, warnings, drops, springs, effects and points come by themselves. A land draws its own kinds of thief itself.
- State of a land's own lives in its creature or in a module of its own that starts fresh with every new game, never in a global that survives one.
- `src/journey/places.ts` lists the lands. `white.html?land=garden` starts in one. `node scripts/white-shots.mjs` and `scripts/bud-shots.mjs` show how to photograph them.
- Everything the rest of the game needs to hear about is an event. New events go at the end of `EventType` with a comment, and need a sound and an effect, or must reuse ones that have them.

## Budget

For each land: 60 frames a second, 220 draw calls, 1.2 million triangles. Loading a land may take a second, not five.
