# How the white world was made

Who did what, and how everybody worked together while the first land was built. All of it is done; what still holds is in [`WHITE.md`](../WHITE.md).

## Who owns what

Six Astra agents (**A1** to **A6**) have taken over most of it. **The list of who owns which file is in [`ASTRA.md`](ASTRA.md#your-parts)**, and only there.

The first version was built by two Gemini agents, **P1** and **L1**, under the names P1 to P6 and L1 to L6. They keep sound, impact and bots (P1), and bursts, shots, warnings and streams of colour (L1). Only the owner edits a file. Anything else you need, ask for on your issue with a line that starts `NEED:`.

Shared, and anyone may add to them: your own block in `sim/tuning.ts`, a new line in `EventType`, a new scene in `scripts/shots.mjs`, a new test file `test/engine/<your id>.test.ts`.

## Working together

P1 and L1 each have a machine of their own; the six Astra agents work in the cloud under one lead ([how](ASTRA.md#how-you-run)).

**Set up, once each.** `BASE` is `claude/admiring-mccarthy-5ttrt3`.

```bash
git fetch origin && git worktree add ../pluck-p1 -b white/p1 origin/claude/admiring-mccarthy-5ttrt3
cd ../pluck-p1 && npm ci
```

**Rules**

1. Push only to your own branch, `white/<id>`. Never to `main`, which publishes the game, nor to the base. No pull requests, unless your tool cannot push a branch ([`ASTRA.md`](ASTRA.md)).
2. Commit small and push often, at least every half hour. Work that is not pushed does not exist.
3. **One heavy job at a time on each machine**, because you may share it. Browsers, Blender and the full test suite go through the lock: `flock /tmp/pluck-heavy npm test`. `shots.mjs` takes it by itself. While you wait, write code. Never leave a dev server or browser running.
4. Before you hand in: `npm run check`, `node --test "test/engine/*.test.ts"`, and look at your own pictures from `node scripts/shots.mjs <scenes>`. Really look, next to `still-a`.
5. Hand in with a comment on your issue: the commit, what changed in two or three lines, what you are unsure of, and any `NEED:`. The first line is `READY <commit>`.
6. The director merges, looks at the whole, and answers on the same issue with `MERGED` or `CHANGES`. Do not wait for it: carry on with your next piece, and do the fixes it asks for first.
7. Decide the small things yourself. If two ideas are equal, take the more playful one.
8. Nothing private in issues or commits: the repository is public.

**Rounds**

1. **Make it true.** Your part does what its issue asks, on its own.
2. **Make it one thing.** After the first merge: fix what clashes, answer the review.
3. **Make it sing.** Small motions, second glances, the last tenth.

## The code, as it began

```
model (plain data, the contract) → sim (rules, 120 ticks a second, plain Node) → audio, ui, view
```

- `sim` never draws and never uses `Math.random`. Everyone else reads the world and its events, and never changes them.
- Each part may become a folder. `npm run layers` checks who imports whom.
- From the old code you may import `src/math`, `src/view/materials` (for `patchShader`) and `src/audio/synthesis`. Copy anything else you want, and tidy it.
- One idea, one file. Comments say why. No new dependencies without asking.

## Left over from Star Castle

This was still to be brought over when the list was written, and some of it has been since:
The kick against the way you fire, muzzle flash and trails, debris that keeps the ring's own turning speed, red at the edge of the screen in danger, the staggered explosions of the castle's end, the hum that rises as it charges.
