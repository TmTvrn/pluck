# The white world

The first land of the new PLUCK, by itself, polished from top to bottom. Open `white.html` (`npm run dev`, then `/white.html`).

**In one breath:** a blank porcelain land has fallen still. Thieves have sucked the colour out of it and carry it inside them. You are a spinning top. Break them and it bursts back out. In the middle sleeps the Still, who has most of it, and who builds a shield out of it, ring by ring, the more you hurt it.

The picture to aim for is [`still-a`](art-exploration/results/still-a.png). What we love in the others is marked on [this board](art-exploration/favourites/board.jpg).

## What Steven has decided

- **You never make colour.** Enemies suck it out of the land; it shows inside them; breaking them lets it out. Moving leaves no trail of it.
- **The Still starts bare**, and grows its shield, a ring at a time, as it takes damage.
- **Use a lot of Star Castle at its juiciest**: the circles, the warnings, how it attacks. See below.
- **A hollow is yours** once its last thief has burst: all its colour returns, your blades are whole, a ring of drops lands in its groove for a lap of honour, and a spring rises in the middle that throws you into the next groove (`sim/hollows.ts`, `view/springs.ts`).
- **Fighting** is three things: shoot, as in Star Castle; catch what is thrown at you and throw it back; and whirl round in grooves and slingshot out of them.
- **Never stuck.** Grooves help and never hold. Pushing a way takes you that way, at once, always. A test proves it: do not weaken it.
- **This boss is the homage to Star Castle.** The thing in the middle attacks through its own shield, and once you open a way in, it has a way out for the big attack. Later bosses keep a shield and each get a gimmick of their own: petals that open and shut, an alien tarantula you tug at and unravel.
- **Small creatures are set dressing**, up on the banks and around. They never get in the way.
- **Joyful, saturated, tactile, whimsical.** Calm empty space so that you always see yourself; blazing colour where you have won it back.
- **It breaks into little pieces**, blades of yours included. Lots of springs. Heavy juice, clear warnings, and a run of hits that climbs like a jackpot.
- **Not wanted:** anything that reads as pinball (bumpers, flippers, rails, lit arrows, table furniture), train track, castles, moths or butterflies, sailboats, a paper look, glowing wire grids, annoying music, words in the world.

## How it plays now

| Key | Does |
|---|---|
| Arrows | Move. Eight ways, full speed in under a third of a second |
| **C** held | Shoot. It finds what you are facing; in a groove it aims inward by itself. A bolt breaks in two on what it hits, and the halves count |
| **X** held, let go | Catch, then throw. A throw does three times a bolt, and stops the Still if it meets it winding up |
| **Z** | Dash. Out of a groove it is a slingshot. After about a second of whirling you glow: then it is a ram, which goes through thieves and shields and strikes the heart itself. Each piece of shield on the way weakens it |

- **Six blades are your health.** A blow knocks one off; it lands nearby and you can fetch it back. With none left, the next blow topples you: you rise 1.2 seconds later where you fell, whole, for a tenth of your points.
- **Points** (`sim/score.ts`, `ui/purse.ts`): good things fill a pot and drive a combo that multiplies it up to eight times. A pause of 2.8 seconds pays it out, a blow spills it. Winning a hollow or wounding the Still pays at once, with a prize on top: the jackpot. Bolts are worth little; near misses, brave catches, returns and rams a lot.
- **Spin is power, never health**: harder clashes. Grooves wind you up, and so does running on ground that has its colour back.
- **Colour is a tug of war.** What is left when you arrive is the shore, a pool round each thief that it is still drinking, and the Still's bowl. A thief near coloured ground sucks it up and gets brighter. Break it and it all bursts out.
- **The Still wakes with one great breath**: the colour of its whole bowl goes into it, and the fight begins on white. It is bare. Hurt it enough and it grows its first ring; the first wound makes it two, the second three. A new ring is born round its heart, pushes the others out, and shoves you clear of it. Break the outermost and one more grows, once for each wound. Three wounds free it, and all the colour floods back.
- **It breathes.** Each attack is one to three acts, and then it stands there panting, mouth open, heart showing, inside a mint ring that runs out: longer if you caught some of the attack, not at all if it hit you. Shut, bolts only chip at it and a ram loses most of its force; open, everything goes home. Bolts from far out arrive tired. Its shots lead you, so going round without a thought gets you hit. The attacks of each phase are a list in `tuning.ts`.
- **It attacks through its own shield**, and each attack has a colour and a mark on the ground:

| Attack | Mark | What it does | From |
|---|---|---|---|
| **Shot** | One orange lane | One fast shot; two, then three in a row after wounds | the start |
| **Fan** | Three orange lanes, later five | A spread | its first ring |
| **Motes** | Pink buds swell on the outer ring | They drop off and hunt you, swinging round to your side if you aim at them | the first wound |
| **Comet** | A wide violet lane, violet marks round its heart | Goes through everything. Shoot it and it shrinks and is shoved back; or catch it, and it is worth four. Stand still and you always get one | the first wound |
| **The big one** | A wide red lane, the colour sucked out of it | Two blades. Only when you have a clear line to its heart, which shows. Turn back, or ram it down the throat, which stops it | its first ring |
| **Turning** | Lime arrows round the rings | The whole shield goes the other way | the first wound |

- **On the way** are blank tops that duel you, rooted pods that spit something to catch, bearers behind a shield that only a throw, a dash or a shot from behind gets past, runners worth chasing, and springy stems that fling you.
- **Each hollow is a small arena** (`sim/thieves.ts`, `sim/hollows.ts`). Its thieves notice you together, attack in turns, and a second wave pops up when the first is nearly gone. Poppy Cup: feed a pod its own shot. Honeycomb: skittles. Fern Lake: skaters to cut off across the water.

### What comes from Star Castle

The last of it is the tag `archive/star-castle` (`git show archive/star-castle:src/view/telegraphs.ts`). Read `src/threats.ts` and `src/config.ts` for the habits and the numbers, `src/view/telegraphs.ts` for the warnings, `src/view/fx.ts` for the bursts, and `src/audio.ts`. Take the thinking, not the neon.

- **Aim, lock, act.** While it aims the rails are dashed and close in to the true width. When it locks they turn solid, never move again, and chevrons light one by one from its mouth toward you until the moment it comes. What the ground shows is exactly what will be hit: a test proves it.
- **One threat, one colour**, used for nothing else. Yours is mint.
- **A brave answer pays best.** There, shooting down a loaded barrel; here, throwing its own shot back while it winds up.
- **It answers habits.** Stand still, or hang about in one line, and it sends the thing that goes through walls.
- **Big moments stop, then crawl**: a few hundredths of a second dead still, then slow motion easing back (`feel.ts`).
- Still to bring over: the kick against the way you fire, muzzle flash and trails, debris that keeps the ring's own turning speed, red at the edge of the screen in danger, the staggered explosions of the castle's end, the hum that rises as it charges.

`npm test` includes bots that win it from the shore.

## The code

```
model (plain data, the contract) → sim (rules, 120 ticks a second, plain Node) → audio, ui, view
```

- `sim` never draws and never uses `Math.random`. Everyone else reads the world and its events, and never changes them.
- Each part may become a folder. `npm run layers` checks who imports whom.
- From the old code you may import `src/math`, `src/view/materials` (for `patchShader`) and `src/audio/synthesis`. Copy anything else you want, and tidy it.
- One idea, one file. Comments say why. No new dependencies without asking.

## Making it look real

Two of Steven's games are the reference, and they do different things.

**Box Battle's hero** (`src/art/characters/player.ts` and `src/art/paper/ink.ts` in [box-battle](https://github.com/TmTvrn/box-battle)) is drawn flat, and it is all worked out from numbers. Take the thinking and leave the paper:

- Wear is not even. A slow, large noise decides where a surface is low; specks gather there, and scuffs are the same noise stretched along the way the thing is handled.
- Damage shows where it happened. The edge that was hit is the edge that breaks, with a ragged bite and a fresh, bright face.
- It is one object with weight: it bends, tips to show its thickness, squashes from its feet, and its eyes lead.

**Overstrung's cast** is true PBR, built and path traced in Blender from numbers:

- Every material has colour, roughness, metalness and a normal map, and they agree with each other: a scratch is brighter, rougher and lower in the same place.
- Edges are rounded, always, and worn along the ridge. Hollows hold dirt or a deeper glaze. Polish varies by hand-sized patches.
- Occlusion and bounced light are baked; the key light and its shadows stay live, because things turn.

Here that means glazed porcelain: thick, soft-edged, faintly uneven, crazed with hairlines, warm where light passes through thin parts, and vivid colour under the glaze when it wakes. Make textures in code, or bake with Blender (`pip install bpy`) and commit both the script (`art/white/`) and the result (`public/white/`). Load them by a relative path (`import.meta.env.BASE_URL`).

**Budget for everything together:** 60 frames a second on an ordinary laptop, 220 draw calls, 1.2 million triangles, 8 MB to download. `renderer.info` tells you.

## Who owns what

Six Astra agents (**A1** to **A6**) have taken over most of it. **The list of who owns which file is in [`ASTRA.md`](archive/ASTRA.md#your-parts)**, and only there.

The first version was built by two Gemini agents, **P1** and **L1**, under the names P1 to P6 and L1 to L6. They keep sound, impact and bots (P1), and bursts, shots, warnings and streams of colour (L1). Only the owner edits a file. Anything else you need, ask for on your issue with a line that starts `NEED:`.

Shared, and anyone may add to them: your own block in `sim/tuning.ts`, a new line in `EventType`, a new scene in `scripts/white-shots.mjs`, a new test file `test/engine/<your id>.test.ts`.

## Working together

P1 and L1 each have a machine of their own; the six Astra agents work in the cloud under one lead ([how](archive/ASTRA.md#how-you-run)).

**Set up, once each.** `BASE` is `claude/admiring-mccarthy-5ttrt3`.

```bash
git fetch origin && git worktree add ../pluck-p1 -b white/p1 origin/claude/admiring-mccarthy-5ttrt3
cd ../pluck-p1 && npm ci
```

**Rules**

1. Push only to your own branch, `white/<id>`. Never to `main`, which publishes the game, nor to the base. No pull requests, unless your tool cannot push a branch ([`ASTRA.md`](archive/ASTRA.md)).
2. Commit small and push often, at least every half hour. Work that is not pushed does not exist.
3. **One heavy job at a time on each machine**, because you may share it. Browsers, Blender and the full test suite go through the lock: `flock /tmp/pluck-heavy npm test`. `white-shots.mjs` takes it by itself. While you wait, write code. Never leave a dev server or browser running.
4. Before you hand in: `npm run check`, `node --test "test/engine/*.test.ts"`, and look at your own pictures from `node scripts/white-shots.mjs <scenes>`. Really look, next to `still-a`.
5. Hand in with a comment on your issue: the commit, what changed in two or three lines, what you are unsure of, and any `NEED:`. The first line is `READY <commit>`.
6. The director merges, looks at the whole, and answers on the same issue with `MERGED` or `CHANGES`. Do not wait for it: carry on with your next piece, and do the fixes it asks for first.
7. Decide the small things yourself. If two ideas are equal, take the more playful one.
8. Nothing private in issues or commits: the repository is public.

**Rounds**

1. **Make it true.** Your part does what its issue asks, on its own.
2. **Make it one thing.** After the first merge: fix what clashes, answer the review.
3. **Make it sing.** Small motions, second glances, the last tenth.

## Seeing it in real play

`node scripts/white-run.mjs` lets the honest bot play a whole run and photographs it every few seconds, into `captures/white-run`. Posed scenes flatter us; look at this before you call a piece finished. `--skill=newcomer`, `--seed=3` and `--every=2` change the run.
