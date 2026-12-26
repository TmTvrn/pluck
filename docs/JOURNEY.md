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

## The Shy Garden, as it is built

Being thrown and being carried. The state of both lives beside the world (`src/bud/sim/state.ts`), fresh with every game.

- **Flowers that throw you** (`cups.ts`). Roll in, it gives under you for a blink, and you fly the way you push: onto a thief, into the next flower, over a hedge. Push back at once and you stay on the ground, unless a thief is there: then that is whom you mean. A throw at a thief finds him although you go on pushing, and coming down on one pays. In the air nothing touches you, you still steer, a ring shows where you will come down, and a dash is a dive. You land in a splash that bowls thieves over. `top.lift` is how high you are; while it is above 0 only the land moves you.
- **Winds full of pollen** (`winds.ts`). They carry you, tired thieves, pellets, and your bolts if those go roughly their way: that is how you shoot round a corner. Pushing against one always wins at once.
- **Thieves** (`thieves.ts`). The puffball is only tickled by bolts, a dash bounces off its down, and its sneeze blows everyone away: come down on it, or feed it something while it breathes in. The gardener is shut to everything: shove it into a flower, a bank or another thief, and it lies on its back. The kite hangs over your bolts: fire from inside its wind, or fly into it.
- **Tumble Bells** is about flowers, **Whisper Round** about a wind round a hill, **Pinwheel Lawn** about both. Hedges can be jumped with a flower, and every place can also be reached on foot.
- **The first minute**: up, then right. The first flower throws you over the hedge, the first wind carries you into a second flower, and that one throws you onto the first puffball. The spring of the bells lands you on the terrace, where the first gardener and the first kite are.
- **The Bud**: flowers at the rim stand open while it is shut, and fold while it is open. They throw you over its petals onto its head, and it flies open with fright; then shoot, ram, throw. Its shots lead you, bolts alone are weak, and blades skid far in its bowl, so that going round or standing and shooting costs you dearly. From its first wound on, a wind goes round between the grooves and turns with every breath. From the second on it sighs: hold on, use a groove, or let it blow you into a flower.

`node scripts/garden-shots.mjs` photographs all of it, and `test/bud/wanderer.ts` plays it.

## Charms

Between hollows you choose. When a hollow is yours, two charms rise beside its spring: roll over one, and it is yours for the rest of the journey. A charm changes how you play, never only a number: two different players end up with two different tops. Which ones are offered comes from the seed.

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
