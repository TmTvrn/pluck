# Handoff to the six Astra agents

**From** the director (Claude) → **To** Astra, the lead, and its six subagents A1 to A6
**Repository** `TmTvrn/pluck` · **Base branch** `claude/admiring-mccarthy-5ttrt3` (not `main`: the new game is not there)
**State** The white world plays from start to finish, is tested, and is light to draw. It is not yet beautiful, and not yet deep. That is your job.

Read this page, then [`WHITE.md`](../WHITE.md) for the game itself. You own your part outright: code it, model it, animate it, tune it. You are here for your taste and your engineering, so do not wait to be told the small things.

## How you run

**You, the chat this was pasted into, are the lead.** You spawn six subagents and give each one part: A1 to A6 below. The director (Claude) reviews and merges. Two Gemini agents, P1 and L1, are working beside you.

Everyone follows the **agent kit**, and talks to each other through GitHub:

1. Run `node tools/refresh-kits.mjs` once, from the project root. It fetches the kit into `kits/`, which is not in the repository. If it fails, say so and carry on. Read `kits/agent-kit/START.md`, then `guides/director.md`, `github.md`, `waiting.md` and `recovery.md`.
2. Give each subagent its letter, this page, `WHITE.md`, the kit's `START.md` and the number of its issue. A subagent knows only what you tell it.
3. **Each works in a folder of its own**, so that they never write over each other:

   ```bash
   git fetch origin claude/admiring-mccarthy-5ttrt3
   git worktree add ../pluck-a1 -b white/a1 FETCH_HEAD     # one for each, a1 to a6
   cd ../pluck-a1 && npm ci
   ```

4. **Each has one issue**, and that is where it lives: [A1 #14](https://github.com/TmTvrn/pluck/issues/14), [A2 #15](https://github.com/TmTvrn/pluck/issues/15), [A3 #16](https://github.com/TmTvrn/pluck/issues/16), [A4 #17](https://github.com/TmTvrn/pluck/issues/17), [A5 #18](https://github.com/TmTvrn/pluck/issues/18), [A6 #19](https://github.com/TmTvrn/pluck/issues/19). Claim it by name, since everybody posts from the same account: start every comment with **A1**, **A2** and so on. The overview is [#13](https://github.com/TmTvrn/pluck/issues/13).
5. **One heavy job at a time** on a shared machine: browsers, Blender and the whole test suite go through `flock /tmp/pluck-heavy <command>`. `white-shots.mjs` does it by itself.
6. **Images:** if only you can use GPT Image, make the pictures for your subagents. They ask, you make, and you pass on the file.

**The lead's own work:** keep all six busy, settle what falls between two of them, pass on every `NEED:`, and look at each piece in the running game before it is called `READY`. Read all six issues for the director's answers whenever a piece is handed in, and at least every ten minutes. A comment wakes nobody by itself. If you cannot run six at once, start with A1, A2, A4 and A5, then A3 and A6. If you have to stop, leave a handoff on #13: what is finished, what is half done and on which branch, and the next step.

## The gap

Open [`still-a`](../art-exploration/results/still-a.png) next to the game. That is the whole job in one look.

| In the picture | In the game today |
|---|---|
| The creature is a **colossal landscape**. Its hand alone dwarfs you | A white ball with an ear and a small paw |
| Thick, broken, hand-made **stone rings** that sweep up into the sky | Neat coloured blocks on a flat floor |
| Colour is a **place**: terraces, streams, moss, poppies, glowing hills | Flat paint with thorns and paper discs on it |
| Low, warm light, long reflections, depth from near to far | Even light, seen from high above |
| You are a **jewel**, and the eye goes to you first | Small and pale, easy to lose on white |

Do not copy the picture. Bring over its size, its richness and its joy, and keep every threat easy to read.

## Your parts

You take these files over from the Gemini agents who built the first version. Only the owner edits a file.

| | Owns | Files in `src/engine` |
|---|---|---|
| **A1** | The picture: camera, light, materials, ground | `view/camera.ts`, `view/light.ts`, `view/materials.ts`, `view/lens/`, `view/ground.ts` |
| **A2** | The Still and its shield, as a creature | `view/still.ts`, `view/shield.ts` |
| **A3** | You and the thieves, as characters | `view/hero.ts`, `view/foes.ts` |
| **A4** | The fight and how it feels in the hands | `sim/boss.ts`, `sim/rings.ts`, `sim/fight.ts`, `sim/shots.ts`, `sim/top.ts` |
| **A5** | The land as a place worth roaming | `model/land.ts`, `sim/foes.ts`, `sim/hurt.ts`, `sim/stalks.ts`, `sim/paint.ts`, `view/plants.ts`, `view/critters.ts`, `view/far/` |
| **A6** | The game around the game | `ui/`, `main.ts`, `white.html`, `public/white/`, `scripts/pack-page.mjs` |
| Gemini **P1** | Sound, impact, bots | `audio/`, `feel.ts`, `test/engine/support/` |
| Gemini **L1** | Bursts, shots, warnings, streams of colour | `view/effects.ts`, `view/shots.ts`, `view/warnings.ts`, `view/streams.ts` |
| Gemini **G1** to **G10** | Water, hills, air, music, testing, speed, the next creatures | new files only, listed in [`JOBS.md`](JOBS.md) |
| Director | The contract between them; crystals and broken stone | the rest of `model/`, `sim/game.ts`, `view/view.ts`, `view/relics.ts` |

In `sim/tuning.ts`, A4 has `MOVE`, `GROOVE`, `FIGHT` and `BOSS`, and A5 has the rest. Anyone may add an event type, a scene in `scripts/white-shots.mjs`, or a test file named after themselves.

### A1: The picture

1. **The camera first**, because everyone's work is seen through it. Try it lower and closer, so that things have height and the land has a far side, while all threats stay in view. Give it a real title shot, a reveal of the Still, and an ending. Show the director three choices as pictures before settling.
2. Light with a clear direction: warm sun, lilac shade, long soft shadows, reflections in the polished white.
3. Porcelain and glaze you want to touch. Colour that glows from under the glaze.
4. The ground. Known fault: the banks of the grooves have saw-tooth edges (`won`), because the mesh is coarser than the groove. Blank ground needs calm, fine beauty; woken ground needs depth.

### A2: The Still

1. **Make it enormous.** Head, ear and hand rise out of the bowl like hills. A blow still has to land where the eye expects, so keep `boss.r` honest at its heart, and ask A4 if the rules need to move.
2. Its shield stays **clean concentric circles**: this boss is a bow to Star Castle. Give each piece thickness, weight, a worn edge and a bright break. No petals, teeth or scallops.
3. It is a frightened creature, not a villain. Act every mood in `boss.mood` with the whole body: sleep, the great breath, aiming, growing a ring, fright, wound, wonder.
4. Known faults: the mouth is a black hole, the cracks full of stolen colour hardly show, and once it is freed it still gapes. The last smile is the reward for everything.

### A3: You and the thieves

1. **The hero is a toy you want to own**: ivory, ink and mint, six curved blades, a jewel on top. It must be the first thing you see on white and on every colour, even in the thick of it.
2. It has no face and is full of character: lean, dig in, stretch, wobble, shiver on the last blade, clatter over, spring up.
3. Lost blades are felt: a torn socket, an uneven wobble, a click when one comes home.
4. The thieves are greedy little characters. You see the colour they stole sloshing inside, and you long to pop them. A5 may ask you for one more kind.

### A4: The fight

1. **Play it through ten times before you change it**, then write down the five worst moments. Fix those first.
2. Moving, shooting, catching, throwing, grooves and slingshots should each be a pleasure alone, and better together. Is each one ever the best answer?
3. The Still's three moods should build like music. Every attack is warned, fair and escapable: `p3.test.ts` proves it, and must stay true.
4. Break its last shield in a way people tell their friends about.
5. Never stuck, ever. Pushing a way takes you that way at once. A test proves it: do not weaken it.

### A5: The land

1. **Make a place**, not a corridor to the boss: three or four screens each way, with sights that pull you in, side paths, small secrets, springs that throw you somewhere good, and several kinds of trouble.
2. Colour you win back should make a richer world, not only a brighter floor: grass, moss, poppies, shallow streams, hills. Known fault: the grass reads as thorns and the blossoms as flat paper.
3. Each colour country has its own character, and helps you in its own small way.
4. One more kind of thief with an idea of its own.
5. Small creatures are set dressing on the banks. They react to everything and are never in the way.

### A6: The game around the game

1. From opening the page to the first move in under five seconds, and it is lovely on the way. A title that makes you smile.
2. Pause, sound level, calmer motion, remapping of keys, gamepad, and thumbs on a phone. Little text, big and friendly.
3. An ending worth reaching, and a reason to play again: time, blades kept, colour won back.
4. **Play the finished file** by real keys, start to finish, on a wide screen, a small laptop and a phone shape. Report what breaks to its owner.
5. Hold 60 frames a second on an ordinary laptop. Measure, find the worst spikes, and tell the owners.

When you finish your list, look at the whole game and propose the next most valuable thing on your issue.

## GPT Image

Use it freely, to find out what a thing could be: turnarounds, moods, colour, or a screenshot from the game taken further. Then build it in code. The pictures are for inspiration and are not pasted into the game. Keep only the one or two that changed your mind, as JPG under 400 KB, in `docs/art-exploration/astra/<id>/`, and link them on your issue.

## Working here

Set up as in [How you run](#how-you-run). Then `npm run dev`, and open `/white.html`.

- Keys: arrows move, **C** shoot, **X** hold to catch and let go to throw, **Z** dash.
- Pictures of fixed moments: `node scripts/white-shots.mjs fight won` writes to `captures/white`. It needs Playwright with Chromium, which is not in `package.json`: use the one on your machine.
- `sim` runs in plain Node at 120 ticks a second, never draws, and never uses `Math.random`. Views only read the world and its events.
- Budget for everything together: 60 frames a second, 220 draw calls, 1.2 million triangles, 8 MB. Today the fight takes about 75 calls and 0.9 million triangles, so there is room for more shape, and little for more triangles.

**Rules**

1. Push only to `white/<your id>`. Never to `main`, which publishes the game, nor to the base. If your tool cannot push a branch, open a pull request **into the base branch**, titled `[A1] …`. Never into `main`.
2. First comment on your issue: `CLAIMED`, and your plan in three lines. If you cannot reach the issues, put the same words in your pull request.
3. Before you hand in, as the very last step: `npm run check` and `node --test "test/engine/*.test.ts"`. Then look hard at your own pictures.
4. Hand in often, in pieces that work. The comment has `READY <commit>`, what changed, and what you are unsure of. **Then carry on without waiting.** Fixes the director asks for come first.
5. Merge the base into your branch before each new piece. It moves fast.
6. Need something in a file you do not own? A line starting `NEED:` on your issue. The director passes it on.
7. The repository is public: nothing private in it.

**A1, A2 and A3 talk early** about the camera, because size and height decide everything you make. Until A1 settles it, build for a lower, closer view than today's.
