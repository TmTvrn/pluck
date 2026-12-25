# Agent instructions

Before each task, including in an existing chat, one agent runs `node tools/refresh-kits.mjs` from the project root. Each kit checks for updates at most once per 24 hours after success. Use the same revision throughout the task. Report refresh failures, keep trusted cached copies when offline and continue independent work. Read `kits/agent-kit/START.md` for coordination. For design reviews read the project brief and `kits/design-kit/START.md`. Project instructions take precedence. Stop at review findings unless fixes were requested.

The project brief is [`docs/HANDOFF.md`](docs/HANDOFF.md) (current state and direction), then [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/DESIGN.md`](docs/DESIGN.md).

**Being built now: the white world**, in `src/white` and `white.html`. Its brief, rules and who owns what are in [`docs/WHITE.md`](docs/WHITE.md). Read that first. Astra agents: your parts are in [`docs/ASTRA.md`](docs/ASTRA.md). Gemini agents without work: take a job from [`docs/JOBS.md`](docs/JOBS.md). The old game in the rest of `src` stays as it is, as a source of parts.
