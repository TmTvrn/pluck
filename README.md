# PLUCK

*The colour has been stolen. You are a small, stubborn spinning top.*

![A round isle in every colour, with six big creatures round a little top](docs/images/title.jpg)

An action game for the browser and the desktop. TypeScript, three.js and Web Audio. Every model, texture and sound is made in code; only a typeface is imported.

- **Six lands**, each with its own ground to move on, its own thieves and one great creature in the middle to set free.
- **Whirl** in a groove until you glow, then **dash**: straight through a shield. **Catch** what is shot at you and throw it back.
- **Your blades are your life.** They get knocked off; fetch them before they break.
- **Charms** change how you play. **The Cup, Two Tops, the Carousel** and the creatures one after another wait beside the journey, and 27 marbles for tricks worth trying.

Arrows move, **Z** dashes, **X** catches and throws, **C** shoots, **P** pauses, **M** mutes. Gamepads and touch work too.

## Working on it

Needs Node 22.18 or newer.

```bash
npm ci && npm run dev
```

Then open `/white.html`. (`/index.html` is still [the pinball game before this one](docs/classic/README.md).)

| Command | What it does |
|---|---|
| `npm run check` | Formatting, folder layers and types |
| `npm test` | Every rule, and bots that play every land |
| `npm run trace` | One short code for all that happens in each land. The same before and after means the same game |
| `npm run build` | All of `check`, then the bundle in `dist/` |
| `npm run pack -- white.html` | The whole game in one file, `releases/white.html` |

Start with [how the code is laid out](docs/ARCHITECTURE.md), then [the journey and how a land is built](docs/JOURNEY.md) and [the taste and rules of play](docs/WHITE.md). The desktop build has [its own page](desktop/README.md).

## Archive tags

- [Star Castle](https://github.com/TmTvrn/pluck/tree/archive/star-castle): `archive/star-castle`
- [TACET](https://github.com/TmTvrn/pluck/tree/archive/tacet): `archive/tacet`
- [The Folded Sky](https://github.com/TmTvrn/pluck/tree/archive/folded-sky): `archive/folded-sky`
- [Pluck pinball](https://github.com/TmTvrn/pluck/tree/archive/pluck-pinball): `archive/pluck-pinball`
