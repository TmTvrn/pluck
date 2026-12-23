# UNSTILL

![The look](look.png)

## One sentence
You are a spinning top in a soft, crystalline, pinball world, winding yourself up on everything you hit, catching what the Holds throw and hurling it back until they let go.

## The world, and the one rule behind it
Here, **to spin is to be alive.** Something enormous wants everything to hold still. It has no name and never speaks a sentence; it only wants, one word at a time: *stay. keep. mine. hush.* Its organs have settled across the land. Each is a **Hold**: a soft rubber organ that drags things into orbit, grows crystal around whatever it catches, and never lets go. The crystals in its cells are captured motions: a push, a split, a bore, a burst, a mending. Around a Hold the land has gone still. Knock it loose and the land starts to move again: dunes roll, bumpers bob, crystals chime and turn. The last Hold is the whole thing put together, and it is not evil, only frightened of losing things.

No maps, castles, paper, boats, insects, music gimmicks, antennae, neon, space ships or text lore. If something in the world can be named from ours ("a tree", "a wave"), change it until it cannot. Odd, tactile, gorgeous, a little funny, a little tender.

## Material law
Everything is **matte** (cast rubber, flock, ribbed silicone, foam, weave, plaster, hide), **crystal** (cut, faceted, lit from inside when it matters), or **steel** (rails and you). It should look like a photograph of an impossible toy: real thickness, soft bevels, contact shadows, studio light. Matte is the world, crystal is power, steel is speed. No glow haze, no lines floating in air, no flat icons in the 3D scene.

## Colour law
- Each land has a two-hue ground (deep valley, warm or cool ridge), one contrasting Hold colour, one crystal accent. Rich but never even: big quiet areas, then a hit of colour.
- Locked roles everywhere: **ivory, steel and mint = you. Black glass with a red-hot core = lethal, cannot be caught. Yellow lamp = about to happen. Orange cube, pink trillion, blue shard, violet round, green clover = the five powers.** Lands never use these as decoration at full strength near play.
- Still land is a little desaturated and dim. Freed land is full colour and moving.
- Must read in greyscale.

## Spin
Spin is life, power and score multiplier in one meter (0..1). You start at 0.6. Bumpers, slings, spinners, flippers, hot catches and hits on an organ wind you up. Being struck knocks spin off. Above 0.8 you *sing*: throws are stronger and you shed sparks. It never drains by itself below 0.35, so waiting is safe but weak. At 0 you wobble, topple, and are set spinning again at the last safe rail with the Hold partly recovered.

## Moving
- **Rails**: steel grooves circling each Hold and scattered between them. Arrows are screen-relative and sticky (port from the paper game's ship.ts). Hold one and swing all the way round. Push outward from the outer rail to let go.
- **Free**: momentum, soft steering, real collisions with rubber and steel, and the pull of every awake Hold and well. Bouncing is the point: a good line through three bumpers should beat steering in a straight line.
- **Z surge**: a kick of speed. Next to a flipper, Z swings the flipper instead, which is much stronger.

## Catch, throw, wear
**X** held opens your field; crystals are caught, never black glass. Caught at the last moment is *hot*. Three at most. Release to throw. **C** while holding wears the last one.

| Power | Cut | Thrown | Worn |
|---|---|---|---|
| push (orange) | cube | breaks one cell, two when hot | a shell that takes one hit |
| split (pink) | trillion | shatters into three that ricochet | two orbiting blades |
| bore (blue) | long shard | goes through cells, one per point of strength | dash through anything |
| burst (violet) | round brilliant | blast; flings minions; launches you if close | a shockwave that clears glass |
| mend (green) | clover | stuns the organ | winds you up a lot |

## The Holds: one family
All share: an organ at the centre with hit points and phases; crystal-bearing cells that block, swell, fire and regrow; a pull; steel rails to ride; vulnerable only when it can be reached and is open; a wind-up before everything it does; and one word at a time.

| Hold | Land | Its pull | Cells | How it fights, how it opens |
|---|---|---|---|---|
| **Looker** (eye) | *Suede*: plum and coral flock dunes | gentle orbit | turning rings | Looks at you; cells in its gaze fire. Aims black glass; hit it then for double. |
| **Listener** (ear) | *Gill*: aubergine ribbed folds, pale mint | silence, then a yank toward your last loud act | a spiral shell with a rail that winds *inward* | Answers noise: surges, bumpers and breaks draw fire to where they happened. Stay quiet to pass, or throw its attention somewhere and ride the spiral in. |
| **Gulper** (mouth) | *Pith*: chartreuse and grey porous foam, salmon | inhales in long breaths, then blows | two crystal jaws of teeth that open and close | Breathing in, it drags everything toward it, bumpers' debris included: feed it something nasty. Breathing out, a gale of shots. |
| **Throb** (heart) | *Marrow*: oxblood lacquer and bone | beats: pull, push, pull, push | chambers orbiting on thick tubes | Pulse rings with gaps on every beat (visible, not musical). Pop chambers to change the beat; it opens on the skipped one. |
| **Clutch** (hand) | *Tendon*: slate and copper weave | grabs and flings | five fingers of knuckle cells | Fingers sweep, slam and fence you in; a caught top is thrown at bumpers. Break knuckles; the palm opens when it tries to make a fist. |
| **The Still** (all of it) | *Plaster*: white, colourless, gaining colour | all of them in turn | each organ's cells in one great shell | Three acts recalling the others. As it loosens, colour floods in. |

Suede first; then Gill, Pith, Marrow and Tendon in any order; then the Still.

## Pinball, everywhere
Pop bumpers, rubber slings, flippers, spinners, drop targets, saucers that hold you a beat and shoot you out, posts, steel rails, rollover lanes. Lamp inserts set in the ground chase toward where you should go. Combos: hits without touching a rail multiply. Clearing a bank of drop targets or a lane set pays out crystals or opens a shortcut. Score is shown, but spin is what matters.

## Controls
Arrows. **Z** surge / flip. **X** catch / throw. **C** wear. P pause, M mute.
