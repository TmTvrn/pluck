# Gauntlet scorecard

Adversarial quality loop: parallel builders own disjoint files, the coordinator runs one build and capture gate per round and pushes it, and then a **fresh-context Blind Critic** scores the round. The critic sees only `RUBRIC.md`, 7 deterministic screenshots and `telemetry.json`.

**Pass bar:** ≥ 85/100, every dimension ≥ 70%, and 0 console/page errors.

## Scores

| Dimension | R0 baseline | R1 | R2 | **R3 (final)** |
|---|---|---|---|---|
| 1. Silhouette & Color Readability | 13/20 | 15/20 | 15/20 | **16/20** |
| 2. Telegraph Clarity & Combat Fairness | 10/15 | 11.5/15 | 12.5/15 | **13/15** |
| 3. Juice, VFX & Kinetic Energy | 13.5/20 | 15.5/20 | 15/20 | **17/20** |
| 4. World / UI Cohesion & HUD | 11.5/15 | 12.5/15 | 11.5/15 | **13.5/15** |
| 5. Pacing, Escalation & Climax Spectacle | 10/15 | 11.5/15 | 13/15 | **14/15** |
| 6. Technical Stability & Polish | 13/15 | 13.5/15 | 13/15 | **14/15** |
| **Total** | **71** | **79.5** | **80** | **87.5** |
| Dimensions ≥ 70% | 2/6 | 6/6 | 6/6 | 6/6 (lowest 80%) |
| Console / page errors | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Verdict | FAIL | FAIL | FAIL | **PASS** |

**Status: PASS.** Round 3 is judged by a fresh-context Blind Critic. The gate is clean: tsc and vite build pass, the capture shows 0 errors, the 120 s soak stays finite, and live p95 is 16.8 ms.

![Before: round 0](before-round0.jpg)
![After: round 3](after-final.jpg)

## What each round shipped

- **Phase 0:**
  - The capture harness and rubric.
  - Audio, input and accessibility fixes.
  - Renderer draw cost about halved, with no visual change.
  - `render.ts` split into `src/view/*` modules (pixel-identical).
  - Fixes to QA scenario honesty.
- **R1:**
  - A magenta phase-blob lane and imminence telegraphs.
  - Readable projectiles and hostile pursuing sparks.
  - A layered castle-kill set piece.
  - Phase-driven world colour and a gravity swirl.
  - A contextual HUD.
- **R2:**
  - Lock lines that build toward release, and lime U-turn reversal cues.
  - An embodied phase blob and a fortress that escalates with each reactor phase.
  - A heavy cannon release, a disciplined climax palette and a distinct death effect.
  - Widescreen side consoles and a vortex well.
- **R3:**
  - Separate bolt pellets and tumbling ricochet shards.
  - Hostiles with hot cores and dark outlines.
  - Lock rails that run unbroken above impact effects, with graded countdowns.
  - Debris as tumbling ring chunks, and compact impacts coloured by the surface hit.
  - A HUD where each value appears once, in larger type, and one climax banner.
  - An oxblood critical phase and a game-over screen with more weight.

## Polish backlog (the passing R3 critic's Top 5)

1. **Bolts in heavy frames (01, 04).** Player bolts still get lost against the spread beams and the breach debris. Use longer cyan-white streaks with a dark halo. (`entities`)
2. **The phase blob is small (02).** It is about 20 px and covered by ricochet shards. Make it a larger pulsing mass with a heading or trail, drawn above hit effects. (`entities`)
3. **The ship death reads as a bubble (06).** Make it an asymmetric breakup: larger hull fragments, a flash ring and a burst in the direction of the killing hit. (`fx`)
4. **Header and title polish.** The REACTOR slot disappears in 05; keep it (for example DESTROYED). The GAME OVER scanline stripes read as tearing. (`hud`)
5. **The climax core and its cost (05).** The core blows out to flat white; it needs internal structure. The frame draws in about 32 ms headless; aim near 16 ms. (`fx`)

## Rerun

```bash
npm run check
```

That command builds and runs `scripts/gauntlet-capture.mjs` into `gauntlet/latest/`, which git ignores. To capture into a named round folder, build and then call the capture script with a folder:

```bash
npm run build && node scripts/gauntlet-capture.mjs gauntlet/round-N
```

To compare two capture folders:

```bash
python3 scripts/gauntlet-diff.py gauntlet/a gauntlet/b
```

Captures are deterministic, because the harness seeds `Math.random`. To judge a round, give a fresh-context reviewer only `RUBRIC.md`, the 7 PNGs and `telemetry.json`.
