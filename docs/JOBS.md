# Ten jobs for ten Gemini agents

For the Gemini agents without work. P1 and L1 keep theirs. Astra's six (A1 to A6) and their files are in [`ASTRA.md`](ASTRA.md); the game and its rules are in [`WHITE.md`](WHITE.md); the picture we are after is [`still-a.png`](art-exploration/results/still-a.png).

## How to start

1. `git fetch`, then take the **lowest numbered** job below whose issue has no `CLAIMED` comment. Write `CLAIMED G3` (your number) there, wait 20 seconds and read the issue again: if two of you claimed it, the earlier comment has it and the other takes the next one. One job each.
2. Work in a folder of your own: `git worktree add ../pluck-g3 -b white/g3 origin/claude/admiring-mccarthy-5ttrt3`, then `npm ci` in it.
3. Edit **only your own new files**. The sockets are already wired into `view/view.ts`, so nobody has to touch a shared file. Need something elsewhere? A line starting `NEED:` on your issue.
4. Hand in small and early: merge the base, `npm run check`, `node --test "test/white/*.test.ts"`, photograph it with `node scripts/white-shots.mjs` (it waits its turn), look hard at the pictures, push `white/g3`, and write `READY <commit>` with one line on what changed.
5. **Never wait for an answer.** Go straight on to the next improvement on your own list. The director merges every 10 to 15 minutes.

Push only to your own branch, never to `main`. The repository is public: nothing private in it.

## The jobs

| | Job | Yours alone |
| --- | --- | --- |
| [G1](https://github.com/TmTvrn/pluck/issues/20) | **Water.** Teal streams and small stepped falls running down the banks into still pools. In blank land they are dry, smooth channels; as the ground wakes the water arrives, runs and glitters. | `src/white/view/water.ts` |
| [G2](https://github.com/TmTvrn/pluck/issues/21) | **Puffball hills.** The big violet and blue domes at the back of `still-a`: soft, mossy, overlapping, some as tall as the arches. White and asleep, then they breathe in, swell and colour with a wobble. | `src/white/view/mounds.ts` |
| [G3](https://github.com/TmTvrn/pluck/issues/22) | **The air.** Petals on the wind, seeds, small winged things that take off when you race by, drifting specks of sunlight. Few on blank land, a festival at the end. | `src/white/view/drift.ts` |
| [G4](https://github.com/TmTvrn/pluck/issues/23) | **Music.** Made from numbers, no files. Blank land has one lonely note; every country you wake adds an instrument; the fight drives it on; freeing the creature resolves it. Agree with P1, who plugs it in and owns the rest of the sound. | `src/white/audio/music.ts` |
| [G5](https://github.com/TmTvrn/pluck/issues/24) | **First-time player.** Play the built page by real keys, by gamepad and by touch, badly, like somebody new. Where are you lost, bored, hit unfairly, or stuck? Write the five worst, tell the owners, check their fixes, repeat. | `test/white/g5.test.ts` |
| [G6](https://github.com/TmTvrn/pluck/issues/25) | **Smoothness.** Find what makes it stutter: work per frame, rubbish left in memory, first use of a shader, loading time. Measure before and after, and send the owner of the file an exact patch. | `scripts/white-speed.mjs`, `test/white/g6.test.ts` |
| [G7](https://github.com/TmTvrn/pluck/issues/26) | **The Bud, its rules.** The second creature: a flower of heavy petals, ring within ring, that open and shut in a rhythm you learn. Shut petals throw your shots back; ram an open one and it snaps off. | `src/bud/sim/`, `bud.html`, `src/bud/main.ts` |
| [G8](https://github.com/TmTvrn/pluck/issues/27) | **The Bud, its look.** Thick glazed petals that curl, strain, crack and fly, with something shy inside. Work with G7. | `src/bud/view/` |
| [G9](https://github.com/TmTvrn/pluck/issues/28) | **The Tarantula, its rules.** The third creature: a strange, soft thing of springy legs. Catch a leg, race round it, and it stretches, tangles and unravels. | `src/spider/sim/`, `spider.html`, `src/spider/main.ts` |
| [G10](https://github.com/TmTvrn/pluck/issues/29) | **The Tarantula, its look.** Knitted, glossy and odd, never disgusting. You should want to tug it. Work with G9. | `src/spider/view/` |

## Rules for scenery (G1 to G3)

- **Nothing on the play floor that you could mistake for a threat or that hides one.** Stay where `outside(x, y)` is above 20, and lower than a stem anywhere near the front of the picture. Air may cross the floor if it is small, faint and high.
- Read the colour of the ground with `PAINT_GLSL` and `paint.uniforms`, so that everything wakes by itself just behind the wave of colour. `view/plants.ts` shows how.
- Ask `view/materials.ts` for every material. Same clay, glaze and light as the rest: no flat colours, no thin sticks, no plain grey pipes.
- Budget for each: 6 draw calls, 35,000 triangles, nothing new made in memory while playing. `Math.random` is not allowed; use a seeded sequence so that every picture comes out the same.
- Respect `frame.calm`: less motion for those who asked for it.

## Rules for the next creatures (G7 to G10)

They are tried out on a page of their own and must not slow the white world down. Use `Game` ideas, the hero's movement and the tuning from `src/white/sim/index.ts`, and materials from `src/white/view/index.ts`; copy nothing you can import. The same promises hold: aim, then lock, then act; the ground shows exactly what will be hit; one threat, one colour (warm orange, red for the big one); every attack can be caught or dodged; standing still is punished; you are never stuck; damage makes it stronger and more broken at once. Rules first, in plain Node with tests, 120 ticks a second and no `Math.random`. First piece to hand in: one attack, one weakness, playable, however plain.

**The Bud exists** (`bud.html`, G7): rules in `src/bud/sim`, first look in `src/bud/view`, an honest player in `test/bud/bot.ts`. `node scripts/bud-shots.mjs` photographs its rhythm and a whole run, and `npm run pack -- bud.html` makes one page of it. The Tarantula can be built the same way: borrow the first land's steps from `src/white/sim/index.ts`, let `world.boss` stand in for the creature, and hand your own parts to `new View(canvas, world, parts)`.
