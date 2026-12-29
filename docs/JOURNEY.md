# The journey

PLUCK is a journey of lands, each with its own thieves, its own way of moving and one great creature to free. This page says what is in it and what every land must do. The rules of play and taste in [`WHITE.md`](WHITE.md) hold for every land.

**In one breath:** you are a spinning top. Thieves have drunk the colour out of the world. In every land they fill one gentle creature with it until it is frightened and dangerous. Break the thieves, free the creature, and it throws you on to the next land.

## The lands

| | Land | Creature | What its fight is about | What moving there is about | From a thumbnail |
|---|---|---|---|---|---|
| 1 | The White World | The Still | Turning rings. Break a way in | Grooves: whirl, sling, ram | White porcelain, low gold sun |
| 2 | The Shy Garden | The Bud | Rhythm. It opens and shuts | Being tossed and carried: flowers that throw you, streams of pollen wind | Pale jade glaze in morning mist, tall soft flowers |
| 3 | The Loom | The Weaver, a shy giant spider from somewhere else | Tension. Tug its threads, unravel it | Threads: lean in, draw them back, let go | Dusk. Deep indigo lacquer, bright silk, lanterns |
| 4 | The Wheelhouse | Lump, a heap of clay that would like to be a pot | Turning. It hides behind coils of clay on its own wheel: carve them, or spin it dizzy | Wheels: run round the rim until everybody flies | Buff clay, turquoise sky, brick kilns with fire in their mouths |
| 5 | The Moon Pool | Gulp, who has drunk everything and is still thirsty | Falling. Moons circle it: knock them out of their round, into it | Whirlpools: fall in at the edge, come out twice as fast. Shots bend too | Night. Black wet rock, glowing water, one huge moon |
| 6 | The Music Box | Old Hum, the oldest humming top there is, afraid of falling over. That is what all the colour was for | Leaning. Its blades stop everything, but not under its high side. In the end it lies there, and you run round it until it spins again | Chimes: roll over a whole row and its chord bowls everybody over | Daybreak. Rose lacquer, gold scrolls, a drum with pins as tall as towers |

Later lands follow the same recipe. A land lasts 6 to 12 minutes the first time: shore, three hollows or more with an idea each, a quiet stretch, the bowl.

**Every land must**
- teach one new thing in its first quiet minute, by itself, without words; then ask for it in three hollows, each in another way; then ask for all of it in the fight with its creature;
- bring at least two kinds of thief of its own, whose answer is the new thing, besides a few old friends;
- be known from a thumbnail, and still be another place in grey: other ground, light, shapes and way of moving;
- keep every promise of the first land: never stuck, clear warnings before every attack, what the ground shows is what is hit, you never make colour, small creatures are only scenery;
- have one landmark that draws you on, squeeze before it reveals, and leave quiet between the big moments;
- have a bot in its tests that wins it honestly, a random masher that never gets stuck, and a test of its new thing.

## The Shy Garden

Being thrown and being carried. The state of both lives beside the world (`src/lands/garden/sim/state.ts`), fresh with every game.

- **Flowers that throw you** (`cups.ts`). Roll in, it gives under you for a blink, and you fly the way you push: onto a thief, into the next flower, over a hedge. Push back at once and you stay on the ground, unless a thief is there: then that is whom you mean. A throw at a thief finds him although you go on pushing, and coming down on one pays. In the air nothing touches you, you still steer, a ring shows where you will come down, and a dash is a dive. You land in a splash that bowls thieves over. `top.lift` is how high you are; while it is above 0 only the land moves you.
- **Winds full of pollen** (`winds.ts`). They carry you, tired thieves, pellets, and your bolts if those go roughly their way: that is how you shoot round a corner. Pushing against one always wins at once.
- **Thieves** (`thieves.ts`). The puffball is only tickled by bolts, a dash bounces off its down, and its sneeze blows everyone away: come down on it, or feed it something while it breathes in. The gardener is shut to everything: shove it into a flower, a bank or another thief, and it lies on its back. The kite hangs over your bolts: fire from inside its wind, or fly into it.
- **Tumble Bells** is about flowers, **Whisper Round** about a wind round a hill, **Pinwheel Lawn** about both. Hedges can be jumped with a flower, and every place can also be reached on foot.
- **The first minute**: up, then right. The first flower throws you over the hedge, the first wind carries you into a second flower, and that one throws you onto the first puffball. The spring of the bells lands you on the terrace, where the first gardener and the first kite are.
- **The Bud**: flowers at the rim stand open while it is shut, and fold while it is open. They throw you over its petals onto its head, and it flies open with fright; then shoot, ram, throw. Its shots lead you, bolts alone are weak, and blades skid far in its bowl, so that going round or standing and shooting costs you dearly. From its first wound on, a wind goes round between the grooves and turns with every breath. From the second on it sighs: hold on, use a groove, or let it blow you into a flower.

`node scripts/shots.mjs --land=garden` photographs all of it, and `test/lands/garden/wanderer.ts` plays it.

## Charms

Between hollows you choose. When a hollow is yours, two charms rise beside its spring: roll over one, and it is yours for the rest of the journey. A charm changes how you play, never only a number: two different players end up with two different tops. Which ones are offered comes from the luck of the journey.

- The rule of each is one entry in `src/engine/sim/charms.ts`. What a charm may answer or listen to is in `hooks.ts`, its numbers are in `CHARM` in `tuning.ts`. A new one also needs a toy in `src/engine/view/charms/models.ts`.
- They work in every land by themselves. A creature that wants to be frozen by the Snow Globe needs nothing: its time runs slower. A creature with its own thieves only has to put them in `world.foes`.
- Every charm must do something to a creature too, not only to thieves. `test/engine/charms.test.ts` holds each of them to it.
- The spring waits until you have seen the two charms. Stay on it for 6 seconds and it throws you on all the same.
- Medals ask for `SCORE.alone` of the usual points where there is only a creature. A land can say its own share with `medals`.
- A land without hollows offers none: raise them yourself with `raiseGifts` when something is won.
- Without charms the game plays exactly as it does without this system. Tests hold every pair together.

## Ring out!

A thief knocked `HOLLOW.out` or farther from the middle of its hollow bursts, however much was left of it ("Ring out!", `ring-out`, 300 in the pot). It is the best answer to somebody with a shield, and it means that nobody ever has to go and look for the last one. Nobody walks out by itself: `test/engine/ring-out.test.ts` watches every land for that. Runners, pods and those along the road are not counted.

## Duels

In a side room of every land lies a dish (`Land.dish`: where, how wide, whose). Send its thieves away and a rival top drops in: Pip, Posy, Twill, Clank, Drip or Tick, each with a hat and a trick of its own (`RIVALS` in `src/engine/sim/duel.ts`). Nobody is hurt in a duel. Whoever is hit flies, every hit makes them looser, and over the rim is out. The rim keeps whoever is only rolling; lean on it for a second and it lets you go. While it takes aim it stands firm. Dodge the dash and it totters on the edge: that is the moment. It has three falls and as many blades. Beaten, it pays points, all your blades and two charms to choose from. `test/engine/duel.test.ts` has bots with good and with new hands beat all six; new ones now and then go out once or twice, which costs nothing.

Keep a dish clear of springs, silk, flowers that toss you and stalks: `r + 50` round it.

A rival you have beaten moves in at home (`Saved.outdone`, `Lodger` in `src/journey/home/home.ts`): it potters about in its slice of colour, flies when you bump into it, and pays you back once.

## The Cup, and Two Tops

`src/journey/cup`: one great dish on an island, under Games on the title. The Cup sends all six rivals, one after another. You have three falls; beat the six and one is forgiven. Then they come again: quicker, with more dashes at a time, on a plate that turns, melts away or is of ice (`Dish.floor`). Those you have beaten sit in the front row. Two Tops gives the other top to whoever sits beside you: WASD and Space against arrows and Enter, keys against a gamepad, or two gamepads (`Hands.second`). Best of five falls, both of you with the same strength; `test/journey/cup.test.ts` has bots play both sides and checks that neither side has the better of it.

## Marbles

27 things worth doing at least once, each a glazed marble in a tray on the title page (`src/journey/deeds.ts`). A dent in the
tray says how its marble is earned, so the tray is a list of tricks to try. Most are seen happening (`Onlooker` reads the
events of the land you play), the rest are read from the save, so whoever did it before has it too. One rolls in at the upper
left with three rising taps, never during a scene, and not in Two Tops. The names in `DEED_IDS` never change: they are in
people's saves, and Steam can take them over as achievements.

## Nesting dolls

`src/engine/sim/doll.ts` and `src/engine/view/dolls.ts`, for any land: put `doll` in its `kinds`, `new Dolls(scene)` in its
view and `{ kind: 'doll', life: dollLife(2) }` in a wave. A round wooden thief with a smaller, quicker one inside, and one
more inside that. It leaps at where you stand (a mark shows where it comes down) and reels after its last leap. One waits in
the last hollow of every land after the first.

## The Carousel

`src/games/carousel`, the endless ride. It is not on the way anywhere: its button comes to the title once a creature is free.
Seven striped floors, six in a ring and the crown in the middle, each with the toy of one land: rings, flowers, the
wheel, threads, whirlpools, chimes. Roll onto a floor and its thieves come up in waves; the spring throws you to the next
one, where there are more of them. Two charms after each round, but only one blade grows back. The third fall ends the
ride; the first whole turn gives one fall back. A blade that is knocked off lies there for ever shorter before it breaks
(`lasts`): without that a ride never ended. In the bots' hands new players get to round 15 to 28, good ones past 34. What
counts is the round you reached.

It may borrow from every land and no land may borrow from it. Its numbers are in `src/games/carousel/sim/tuning.ts`. A country
without a creature uses the hooks `waiting`, `heat`, `sign` and `verdict` in `src/engine/sim/country.ts`.

## Round the lands

`src/journey` holds everything round the playing. `journey.ts` decides what comes next and what is kept, `save.ts` keeps it (one versioned entry, a spare one, and whatever is broken is left out piece by piece), `shell.ts` leads from one place to the other, `pages/` has a file for every page, `stage.ts` runs one land, `cover.ts` hides the making of one. A new land only needs its line in `places.ts`.

- **Restless**: a freed land again, faster and harder, with a medal of its own. All its numbers are in `RESTLESS` in `tuning.ts`; ask `world.way`.
- **Creatures**: `world.way === 'creature'` leaves out the thieves and starts at the last rest. A creature must be able to live without them.
- `node scripts/walk-pages.mjs` walks every way on the real page with real keys. Run it after any change here.
- `white.html?qa=live` plays as always with `window.__white` beside it; `?qa=1` stands still and keeps nothing.

## The story, and home

- **A scene** (`src/journey/story/theatre.ts`) looks through the camera, holds the land still or plays your hands, and dresses creatures for the length of one picture. Whatever it touched is put back before the next tick, so the game never notices. Any button ends it; arrows do not, because they are held all the time. Calm motion gives every scene a path of its own that never turns or flies.
- **How it began** (`opening.ts`): plays after the first Begin, and from the title ever after. **Meeting** (`meeting.ts`): 2.9 seconds, once for each creature (`met` in the save). **Free** (`freeing.ts`, `wave.ts`): a slow last blow, once round it while the colour runs out, thieves blown up like corks. **The dance** (`dance.ts`): the end of the journey, with the credits.
- **Home** (`src/journey/home`) is a small land of its own: `land.ts` where everything lies, `home.ts` how it plays, `view` what it looks like. The title stands before it. Whoever is free lives there: the very same creature as in its land, small, in a little world of its own (`view/folk.ts`). A new one moves in the first time you come (`housed`). Roll into a gate to travel.
- `node scripts/scene-sheet.mjs --land=pool,box meeting freeing` lays a scene out on one sheet; `home`, `few`, `opening` and `dance` are there too.

## How a land is built

A land is a folder in `src/lands`: `sim/` is its map, thieves and creature, `view/` its look, plants and bodies.

- **`Land`** (`src/engine/model/land.ts`) is the map: floor, hollows, grooves, trails, stalks, where which colour sleeps. The creature is always at 0, 0. You come from the south, y downward.
- **`Country`** (`src/engine/sim/country.ts`) is the land with everybody in it: who is there first, the second waves, its own `kinds` of thief, its `creature`, and `update` for whatever else goes on (wind, threads). `world.boss` is the creature's body, so that camera, sound, aim and warnings understand it.
- **`Scenery`** (`src/engine/view/scenery.ts`) is its `Look` (clay, sun, air, sky, what is painted under the glaze) and its parts. Ground, light, hero, shots, warnings, drops, springs, effects and points come by themselves. A land draws its own kinds of thief itself.
- State of a land's own lives in its creature or in a module of its own that starts fresh with every new game, never in a global that survives one.
- `src/journey/places.ts` lists the lands. `white.html?land=garden` starts in one. `node scripts/shots.mjs --land=garden` photographs it; its scenes are in `scripts/shots`.
- Everything the rest of the game needs to hear about is an event. New events go at the end of `EventType` with a comment, and need a sound and an effect, or must reuse ones that have them.

## Budget

For each land: 60 frames a second, 220 draw calls, 1.2 million triangles, shadows included. Loading a land may take a second, not five.

- `node scripts/measure.mjs` counts all of it in every land and place, with pictures, and fails when a land is over. `--top=12` says which line of code drew the most. `--play` plays every hollow and the creature, and fails when a shader had to be made on the way: that is a moment in which the picture stands still.
- **Rows** (`InstancedMesh`) may be as long as the land. `src/engine/view/thrift.ts` draws only those in view and those whose shadow falls into it. A shader that carries its things far from where their matrix says must tell it: `userData.reach`, or `userData.isEverywhere`.
- **What turns up later** (a thief, a shield, a mark on the floor) is made once behind the cover: give the part a `rehearse()` that yields one of each. Thieves share their shapes and fuse what never moves through `Stock`. Textures that only a shader knows of are given back in `dispose()`.
- **The card's time goes into pixels, not triangles.** A frame is 0.3 to 0.6 million triangles, 0.05 to 0.16 of them for the shadow map, which is drawn anew every time because the top never stands still. The floor lies under every pixel of play and costs the most of all. So: whatever is added to `ground.ts` is paid for by the whole screen; put it behind an `if` where it does not show, and take noise from `NOISE_GLSL` in `src/shaders`, never from sines. It is drawn after everything solid (`renderOrder` 10, the sky 20), which spares about 15 % of it in play. Solid things keep writing depth and stay below 10.
- **The film** is read once by the print and four times by each pixel of the bloom, which has a sixteenth as many. No smaller copies, no depth kept. Glass and smoke have no triangles where they are not seen.
- **The picture finds its own level** (`view/lens/quality.ts`): eight steps from soft and plain to twice as sharp. It goes down soon, comes up late, and does not try again soon what has failed. Settings can hold it on Low or High, `?quality=high` in the address too.
- **Feeding the picture** costs little as long as whatever stands still costs nothing. A scene has about 300 things, and going through all their places takes far less time than any single part that does its work anew for everybody. So a part leaves alone what is farther than `IN_SIGHT`, or put away, and remembers how high a still thing stands (`heightAt` asks every stretch of floor).
- **What goes to the card**: 50 to 90 kB of places in a picture, and the paint (31 kB) only when a square of it shows a change. Set `needsUpdate` as you like: `thrift.ts` sends no more of a row than it shows. The threads of the Loom are the exception, about 700 kB.
- **The rules** run twice in a picture. The dear things there are distances (`Math.hypot`) asked of everybody by everybody, and lists made anew each time. Compare one number first, and keep what does not change: the paint asks only squares that still have something to give. `node --cpu-prof scripts/trace.ts` says where the time goes.
- **Round the picture** (sound, words, `src/journey`) a frame costs about 0.05 ms of our own code (measured in Node, without the
  browser's part). Three rules keep the browser's part small. **Sound is made in advance**: over a second of work, done by `audio/bakery.ts` a quarter of a millisecond at a
  time from the title on; a new voice or tone is in it by itself. **What moves on the page moves by `transform` and
  `opacity`** on a layer of its own; no gradient, filter or shadow over much of the screen may change while you play.
  **Nothing asks the page how large something is** during a frame: `SCREEN` in `ui/screen.ts` knows the window, and a
  thing's own size is looked up when it changes.
- **Out of sight it rests**: a hidden tab draws nothing and its sound is suspended, a page over the game holds it still, and
  the cover is taken out of the page once it has faded.

## Time and hands

- The game runs 120 ticks a second whatever the screen does. `src/journey/pace.ts` shows the moment between the last two ticks: a new number that moves evenly belongs in its list `MOVES`. While a picture is drawn the world holds those numbers, afterwards its own again. Nothing in a view may write into the world.
- A press waits a few ticks for its moment (`WAITS` in `src/engine/feel.ts`). Standing still after a blow uses none of that.
- The gamepad is in `src/engine/ui/pad.ts`, what it makes you feel in `RUMBLE` in `src/engine/feel.ts`.
- `desktop/` is the game in a window of its own, for Steam. Its README says how to build it.
