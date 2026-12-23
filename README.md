# TACET

*A castle was told to keep watch, and to keep singing, until someone answered. No one ever has.*

![A moth outside a paper castle whose lit windows are singing](docs/play.png)

A small browser game about taking a song apart. TypeScript, Canvas 2D and Web Audio; every shape and sound is made in code, and nothing but a typeface is imported.

## How it plays

Every night a lantern walks the castle's three walls, and each lit window it passes calls out a note. Nobody in the valley can sleep. You are a moth, and moths can carry sound. You have no weapon; you have an answer.

- **Hold** to open your wings. Notes that reach open wings are caught.
- **Let go** to answer with everything you caught.
- **Dart** out of the way when you have to.
- Holding three notes while hurt, you can **eat the chord** to win back a light instead of answering with it.
- Each note folds down one wall. Caught **at the last moment**, it folds two. A window answered in **its own colour** lets you through for nothing.
- An answered window rests: it is gone from the attack *and* from the music.
- When every window has its answer, the castle lies down flat and its eye asks alone. Answer it until it closes.

So the song is both the thing hurting you and your only ammunition. The safer you make the castle, the less you have to work with, and the last few notes are the hardest to get. *Tacet* is what a score says when an instrument is to stay silent.

Things worth finding out for yourself: where to stand so three notes arrive as one chord, what happens when an answer goes all the way to the eye, and what the bat can and cannot hear.

There are five movements, a morning that plays back the song you caught, and endless encores after that. Losing only restarts the movement. The score is how many turns of the lantern you needed; fewer is quieter.

## Controls

| | Fly | Wings (hold, release) | Dart | Mend |
|---|---|---|---|---|
| Keyboard | arrows | `X` | `Z` | `C` |
| Mouse | the moth follows the cursor | left button | quick click | right button |
| Touch | drag on the left side | hold the right side | tap the right side | second tap while holding |
| Gamepad | left stick | bottom button | right button | left button |

`Space` also works as the wings, with a quick tap to dart, and WASD flies. `P` pauses, `M` mutes, `R` returns to the title. On the title, up and down choose between going on and starting over, and `X` confirms.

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
- `src/color.ts`: the colour script. Song is warm, rest is cool; each night has its own harmony and drains as windows are answered. `test/color.test.ts` holds every palette to readable contrast.
- `src/view.ts`, `src/meadow.ts`: the paper, and the grass that shows the song.
- `src/main.ts`, `src/input.ts`: words, saving, time and hands.

## Where it came from

This repository began as *Star Castle*, a vector arcade shooter. That game is in the history up to commit `06be02e`, and its notes and artwork are in [`docs/archive`](docs/archive). What survives, in paper: walls that turn and sometimes turn back, a field that ripples with everything that crosses it, lanes that warn before they hurt, a hunter that punishes standing still, a burst of speed when you need one, and one very large ending.
