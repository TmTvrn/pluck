# Gauntlet scorecard

Adversarial quality loop: parallel builders own disjoint files, the coordinator runs one build and capture gate per round and pushes it, and then a **fresh-context Blind Critic** scores the round. The critic sees only `RUBRIC.md`, 7 deterministic screenshots and `telemetry.json`.

**Pass bar:** ≥ 85/100, every dimension ≥ 70%, and 0 console/page errors.

## Scores

| Dimension | R0 baseline | R1 | R2 (last judged) |
|---|---|---|---|
| 1. Silhouette & Color Readability | 13/20 | 15/20 | 15/20 |
| 2. Telegraph Clarity & Combat Fairness | 10/15 | 11.5/15 | 12.5/15 |
| 3. Juice, VFX & Kinetic Energy | 13.5/20 | 15.5/20 | 15/20 |
| 4. World / UI Cohesion & HUD | 11.5/15 | 12.5/15 | 11.5/15 |
| 5. Pacing, Escalation & Climax Spectacle | 10/15 | 11.5/15 | 13/15 |
| 6. Technical Stability & Polish | 13/15 | 13.5/15 | 13/15 |
| **Total** | **71** | **79.5** | **80** |
| Dimensions ≥ 70% | 2/6 | 6/6 | 6/6 |
| Console / page errors | 0 / 0 | 0 / 0 | 0 / 0 |
| Verdict | FAIL | FAIL | FAIL (total) |

**Status: stopped at the requested cutoff, without a pass.** The branch head adds Round 3's entities work and two harness fixes on top of Round 2. It passes the gate but has not been judged: tsc and vite build are clean, the capture shows 0 errors, the 120 s soak stays finite, and live p95 is 16.8 ms.

![Before: round 0](before-round0.jpg)
![After: branch head](after-final.jpg)

## What each round shipped

- **Phase 0:**
  - The capture harness and rubric.
  - Audio, input and accessibility fixes.
  - Renderer draw cost about halved, with no visual change.
  - `render.ts` split into `src/view/*` modules (pixel-identical) so builders can own disjoint files.
  - A scenario fix: `critical_boss` no longer force-relocks the cannon after it has fired.
- **R1:**
  - A magenta phase-blob lane and imminence telegraphs.
  - Readable projectiles and hostile pursuing sparks.
  - A layered castle-kill set piece and the game-over grade.
  - Phase-driven world colour and a gravity swirl.
  - A contextual HUD with four banner styles.
- **R2:**
  - Lock lines that build toward release, and lime U-turn reversal cues.
  - An embodied phase blob and a fortress that escalates with each reactor phase.
  - On-top muzzle flashes and a heavy cannon release.
  - A disciplined climax palette and a distinct death effect.
  - Widescreen REACTOR and THREATS/PILOT side consoles and a vortex well.
- **R3 (partial, entities only):**
  - Bolts become separate pellets and ricochets become tumbling amber shards.
  - Hostiles get hot cores with dark outlines, and docked sparks are larger.
  - A bold boost ribbon.
  - The R3 telegraph, FX and HUD/world tracks were stopped mid-edit and not shipped.

## Remaining defects (hand-off, from the R2 critic)

1. **Breach impacts bury the cannon lock line (01).**
   - Problem: `shield-hit` bursts in `src/view/fx.ts` are pale blue/white rings with rays about 60 px across. They wash out the breach, the cannon's lock line between the core and the ship, and the bolts.
   - Fix: make them compact (≤ 24 px) and coloured like the surface that was hit. Draw the lock lane's edges in `telegraphs.drawWorld`, above the FX, so the lock reads unbroken from the muzzle to the edge.
   - Also keep the player's muzzle spike short (≤ ~12 units) so it doesn't cover the new pellets.
2. **No physical debris (01, 05).** In `fx.ts`:
   - `segment-break` should throw 3–4 tumbling arc chunks in the ring's colour.
   - `castle-kill` should blow every surviving segment (`event.arcs`) apart into arc fragments that are still in flight at the 05 capture.
3. **Side consoles are redundant and cramped (all frames).** In `src/view/hud.ts`:
   - Core HP is shown 3× and lives, boost and round 2×. Give each one a single authoritative place.
   - Raise the minimum text to ~11 logical units.
   - Cut the PHASES legend and the SYSTEM section.
   - Make the combat log record every meaningful event, or remove it.
   - Use one composed climax banner: fold "FINAL BLOW" into CASTLE DESTROYED and drop the separate CORE BREACHED plate and the repeated footer.
4. **The critical phase is warm on warm (04).** In `src/view/world.ts`, use a darker, less saturated oxblood background with the heat at the rim, and make the central grid and vortex recessive so orange hostiles pop.
5. **Smaller items:**
   - Blob hits should be a crisp magenta ring with shards (`fx`).
   - The game-over dim should be visible by about 0.55 s (`fx`).
   - The GAME OVER banner needs more weight (`hud`).
   - Lime reversal arrows next to lock lanes should be omitted, not dimmed (`telegraphs`).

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
