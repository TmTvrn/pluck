# TACET

*The castle cannot sleep. You are a moth. Moths eat sound.*

![A moth outside a paper castle whose lit windows are singing](docs/play.png)

A small browser game about taking a song apart. TypeScript, Canvas 2D and Web Audio; every shape and sound is made in code, and nothing but a typeface is imported.

## How it plays

The castle is a music box. A lantern sweeps around its three walls, and each lit window it crosses sings a note that flies out at you. You have no weapon.

- **Hold** to open your wings. Notes that reach open wings are caught.
- **Let go** to throw everything you caught back at the castle.
- Each note you return breaks through one wall. If you opened your wings **at the last moment**, that note breaks through two.
- A broken window never sings again: it is gone from the attack *and* from the music.
- When every window is dark, the walls come down and the eye sings alone. Return its last notes until it closes.

So the song is both the thing hurting you and your only ammunition. The safer you make the castle, the less you have to work with, and the last few notes are the hardest to get. *Tacet* is what a score says when an instrument is to stay silent.

Things worth finding out for yourself: where to stand so three notes arrive as one chord, and what happens when a throw goes all the way to the eye.

There are five movements, a morning that plays back the song you caught, and endless encores after that. Losing only restarts the movement. The score is how many turns of the lantern you needed; fewer is quieter.

## Controls

| | Fly | Wings |
|---|---|---|
| Keyboard | arrows or WASD | Space, X or Z |
| Mouse | the moth follows the cursor | hold the button |
| Touch | drag on the left side | hold the right side |
| Gamepad | left stick | any face or shoulder button |

`P` pauses, `M` mutes, `R` returns to the title, `C` on the title continues from the furthest movement you reached.

## Working on it

```bash
npm ci && npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Rules of the game, checked without a browser, including bots that finish every movement |
| `npm run balance` | How three skill levels of bot fare in each movement |
| `npm run build` | Typecheck and bundle to `dist/` |
| `npm run capture` | Deterministic screenshots, a live smoke test and timings, into `captures/` (needs Playwright) |

- `src/score.ts`: the movements: rhythms, scales, which walls turn, how many lanterns. Start here to compose a castle.
- `src/sim.ts`: the whole game with no drawing or sound in it. All tuning is in `TUNE`.
- `src/audio.ts`: the instruments, the room, and the night you hear as the song thins.
- `src/view.ts`: the paper.
- `src/main.ts`, `src/input.ts`: words, saving, time and hands.

## Where it came from

This repository began as *Star Castle*, a vector arcade shooter. That game is in the history up to commit `06be02e`, and its notes and artwork are in [`docs/archive`](docs/archive). What survives is one idea: walls that turn, and learning to read them.
