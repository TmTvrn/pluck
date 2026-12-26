# Agent instructions

Before each task, including in an existing chat, one agent runs `node tools/refresh-kits.mjs` from the project root. Each kit checks for updates at most once per 24 hours after success. Use the same revision throughout the task. Report refresh failures, keep trusted cached copies when offline and continue independent work. Read `kits/agent-kit/START.md` for coordination. For design reviews read the project brief and `kits/design-kit/START.md`. Project instructions take precedence. Stop at review findings unless fixes were requested.

Start with [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): how the code is laid out, and where to go to change something.

**Being built now: the journey**, in `src/engine`, `src/lands`, `src/games` and `src/journey`, all in `white.html`. The plan and how a land is built: [`docs/JOURNEY.md`](docs/JOURNEY.md). The taste and rules of play: [`docs/WHITE.md`](docs/WHITE.md). Read both first. The old game in `src/classic` stays as it is, as a source of parts.
