# Star Castle Gauntlet Rubric (100 points)

## Reference benchmarks (quality yardsticks, not looks to copy)

1. **Geometry Wars 3: Dimensions.** Additive neon vectors on near-black, a reactive grid that bends and ripples with every impact, huge starburst particle explosions, and entities whose shape and colour read instantly in heavy chaos.
2. **Nex Machina.** Every lethal threat is telegraphed clearly, and the player can parse the screen in a fraction of a second. Explosions are dense and full of debris, hits stop briefly and kick the camera, and the player's own ship and shots are never lost.
3. **Furi / Tempest 4000.** Boss fights escalate in phases, each with an unmistakable change in look, sound and pattern. A climax spectacle rewards the kill. The HUD and typography feel like one crafted system.

Observable traits these references share:
- **Silhouette first.** The player ship, player shots, hostile projectiles, enemies and the objective each have a unique shape and colour family. Nothing hostile is drawn in the player's colours, and nothing important is camouflaged against the grid or background.
- **Telegraph then commit.** A wind-up, a locked aim line or danger zone, and then the release. The player can always tell where harm will come from, and roughly when.
- **Kinetic feedback.** Impacts produce sparks, flashes, debris and grid ripples in proportion to their importance, and a kill produces a big payoff. Motion trails and afterimages carry speed.
- **Escalation.** Later phases look and play hotter: more colour heat, more pattern density, environmental changes and a dramatic climax.
- **One crafted system.** The HUD frames the arena without overlapping play, the typography is consistent and legible, and state cues (health, phase, cooldowns, lives) update visibly.

## Scenario suite (screenshots 00–06)

| # | Scenario | What it should prove |
|---|---|---|
| 00 | `opening` | First impression: player, castle, objective, controls hint, HUD |
| 01 | `sniper_duel` | A breach opens, the core cannon telegraphs a locked sniper shot, the player fires, ricochets fly, sparks flank |
| 02 | `phase_blob` | An anti-camping homing energy blob pierces the rings while the player shoots it; the phase-launch telegraph |
| 03 | `round2_gravity` | Round 2: gravity field, boost, ricochets, an enemy orb in flight, pursuing sparks |
| 04 | `critical_boss` | Round 3, critical reactor at 2 of 8 HP: reversal warning, three-way spread lock, chaos |
| 05 | `castle_climax` | Peak frame of the castle-kill explosion and banner |
| 06 | `game_over` | Lethal hit, ship wreckage and the GAME OVER state |

## Dimensions

### 1. Silhouette & Color Readability (/20)
- 18–20: Every entity class is identifiable within half a second in every frame. The player ship pops in the busiest frame (04), and hostile projectiles, sparks, blobs and the core are mutually distinct. The grid and background stay recessive.
- 14–17: Mostly clear, with one or two moments where an entity competes with the background or another class.
- 8–13: Several entities blend in, look alike, or get lost in bloom or the grid.
- 0–7: You frequently can't tell what is what.

### 2. Telegraph Clarity & Combat Fairness (/15)
- 14–15: The sniper lock (01), phase-blob launch (02), spread lock (04) and reversal warning (04) each make the direction of harm and its imminence unmistakable. Danger zones are distinguishable from decoration.
- 10–13: Readable, but at least one telegraph is ambiguous, cluttered, or looks like the player's own fire.
- 5–9: Telegraphs exist but are easy to misread.
- 0–4: Harm arrives unannounced.

### 3. Juice, VFX & Kinetic Energy (/20)
- 18–20: Impacts, ricochets, muzzle flashes, blob hits, the castle kill (05) and the ship death (06) feel physically violent and satisfying: dense, layered, with debris, shockwaves, grid deformation and motion trails. Comparable to the benchmarks.
- 14–17: Strong but thin in places. Some events have token feedback.
- 8–13: Noticeable effects, but flat, sparse or same-y.
- 0–7: Little visible feedback.

### 4. World / UI Cohesion & HUD (/15)
- 14–15: The HUD is crafted, legible and consistent, with no overlap or clipping into play. Banners are composed and on-brand. State cues (core HP, phase tag, boost, lives, round) are clear and dynamic. The arena framing feels designed.
- 10–13: Solid, with minor inconsistencies such as weak hierarchy, cramped text, generic banners or a dead footer.
- 5–9: Functional but generic or cluttered.
- 0–4: Broken, overlapping or illegible.

### 5. Pacing, Escalation & Climax Spectacle (/15)
- 14–15: Frames 00→04 show a clear rise in heat, density and pressure. Round 2 and the critical phase look dramatically different from the opening, and the castle kill (05) is a set-piece payoff. Game over (06) carries emotional weight.
- 10–13: Escalation is visible but modest, or the climax undersells.
- 5–9: Later frames look much like the opening.
- 0–4: No visible progression.

### 6. Technical Stability & Polish (/15)
- 14–15: 0 console errors, 0 page errors, 0 failed requests, and a finite simulation soak. Telemetry agrees with what rendered (for example, the core HP shown in the HUD matches `coreHealth`, and the state banners match `state`). Text is crisp, with no rendering artifacts, and frame and draw timings are sane.
- 10–13: Stable, with minor telemetry/visual mismatches or artifacts.
- 0–9: Errors, NaNs, or mismatches that indicate bugs.

## Pass bar

**Total ≥ 85/100**, **every dimension ≥ 70% of its maximum** (≥14/20, ≥10.5/15), and **0 console/page errors**.
