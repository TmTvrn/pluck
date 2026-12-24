# The white world

The first land of the new PLUCK, by itself, polished from top to bottom. Open `white.html` (`npm run dev`, then `/white.html`).

**In one breath:** a blank porcelain land has fallen still. You are a spinning top. Where you spin, its colour comes back. In the middle sleeps the Still, behind three turning rings, and you wake the whole place by breaking through to its heart.

The picture to aim for is [`still-a`](art-exploration/results/still-a.png). What we love in the others is marked on [this board](art-exploration/favourites/board.jpg).

## What Steven has decided

- **Fighting** is three things: shoot, as in Star Castle; catch what is thrown at you and throw it back; and whirl round in grooves and slingshot out of them.
- **Never stuck.** Grooves help and never hold. Pushing a way takes you that way, at once, always. A test proves it: do not weaken it.
- **This boss is the homage to Star Castle.** The thing in the middle attacks through its own shield, and once you open a way in, it has a way out for the big attack. Later bosses keep a shield and each get a gimmick of their own: petals that open and shut, an alien tarantula you tug at and unravel.
- **Small creatures are set dressing**, up on the banks and around. They never get in the way.
- **Joyful, saturated, tactile, whimsical.** Calm empty space so that you always see yourself; blazing colour where you have been.
- **It breaks into little pieces**, blades of yours included. Lots of springs. Heavy juice, clear warnings, and a run of hits that climbs like a jackpot.
- **Not wanted:** anything that reads as pinball (bumpers, flippers, rails, lit arrows, table furniture), train track, castles, moths or butterflies, sailboats, a paper look, glowing wire grids, annoying music, words in the world.

## How it plays now

| Key | Does |
|---|---|
| Arrows | Move. Eight ways, full speed in under a third of a second |
| **C** held | Shoot. It finds what you are facing; in a groove it aims inward by itself |
| **X** held, let go | Catch, then throw. A throw does three times a bolt |
| **Z** | Dash. Out of a groove it is a slingshot |

- **Six blades are your health.** A blow knocks one off; it lands nearby and you can fetch it back. With none left, the next blow topples you, and you rise at the last resting place with the land's colour kept.
- **Spin is power, never health**: wider colour, harder clashes. Grooves and coloured ground wind you up.
- **The Still** warns, then throws a fan or two chasing motes through its rings. A clear line to you for half a second and it winds up the blast: two blades, and it wipes the colour in its path. Its heart shows while it winds up, and takes double. Break the outer ring and the others move out while a new one grows inside, once for each wound. Three wounds free it, and colour floods the land.
- **On the way** are blank tops that duel you, rooted pods that spit something to catch, and springy stems that fling you.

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

Only the owner edits a file. Anything else you need, ask for on your issue with a line that starts `NEED:`.

| | Owns | Files in `src/white` |
|---|---|---|
| **P1** | Moving, grooves, springy stems, camera | `sim/top.ts`, `sim/stalks.ts`, `view/camera.ts` |
| **P2** | Shooting, catching, throwing; keys, pad, thumbs; all words | `sim/fight.ts`, `sim/shots.ts`, `ui/` |
| **P3** | The Still and its rings, as rules | `sim/boss.ts`, `sim/rings.ts` |
| **P4** | Rivals, pods, one more foe, what a blow does to you | `sim/foes.ts`, `sim/hurt.ts` |
| **P5** | The land's shape, colour and what each colour does, opening, ending, bots | `model/land.ts`, `sim/paint.ts`, `test/white/support/` |
| **P6** | All sound, and the timing of impact | `audio/`, `feel.ts` |
| **L1** | Light, air, materials, the final lens, speed | `view/light.ts`, `view/materials.ts`, `view/lens/` |
| **L2** | You, and the rivals and pods | `view/hero.ts`, `view/foes.ts` |
| **L3** | The Still and its shield, as things to look at | `view/still.ts`, `view/shield.ts` |
| **L4** | Ground, banks, everything that grows | `view/ground.ts`, `view/plants.ts` |
| **L5** | Creatures on the banks, landmarks, the distance | `view/critters.ts`, `view/far/` |
| **L6** | Bursting, splashing, warnings, trails, shots | `view/effects.ts`, `view/shots.ts` |
| **Director** | The rest: `model`, `sim/game.ts`, `view/view.ts`, `main.ts` | |

Shared, and anyone may add to them: your own block in `sim/tuning.ts`, a new line in `EventType`, a new scene in `scripts/white-shots.mjs`, a new test file `test/white/<your id>.test.ts`.

## Working together

Two machines, six agents on each: **P** agents on one, **L** agents on the other.

**Set up, once each.** `BASE` is `claude/admiring-mccarthy-5ttrt3`.

```bash
git fetch origin && git worktree add ../pluck-p1 -b white/p1 origin/claude/admiring-mccarthy-5ttrt3
cd ../pluck-p1 && npm ci
```

**Rules**

1. Push only to your own branch, `white/<id>`. Never to `main`, which publishes the game, nor to the base. No pull requests.
2. Commit small and push often, at least every half hour. Work that is not pushed does not exist.
3. **One heavy job at a time on each machine**, because six of you share it. Browsers, Blender and the full test suite go through the lock: `flock /tmp/pluck-heavy npm test`. `white-shots.mjs` takes it by itself. While you wait, write code. Never leave a dev server or browser running.
4. Before you hand in: `npm run check`, `node --test "test/white/*.test.ts"`, and look at your own pictures from `node scripts/white-shots.mjs <scenes>`. Really look, next to `still-a`.
5. Hand in with a comment on your issue: the commit, what changed in two or three lines, what you are unsure of, and any `NEED:`. The first line is `READY <commit>`.
6. The director merges, looks at the whole, and answers on the same issue with `MERGED` or `CHANGES`. Check every 5 minutes. After `MERGED`, merge the base into your branch and take the next round in your issue.
7. Decide the small things yourself. If two ideas are equal, take the more playful one.
8. Nothing private in issues or commits: the repository is public.

**Rounds**

1. **Make it true.** Your part does what its issue asks, on its own.
2. **Make it one thing.** After the first merge: fix what clashes, answer the review.
3. **Make it sing.** Small motions, second glances, the last tenth.
