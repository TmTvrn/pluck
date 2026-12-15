// The environment: cached deep-space backdrops, twinkling stars, reactor glow,
// the warp grid (its simulation step, continuous warps and draw), the round-2+
// gravity field, the arena bloom pass and the arena frame rules.
//
// Escalation: the arena has three colour temperatures (cool for round 1 with
// an intact reactor; a violet/amber cast from round 2 or once strained; red-hot
// at critical). `heat` eases between them and drives the backdrop crossfade,
// grid colour and brightness, the frame rules, the page letterbox (CSS
// variables) and, through `arenaTone`, the HUD side panels. In round 2+ the
// gravity field twists the grid into a spiral around the core and a visible
// vortex (spiral arms, a turning horizon, inflow comets) marks the well; at
// critical, embers, heat haze and shield discharges add hazard ambience.
// Out-of-band state changes (a restart, or the QA bridge setting a round
// directly) snap instead of easing.
import { CONFIG, PALETTE, TAU } from '../config';
import { reactorPhase } from '../game';
import type { Game, GameEvent } from '../game';
import { WarpGrid } from '../grid';
import { GRID_MAGENTA, mulberry } from './common';
import type { GridImpulse, ViewClock } from './common';

interface Star { x: number; y: number; size: number; phase: number; speed: number; }
type RGB = readonly [number, number, number];

interface Backdrop {
  /** Colour stops of the broad wash centred on the fortress (radius 520 / 540 / 600 by tier). */
  wash: readonly (readonly [number, string])[];
  /** Nebula clouds: x, y, radius, centre colour. */
  clouds: readonly (readonly [number, number, number, string])[];
  vignette: string;
}

// One cached backdrop per temperature tier. Stars are identical in all three
// (same seed) so a crossfade only shifts colour.
const BACKDROPS: readonly Backdrop[] = [
  { // 0 · round 1, reactor intact: cool cyan-blue, calm.
    wash: [[0, 'rgba(40, 52, 92, 0.42)'], [0.45, 'rgba(24, 30, 60, 0.22)'], [1, 'rgba(8, 11, 18, 0)']],
    clouds: [[170, 140, 260, 'rgba(70, 40, 110, 0.10)'], [820, 600, 300, 'rgba(20, 80, 110, 0.09)'], [860, 110, 180, 'rgba(110, 50, 60, 0.06)']],
    vignette: 'rgba(0, 0, 0, 0.55)',
  },
  { // 1 · round 2+ or strained: violet nebula with an amber undertow.
    wash: [[0, 'rgba(70, 40, 104, 0.40)'], [0.42, 'rgba(52, 28, 86, 0.26)'], [1, 'rgba(8, 11, 18, 0)']],
    clouds: [
      [170, 140, 330, 'rgba(120, 50, 172, 0.20)'],
      [820, 610, 350, 'rgba(184, 102, 42, 0.2)'],
      [870, 110, 250, 'rgba(186, 100, 62, 0.15)'],
      [100, 650, 270, 'rgba(96, 44, 152, 0.14)'],
    ],
    vignette: 'rgba(6, 0, 10, 0.6)',
  },
  { // 2 · critical: hotter in mood but darker and less saturated than every
    // hostile. A near-black oxblood play space (sparks, orbs and lock lines
    // own the warm-bright range), with the red heat pushed out to the rim and
    // pooled in the corners like a furnace seen through the frame.
    wash: [[0, 'rgba(14, 4, 8, 0.42)'], [0.45, 'rgba(26, 6, 10, 0.3)'], [0.72, 'rgba(58, 10, 16, 0.22)'], [0.9, 'rgba(96, 16, 20, 0.26)'], [1, 'rgba(110, 18, 20, 0.3)']],
    clouds: [
      [40, 30, 250, 'rgba(150, 26, 30, 0.18)'],
      [930, 680, 260, 'rgba(160, 44, 22, 0.15)'],
      [940, 20, 220, 'rgba(146, 28, 36, 0.15)'],
      [20, 700, 240, 'rgba(120, 18, 30, 0.16)'],
    ],
    vignette: 'rgba(34, 3, 6, 0.5)',
  },
];

// Per-tier grid mesh colour and alpha, ambient grid glow tint, gravity streak
// colour and frame accent. Interpolated by `heat`.
// Critical: a recessive, desaturated maroon lattice that never competes with hostiles.
const GRID_RGB: readonly RGB[] = [[74, 98, 168], [124, 94, 216], [128, 52, 62]];
const GRID_ALPHA = [0.13, 0.175, 0.15];
const GLOW_TINT: readonly RGB[] = [[102, 227, 255], [186, 130, 255], [255, 122, 86]];
// Critical streaks are dim dusty rose, never the hostile orange family.
const STREAK_RGB: readonly RGB[] = [[128, 206, 255], [182, 150, 255], [168, 98, 112]];
/** Frame accent per temperature tier; the HUD side panels share it (see arenaTone). */
export const FRAME_RGB: readonly RGB[] = [[102, 227, 255], [182, 146, 255], [255, 112, 86]];
const FRAME_SLATE: readonly RGB[] = [[46, 68, 108], [70, 52, 108], [104, 40, 44]];
// Vortex arm colour per tier (round 2+ only, so tier 0 only shows mid-ease).
// Critical arms run dim, desaturated maroon: present, but recessive behind
// every hostile (no bright pink in the central play area).
const VORTEX_RGB: readonly RGB[] = [[120, 200, 255], [170, 128, 255], [138, 52, 66]];

/**
 * The arena's eased temperature (0 cool, 1 warm, 2 red-hot) and gravity
 * engagement (0..1), published by WorldView every update so chrome drawn
 * outside the arena (the HUD side panels) follows the same phase look.
 */
export interface ArenaTone { readonly heat: number; readonly gravity: number; }
const tone = { heat: 0, gravity: 0 };
export const arenaTone: ArenaTone = tone;

// Reactor glow per phase, authored at unit radius and scaled per frame. The
// centre stays dim so the inner ring and the cannon's lock-line origins are
// never washed out; the heat sits in a halo behind and beyond the shields.
const GLOW_STOPS: readonly (readonly [number, string])[][] = [
  [[0, 'rgba(255, 120, 79, 0.1)'], [0.5, 'rgba(255, 120, 79, 0.045)'], [1, 'rgba(255, 120, 79, 0)']],
  [[0, 'rgba(255, 150, 72, 0.04)'], [0.6, 'rgba(255, 132, 62, 0.06)'], [0.86, 'rgba(255, 110, 60, 0.1)'], [1, 'rgba(255, 104, 60, 0)']],
  [[0, 'rgba(255, 92, 54, 0)'], [0.55, 'rgba(255, 80, 48, 0.03)'], [0.84, 'rgba(255, 70, 42, 0.11)'], [1, 'rgba(220, 40, 32, 0)']],
];
// Halo radii hug the outer shield ring (radius 144) instead of flooding the arena.
const GLOW_RADIUS = [130, 168, 178];

// Gravity field shape (arena units / radians) at full engagement.
const TWIST_BASE = 0.5;
const TWIST_PER_PHASE = 0.12;
const PULL_BASE = 9;
const PULL_PER_PHASE = 2.5;
const STREAKS = 22;
const STREAK_POINTS = 6;
const STREAK_LEVELS = 3;

// Visible vortex (round 2+): spiral arms of faint energy wound through the
// gravity band, turning slowly in the direction of the inflow. Each arm
// follows the grid's own twist plus an extra curl across the band.
const VORTEX_ARMS = 4;
const ARM_BANDS = 4;
const ARM_BAND_STEPS = 6;
const ARM_POINTS = ARM_BANDS * ARM_BAND_STEPS + 1;
const ARM_CURL = 1.55;
// Arm brightness per band, outer edge of the field to the shield band: rises
// through the field, peaks just outside the shields, then dips at the horizon.
const ARM_PROFILE = [0.16, 0.5, 0.95, 0.8];
// Critical ambience: drifting embers, expanding heat-haze arcs and brief
// discharge crackles off the outer shield face. All stateless functions of
// the presentation clock (no Math.random: its sequence belongs to FX).
const EMBERS = 46;
const HAZE_WAVES = 3;
const HAZE_PERIOD = 2.8;
const DISCHARGES = 4;
const BOLT_POINTS = 7;
const BOLT_LIFE = 0.2;
const EMBER_LEVELS = 4;
const HORIZON_DASHES = 44;
const BOUNDARY_DOTS = 120;

/** Stable hash of a number to [0, 1). */
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Ease `value` toward `target` with time constant 1/rate, landing exactly once close. */
function approach(value: number, target: number, rate: number, dt: number): number {
  const next = value + (target - value) * (1 - Math.exp(-rate * dt));
  return Math.abs(target - next) < 0.003 ? target : next;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export class WorldView {
  private readonly backdrops: ({ source?: HTMLCanvasElement; device?: HTMLCanvasElement; key: Float64Array })[] =
    BACKDROPS.map(() => ({ key: new Float64Array(4) }));
  private bloom: HTMLCanvasElement | undefined;
  private bloomContext: CanvasRenderingContext2D | null = null;
  private bloomMid: HTMLCanvasElement | undefined;
  private bloomMidContext: CanvasRenderingContext2D | null = null;
  private readonly frameRules: (CanvasGradient | undefined)[] = [undefined, undefined, undefined];
  private readonly glows: (CanvasGradient | undefined)[] = [undefined, undefined, undefined];
  private readonly twinkles: Star[] = [];
  private readonly grid = new WarpGrid();
  private readonly mixed: [number, number, number] = [0, 0, 0];
  // Streak comet points for every streak (castle space) and each streak's fade.
  private readonly streakPoints = new Float32Array(STREAKS * STREAK_POINTS * 2);
  private readonly streakFades = new Float32Array(STREAKS);
  private horizon: { inner: Path2D; outer: Path2D } | undefined;
  // Device px per arena unit under the camera, as of the last drawGrid.
  private deviceScale = 1;
  // Per-band arm paths, rebuilt each frame (the arms turn and breathe).
  private readonly armBands: Path2D[] = [];
  // Ember constants: angle, start radius, travel, period, phase offset, size, swirl.
  private readonly embers = new Float32Array(EMBERS * 7);
  private readonly bolt = new Float32Array(BOLT_POINTS * 2);

  // Escalation state: eased colour temperature (0..2), gravity engagement
  // (0..1), reactor phase for the glow and field strength (0..2).
  private heat = 0;
  private gravity = 0;
  private reactor = 0;
  private twist = 0;
  // Round and phase as last announced by game events; a mismatch means the
  // state was set out of band, so the environment snaps to it.
  private knownRound = 1;
  private knownPhase = 0;
  private snapPending = true;
  private publishedWarm = -1;
  private publishedHot = -1;

  constructor(private readonly ctx: CanvasRenderingContext2D, private readonly clock: ViewClock) {
    const random = mulberry(7);
    for (let i = 0; i < 36; i++) this.twinkles.push({ x: random() * CONFIG.arena.width, y: random() * CONFIG.arena.height, size: 0.8 + random() * 1.2, phase: random() * TAU, speed: 0.6 + random() * 1.8 });
    const ember = mulberry(451);
    for (let i = 0; i < EMBERS; i++) {
      const o = i * 7;
      this.embers[o] = ember() * TAU;
      this.embers[o + 1] = 158 + ember() * 60;
      this.embers[o + 2] = 150 + ember() * 260;
      this.embers[o + 3] = 3.2 + ember() * 3.4;
      this.embers[o + 4] = ember();
      this.embers[o + 5] = 1.4 + ember() * 1.6;
      this.embers[o + 6] = 0.25 + ember() * 0.6;
    }
  }

  /** Impulse-only handle on the warp grid for modules that ripple space (FX, entities). */
  get ripples(): GridImpulse { return this.grid; }

  onEvent(event: GameEvent): void {
    if (event.type === 'reset') {
      this.grid.reset();
      this.knownRound = 1; this.knownPhase = 0; this.snapPending = true;
    } else if (event.type === 'round-start') {
      this.knownRound = event.round; this.knownPhase = 0;
    } else if (event.type === 'phase') {
      this.knownPhase = event.phase;
    }
  }

  /** Temperature tier the arena is heading for: 0 cool, 1 warm, 2 red-hot. */
  private targetHeat(game: Game, phase: number): number {
    // Between fortresses the next round is always 2+, so settle to warm.
    if (!game.castleAlive) return 1;
    if (phase === 2) return 2;
    return game.round >= CONFIG.gravity.fromRound || phase === 1 ? 1 : 0;
  }

  /** Steps the grid. Runs before EntitiesView.update, whose ship wake impulse lands after this step. */
  update(dt: number, game: Game, reducedMotion: boolean): void {
    const alive = game.castleAlive;
    const reactor = reactorPhase(game.coreHealth);
    if (game.round !== this.knownRound || (alive && reactor !== this.knownPhase)) {
      this.knownRound = game.round;
      if (alive) this.knownPhase = reactor;
      this.snapPending = true;
    }
    const heatTarget = this.targetHeat(game, reactor);
    const gravityTarget = alive && game.round >= CONFIG.gravity.fromRound ? 1 : 0;
    const reactorTarget = alive ? reactor : 0;
    if (this.snapPending) {
      this.snapPending = false;
      this.heat = heatTarget; this.gravity = gravityTarget; this.reactor = reactorTarget;
      this.grid.settle();
    } else {
      // A phase change surges in; a new round warms up over the rebuild.
      this.heat = approach(this.heat, heatTarget, heatTarget > this.heat ? 2.6 : 1.4, dt);
      this.gravity = approach(this.gravity, gravityTarget, gravityTarget > this.gravity ? 1.6 : 0.9, dt);
      this.reactor = approach(this.reactor, reactorTarget, 3, dt);
    }

    const phase = game.threats.phase;
    const baseWell = 0.6 + 0.55 * this.gravity;
    const chargeWell = alive && phase.mode !== 'idle' ? 0.9 * (phase.elapsed / CONFIG.phaseBlob.warning) : 0;
    this.grid.setWell(alive ? baseWell + reactor * 0.45 + chargeWell : 0.2);
    // Gravity field: the lattice spirals around the core, tighter as the reactor destabilises.
    const breathe = reducedMotion ? 1 : 1 + 0.06 * Math.sin(this.clock.time * 1.3);
    this.twist = this.gravity * (TWIST_BASE + TWIST_PER_PHASE * this.reactor) * breathe;
    this.grid.setField(this.twist, this.gravity * (PULL_BASE + PULL_PER_PHASE * this.reactor));
    const tint = this.mix(GLOW_TINT, this.heat);
    this.grid.setTint(tint[0], tint[1], tint[2]);
    // Space continuously warps around the charging core and each traveling phase blob.
    if (alive) {
      if (phase.mode !== 'idle' && !reducedMotion) {
        const p = phase.elapsed / CONFIG.phaseBlob.warning;
        this.grid.impulse(CONFIG.castle.x, CONFIG.castle.y, -48 * p, 190, GRID_MAGENTA);
      }
      for (const blob of game.threats.blobs) {
        const wobble = reducedMotion ? -28 : -68 - 26 * Math.sin(this.clock.time * 15 + blob.id);
        this.grid.impulse(blob.x, blob.y, wobble, 115, GRID_MAGENTA);
      }
    }
    this.grid.update(reducedMotion ? dt * 0.5 : dt, this.clock.time);
    tone.heat = this.heat; tone.gravity = this.gravity;
    this.publishHeat();
  }

  /** Interpolate a per-tier colour table at `heat` into a shared scratch tuple. */
  private mix(table: readonly RGB[], heat: number): [number, number, number] {
    const h = Math.max(0, Math.min(table.length - 1, heat));
    const lower = Math.min(table.length - 2, Math.floor(h));
    const f = h - lower;
    const a = table[lower]!; const b = table[lower + 1]!;
    const out = this.mixed;
    out[0] = Math.round(a[0] + (b[0] - a[0]) * f);
    out[1] = Math.round(a[1] + (b[1] - a[1]) * f);
    out[2] = Math.round(a[2] + (b[2] - a[2]) * f);
    return out;
  }

  private mixScalar(table: readonly number[], heat: number): number {
    const h = Math.max(0, Math.min(table.length - 1, heat));
    const lower = Math.min(table.length - 2, Math.floor(h));
    const a = table[lower]!; const b = table[lower + 1]!;
    return a + (b - a) * (h - lower);
  }

  /** Mirror the temperature into CSS so the page letterbox warms with the arena. */
  private publishHeat(): void {
    if (typeof document === 'undefined') return;
    const warm = Math.round(Math.min(1, this.heat) * 50) / 50;
    const hot = Math.round(Math.max(0, this.heat - 1) * 50) / 50;
    if (warm === this.publishedWarm && hot === this.publishedHot) return;
    this.publishedWarm = warm; this.publishedHot = hot;
    const style = document.documentElement.style;
    style.setProperty('--arena-warm', String(warm));
    style.setProperty('--arena-hot', String(hot));
  }

  // Static deep-space backdrop for one temperature tier, rendered once: a
  // nebula wash around the fortress, clouds, three depths of stars and a
  // vignette that frames the arena.
  private buildBackground(tier: number): HTMLCanvasElement {
    const look = BACKDROPS[tier] ?? BACKDROPS[0]!;
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = CONFIG.arena.width * scale; canvas.height = CONFIG.arena.height * scale;
    const b = canvas.getContext('2d')!;
    b.scale(scale, scale);
    const W = CONFIG.arena.width; const H = CONFIG.arena.height;
    b.fillStyle = PALETTE.background; b.fillRect(0, 0, W, H);
    const wash = b.createRadialGradient(CONFIG.castle.x, CONFIG.castle.y, 0, CONFIG.castle.x, CONFIG.castle.y, tier === 0 ? 520 : tier === 1 ? 540 : 600);
    for (const [offset, color] of look.wash) wash.addColorStop(offset, color);
    b.fillStyle = wash; b.fillRect(0, 0, W, H);
    for (const [x, y, r, color] of look.clouds) {
      const cloud = b.createRadialGradient(x, y, 0, x, y, r);
      cloud.addColorStop(0, color); cloud.addColorStop(1, 'rgba(0, 0, 0, 0)');
      b.fillStyle = cloud; b.fillRect(0, 0, W, H);
    }
    const random = mulberry(1980);
    for (let i = 0; i < CONFIG.feedback.stars; i++) {
      const depth = random();
      const size = depth < 0.7 ? 0.6 : depth < 0.93 ? 1 : 1.5;
      b.globalAlpha = 0.18 + depth * 0.5;
      b.fillStyle = random() < 0.15 ? '#FFD9B8' : random() < 0.3 ? '#B8D8FF' : '#E6EEF8';
      b.fillRect(random() * W, random() * H, size, size);
    }
    b.globalAlpha = 1;
    const vignette = b.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)'); vignette.addColorStop(1, look.vignette);
    b.fillStyle = vignette; b.fillRect(0, 0, W, H);
    return canvas;
  }

  /**
   * The backdrop is authored at 2x and used to be bilinearly resampled into the
   * arena every frame (~3.7 ms in a software canvas). Resample it once per
   * canvas transform into an opaque device-pixel cache that keeps the same
   * sub-pixel phase, so the per-frame draw is an unfiltered 1:1 copy of the
   * exact same pixels. Returns undefined for transforms it cannot cache.
   */
  private deviceBackground(tier: number, base: DOMMatrix): HTMLCanvasElement | undefined {
    if (base.b !== 0 || base.c !== 0 || base.a <= 0 || base.d <= 0) return undefined;
    const slot = this.backdrops[tier]!;
    const key = slot.key;
    if (slot.device && key[0] === base.a && key[1] === base.d && key[2] === base.e && key[3] === base.f) return slot.device;
    slot.source ??= this.buildBackground(tier);
    const x = base.e; const y = base.f + CONFIG.arena.hud * base.d;
    const fx = x - Math.floor(x); const fy = y - Math.floor(y);
    const canvas = slot.device ?? document.createElement('canvas');
    canvas.width = Math.ceil(fx + CONFIG.arena.width * base.a);
    canvas.height = Math.ceil(fy + CONFIG.arena.height * base.d);
    const b = canvas.getContext('2d', { alpha: false });
    if (!b) return undefined;
    // Same backing colour and the same resampling transform as the old per-frame draw.
    b.fillStyle = PALETTE.background; b.fillRect(0, 0, canvas.width, canvas.height);
    b.setTransform(base.a, 0, 0, base.d, fx, fy);
    b.drawImage(slot.source, 0, 0, CONFIG.arena.width, CONFIG.arena.height);
    key[0] = base.a; key[1] = base.d; key[2] = base.e; key[3] = base.f;
    slot.device = canvas;
    // Three tiers of 2x sources would hold ~33 MB; rebuild one on the rare resize instead.
    slot.source = undefined;
    return canvas;
  }

  private drawBackdrop(tier: number, alpha: number, base: DOMMatrix): void {
    const c = this.ctx;
    c.globalAlpha = alpha;
    const cached = this.deviceBackground(tier, base);
    if (cached) {
      // Integer-aligned 1:1 copy; the arena clip set by Renderer.draw() still applies.
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(cached, Math.floor(base.e), Math.floor(base.f + CONFIG.arena.hud * base.d));
      c.restore();
    } else {
      const slot = this.backdrops[tier]!;
      slot.source ??= this.buildBackground(tier);
      c.drawImage(slot.source, 0, 0, CONFIG.arena.width, CONFIG.arena.height);
    }
    c.globalAlpha = 1;
  }

  private glowGradient(phase: number): CanvasGradient {
    let glow = this.glows[phase];
    if (!glow) {
      glow = this.ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [offset, color] of GLOW_STOPS[phase] ?? GLOW_STOPS[0]!) glow.addColorStop(offset, color);
      this.glows[phase] = glow;
    }
    return glow;
  }

  private drawGlow(phase: number, alpha: number, reducedMotion: boolean): void {
    if (alpha <= 0.003) return;
    const c = this.ctx;
    const beat = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(this.clock.time * (2.2 + phase * 3.2));
    const radius = (GLOW_RADIUS[phase] ?? 130) + (phase === 2 ? beat * 10 : phase === 1 ? beat * 6 : 0);
    c.save();
    c.translate(CONFIG.castle.x, CONFIG.castle.y); c.scale(radius, radius);
    c.globalAlpha = alpha * (phase === 0 ? 0.85 + 0.3 * beat : 0.8 + 0.4 * beat);
    c.fillStyle = this.glowGradient(phase);
    // The gradient is fully transparent beyond its unit radius, so only fill its bounds.
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }

  /** Backdrop, twinkling stars and reactor glow. Arena space, before the camera shake/kick/zoom. */
  drawSpace(game: Game, reducedMotion: boolean, base: DOMMatrix): void {
    const c = this.ctx;
    // Crossfade between the two temperature tiers that bracket `heat`
    // (a single opaque copy whenever it has settled on a tier).
    const heat = Math.max(0, Math.min(2, this.heat));
    const lower = Math.min(1, Math.floor(heat));
    const blend = heat - lower;
    if (blend >= 0.997) this.drawBackdrop(lower + 1, 1, base);
    else {
      this.drawBackdrop(lower, 1, base);
      if (blend > 0.003) this.drawBackdrop(lower + 1, blend, base);
    }
    c.fillStyle = '#E6EEF8';
    for (const star of this.twinkles) {
      c.globalAlpha = reducedMotion ? 0.45 : 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(this.clock.time * star.speed + star.phase));
      c.fillRect(star.x, star.y, star.size, star.size);
    }
    c.globalAlpha = 1;
    if (game.castleAlive) {
      const glowLower = Math.min(1, Math.floor(this.reactor));
      const glowBlend = this.reactor - glowLower;
      this.drawGlow(glowLower, 1 - glowBlend, reducedMotion);
      this.drawGlow(glowLower + 1, glowBlend, reducedMotion);
    }
    c.globalAlpha = 1;
  }

  /** Warp grid mesh and glow. `deviceScale` is device px per arena unit under the camera transform. */
  drawGrid(game: Game, deviceScale: number): void {
    this.deviceScale = deviceScale;
    const rgb = this.mix(GRID_RGB, this.heat);
    // Later rounds run the lattice a little brighter still.
    const roundBoost = 0.01 * Math.min(3, Math.max(0, game.round - CONFIG.gravity.fromRound));
    // While a critical castle stands, impact ripples on the lattice are muted
    // toward maroon so the grid stays recessive behind the hostiles (the
    // castle kill itself lights the grid at full strength).
    const mute = game.castleAlive ? Math.max(0, Math.min(1, this.reactor - 1)) : 0;
    this.grid.draw(this.ctx, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`, this.mixScalar(GRID_ALPHA, this.heat) + roundBoost, deviceScale, mute);
  }

  /**
   * Round 2+ gravity field, drawn under every entity: besides twisting the
   * grid itself, a visible vortex (spiral arms and a turning horizon) and
   * faint inflow comets ride the same spiral from the edge of the field into
   * the shield band, so the well and the direction of its pull read at a
   * glance. At critical, hazard ambience joins in (see drawHazards).
   *
   * Everything here is drawn source-over in solid colours and batched into a
   * handful of paths: in a software canvas, additive or gradient strokes take
   * Skia's generic raster pipeline and every stroke call has a fixed cost,
   * while low-alpha solid source-over strokes over the dark backdrop look the
   * same and hit its fast blitters.
   */
  drawGravity(game: Game, reducedMotion: boolean): void {
    if (!game.castleAlive) return;
    const strength = this.gravity;
    const critical = Math.max(0, Math.min(1, this.reactor - 1));
    if (strength <= 0.01 && critical <= 0.01) return;
    const c = this.ctx;
    c.save();
    c.translate(CONFIG.castle.x, CONFIG.castle.y);
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (strength > 0.01) {
      this.drawVortex(strength, reducedMotion);
      this.drawStreaks(strength, reducedMotion);
    }
    if (critical > 0.01) this.drawHazards(game, critical, reducedMotion);
    c.restore();
  }

  /** Dashed horizon ring and dotted field boundary, built once in castle space. */
  private horizonPaths(): { inner: Path2D; outer: Path2D } {
    if (this.horizon) return this.horizon;
    const inner = new Path2D(); const outer = new Path2D();
    const innerR = CONFIG.gravity.innerRadius + 2;
    for (let i = 0; i < HORIZON_DASHES; i++) {
      const a = i * TAU / HORIZON_DASHES;
      inner.moveTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
      inner.arc(0, 0, innerR, a, a + TAU / HORIZON_DASHES * 0.58);
    }
    const outerR = CONFIG.gravity.outerRadius;
    for (let i = 0; i < BOUNDARY_DOTS; i++) {
      const a = i * TAU / BOUNDARY_DOTS;
      outer.rect(Math.cos(a) * outerR - 0.9, Math.sin(a) * outerR - 0.9, 1.8, 1.8);
    }
    this.horizon = { inner, outer };
    return this.horizon;
  }

  /**
   * Spiral arms wound through the gravity band along the grid's twist plus an
   * extra curl, turning slowly with the inflow, and a dashed horizon ring
   * where the pull ends. The arms' radial fade is stepped per band (one path
   * per band holds every arm).
   */
  private drawVortex(strength: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const innerR = CONFIG.gravity.innerRadius;
    const outerR = CONFIG.gravity.outerRadius;
    const turn = reducedMotion ? 0.4 : this.clock.time * (0.2 + 0.07 * this.reactor);
    const r0 = outerR + 24; const r1 = innerR + 6;
    const bands = this.armBands;
    for (let band = 0; band < ARM_BANDS; band++) bands[band] = new Path2D();
    for (let k = 0; k < VORTEX_ARMS; k++) {
      const base = turn + k * TAU / VORTEX_ARMS;
      let px = 0; let py = 0;
      for (let i = 0; i < ARM_POINTS; i++) {
        const u = i / (ARM_POINTS - 1);
        const r = r0 + (r1 - r0) * u;
        const angle = base + this.twist * (1 - smoothstep(150, 470, r)) + ARM_CURL * (0.4 * u + 0.6 * u * u);
        const x = Math.cos(angle) * r; const y = Math.sin(angle) * r;
        if (i > 0) {
          const path = bands[Math.min(ARM_BANDS - 1, Math.floor((i - 1) / ARM_BAND_STEPS))]!;
          if ((i - 1) % ARM_BAND_STEPS === 0) path.moveTo(px, py);
          path.lineTo(x, y);
        }
        px = x; py = y;
      }
    }
    const critical = Math.max(0, Math.min(1, this.reactor - 1));
    const intensity = strength * (0.85 + 0.2 * this.reactor) * (1 - 0.3 * critical);
    const [r, g, b] = this.mix(VORTEX_RGB, this.heat);
    c.strokeStyle = c.fillStyle = `rgb(${r},${g},${b})`;
    c.save();
    c.lineCap = 'butt';
    // A soft sheath, then a crisp
    // filament drawn as a device hairline where the scale allows (Skia's
    // fast hairline rasterizer; see WarpGrid.draw), with alpha raised to
    // keep the same ink.
    const hairline = this.deviceScale > 1 && this.deviceScale <= 1.4;
    for (let band = 0; band < ARM_BANDS; band++) {
      const profile = ARM_PROFILE[band] ?? 0;
      c.globalAlpha = intensity * profile * 0.13; c.lineWidth = 15; c.stroke(bands[band]!);
    }
    c.lineWidth = hairline ? 0.995 / this.deviceScale : 1.3;
    for (let band = 0; band < ARM_BANDS; band++) {
      const profile = ARM_PROFILE[band] ?? 0;
      c.globalAlpha = Math.min(1, intensity * profile * (hairline ? 0.55 : 0.42)); c.stroke(bands[band]!);
    }
    // Horizon: a dashed ring where the pull fades out, turning with the arms,
    // and a faint dotted boundary at the edge of the field.
    const { inner, outer } = this.horizonPaths();
    c.rotate(turn * 1.6);
    c.globalAlpha = intensity * 0.36; c.lineWidth = 1.5;
    c.stroke(inner);
    c.rotate(-turn * 2.1);
    c.globalAlpha = intensity * 0.22;
    c.fill(outer);
    c.restore();
  }

  /** Inflow comets riding the spiral arms from the edge of the field into the shield band. */
  private drawStreaks(strength: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const innerR = CONFIG.gravity.innerRadius;
    const outerR = CONFIG.gravity.outerRadius;
    const span = outerR - innerR;
    const twist = this.twist;
    const speed = 0.15 + 0.035 * this.reactor;
    const points = this.streakPoints; const fades = this.streakFades;
    for (let s = 0; s < STREAKS; s++) {
      const arm = s * TAU / STREAKS + (s % 3) * 0.09;
      const head = reducedMotion ? ((s * 0.618) % 1) : ((s * 0.618 + this.clock.time * speed) % 1);
      fades[s] = Math.sin(head * Math.PI);
      const length = 0.11 + 0.04 * (s % 2);
      for (let k = 0; k < STREAK_POINTS; k++) {
        const u = Math.max(0, head - length * (k / (STREAK_POINTS - 1)));
        const r = outerR - u * span;
        // Same spiral the grid nodes follow (see WarpGrid.setField), plus the inflow sweep.
        const angle = arm + twist * (1 - smoothstep(150, 470, r)) + u * 0.5;
        const o = (s * STREAK_POINTS + k) * 2;
        points[o] = Math.cos(angle) * r; points[o + 1] = Math.sin(angle) * r;
      }
    }
    const rgb = this.mix(STREAK_RGB, this.heat);
    c.strokeStyle = c.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    const alpha = strength * (0.3 + 0.06 * this.reactor);
    // Comets: a faint tapering tail and a brighter head, batched by fade level.
    for (let level = 0; level < STREAK_LEVELS; level++) {
      const low = level / STREAK_LEVELS; const high = (level + 1) / STREAK_LEVELS;
      const fade = alpha * (level + 0.6) / STREAK_LEVELS;
      for (let part = 0; part < 3; part++) {
        c.beginPath();
        let any = false;
        for (let s = 0; s < STREAKS; s++) {
          const f = fades[s]!;
          if (f <= 0.02 || f < low || f >= high + (level === STREAK_LEVELS - 1 ? 1 : 0)) continue;
          const o = s * STREAK_POINTS * 2;
          any = true;
          if (part === 2) { c.rect(points[o]! - 1.25, points[o + 1]! - 1.25, 2.5, 2.5); continue; }
          // part 0: tail (points 5..2), part 1: head (points 2..0).
          const from = part === 0 ? STREAK_POINTS - 1 : 2; const to = part === 0 ? 2 : 0;
          c.moveTo(points[o + from * 2]!, points[o + from * 2 + 1]!);
          for (let k = from - 1; k >= to; k--) c.lineTo(points[o + k * 2]!, points[o + k * 2 + 1]!);
        }
        if (!any) break;
        if (part === 2) { c.globalAlpha = Math.min(1, fade * 1.6); c.fill(); }
        else { c.globalAlpha = fade * (part === 0 ? 0.3 : 0.85); c.lineWidth = part === 0 ? 1 : 1.8; c.stroke(); }
      }
    }
  }

  /**
   * Critical reactor ambience, behind every entity and well under the
   * contrast of real threats: embers drifting off the overheating core,
   * heat-haze arcs rolling outward, and brief crackles arcing off live
   * outer-shield segments into the void. Castle space; batched like the
   * field above (one path per haze wave and per ember brightness level).
   */
  private drawHazards(game: Game, amount: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const time = reducedMotion ? 1.7 : this.clock.time;
    // Heat haze: wobbling partial arcs that expand and fade.
    c.strokeStyle = 'rgb(150, 40, 50)';
    for (let w = 0; w < HAZE_WAVES; w++) {
      const cycle = time / HAZE_PERIOD + w / HAZE_WAVES;
      const u = cycle - Math.floor(cycle);
      const epoch = Math.floor(cycle) * HAZE_WAVES + w;
      const radius = 160 + 250 * u;
      const fade = amount * Math.min(1, u * 5) * Math.pow(1 - u, 1.3);
      if (fade <= 0.01) continue;
      c.beginPath();
      for (let arc = 0; arc < 4; arc++) {
        const start = hash(epoch * 3.1 + arc) * TAU;
        const sweep = 0.6 + 0.5 * hash(epoch * 7.7 + arc);
        for (let i = 0; i <= 12; i++) {
          const theta = start + sweep * (i / 12);
          const r = radius + 4 * Math.sin(theta * 9 + time * 5 + arc);
          const x = Math.cos(theta) * r; const y = Math.sin(theta) * r;
          if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
      }
      c.globalAlpha = fade * 0.1; c.lineWidth = 12; c.stroke();
      c.globalAlpha = fade * 0.32; c.lineWidth = 1.6; c.stroke();
    }
    // Embers: tiny warm motes spiralling out of the reactor band.
    for (let level = 0; level < EMBER_LEVELS; level++) {
      for (let tone = 0; tone < 2; tone++) {
        c.beginPath();
        let any = false;
        for (let i = tone; i < EMBERS; i += 2) {
          const o = i * 7;
          const period = this.embers[o + 3]!;
          const cycle = time / period + this.embers[o + 4]!;
          const u = cycle - Math.floor(cycle);
          const flicker = reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(time * 13 + i * 2.3);
          const glow = Math.sin(Math.PI * u) * flicker;
          if (Math.min(EMBER_LEVELS - 1, Math.floor(glow * EMBER_LEVELS)) !== level || glow < 0.08) continue;
          const r = this.embers[o + 1]! + this.embers[o + 2]! * u;
          const theta = this.embers[o]! + this.embers[o + 6]! * u + time * 0.08;
          const size = this.embers[o + 5]! * (1 - 0.4 * u);
          c.rect(Math.cos(theta) * r - size / 2, Math.sin(theta) * r - size / 2, size, size);
          any = true;
        }
        if (!any) continue;
        // Dim rose-ash motes: the spark-orange range belongs to the hostiles.
        c.globalAlpha = amount * 0.6 * (level + 0.7) / EMBER_LEVELS;
        c.fillStyle = tone === 0 ? '#C98A86' : '#94484E';
        c.fill();
      }
    }
    // Discharge crackles: short jagged bolts off live outer-ring segments.
    const ring = game.rings[0];
    if (!ring || reducedMotion) return;
    const face = ring.radius + CONFIG.castle.thickness / 2;
    const sector = TAU / CONFIG.castle.sectors;
    const bolt = this.bolt;
    for (let k = 0; k < DISCHARGES; k++) {
      const period = 0.75 + 0.29 * k;
      const cycle = time / period + k * 0.31;
      const local = (cycle - Math.floor(cycle)) * period;
      if (local > BOLT_LIFE) continue;
      const epoch = Math.floor(cycle) * 17 + k * 5;
      const angle = hash(epoch) * TAU;
      const index = Math.floor((((angle - ring.angle) % TAU + TAU) % TAU) / sector) % CONFIG.castle.sectors;
      if ((ring.segments[index]?.hp ?? 0) <= 0) continue;
      const reach = 34 + 46 * hash(epoch + 0.5);
      const nx = Math.cos(angle); const ny = Math.sin(angle);
      for (let p = 0; p < BOLT_POINTS; p++) {
        const t = p / (BOLT_POINTS - 1);
        const jag = p === 0 ? 0 : (hash(epoch * 1.3 + p + Math.floor(local * 40)) - 0.5) * 14 * Math.sin(Math.PI * Math.min(1, t * 1.2));
        const r = face + reach * t;
        bolt[p * 2] = nx * r - ny * jag; bolt[p * 2 + 1] = ny * r + nx * jag;
      }
      const flash = amount * (1 - local / BOLT_LIFE);
      c.beginPath();
      c.moveTo(bolt[0]!, bolt[1]!);
      for (let p = 1; p < BOLT_POINTS; p++) c.lineTo(bolt[p * 2]!, bolt[p * 2 + 1]!);
      c.strokeStyle = 'rgb(170, 60, 80)'; c.globalAlpha = flash * 0.14; c.lineWidth = 6; c.stroke();
      c.strokeStyle = '#F0C8C8'; c.globalAlpha = flash * 0.4; c.lineWidth = 1.1; c.stroke();
    }
  }

  // Arena-only bloom: capture and blur strictly the playable arena slice so HUD
  // and footer text never bleed into the playfield or get hazed.
  // The glow is captured and filtered at quarter resolution. Drawing it back
  // with one 4x bilinear stretch over the whole arena was the costliest single
  // draw (~3.9 ms in a software canvas); instead it is bilinearly upscaled 2x
  // into a half-resolution buffer (a quarter of the pixels) and that buffer is
  // stretched unfiltered onto the arena. The glow is blurred over ~10 device
  // px, so the unfiltered stage shifts samples by at most 1/8 of a bloom texel
  // (measured: no pixel differs by more than 7/255), for ~40% of the cost.
  /** Device space. `boost` (0..1+) is the transient extra bloom FxView requests on big hits. */
  drawBloom(base: DOMMatrix, boost: number): void {
    const c = this.ctx; const canvas = c.canvas;
    const scale = base.a;
    const top = Math.round(CONFIG.arena.hud * scale);
    const arenaHeight = Math.round(CONFIG.arena.height * scale);
    // The canvas can be wider than the arena (widescreen side panels): bloom
    // only the arena's device rect.
    const left = Math.round(base.e);
    const arenaWidth = Math.min(canvas.width - left, Math.round(CONFIG.arena.width * scale));
    const w = Math.max(1, Math.round(arenaWidth / 4));
    const h = Math.max(1, Math.round(arenaHeight / 4));
    if (!this.bloom || this.bloom.width !== w || this.bloom.height !== h) {
      this.bloom = document.createElement('canvas'); this.bloom.width = w; this.bloom.height = h;
      this.bloomContext = this.bloom.getContext('2d');
      if (this.bloomContext && typeof this.bloomContext.filter !== 'string') this.bloomContext = null;
      this.bloomMid = document.createElement('canvas'); this.bloomMid.width = w * 2; this.bloomMid.height = h * 2;
      this.bloomMidContext = this.bloomMid.getContext('2d');
    }
    const b = this.bloomContext; if (!b) return;
    b.globalCompositeOperation = 'copy';
    b.filter = 'blur(2.5px) brightness(1.55) contrast(1.15)';
    b.drawImage(canvas, left, top, arenaWidth, arenaHeight, 0, 0, w, h);
    b.filter = 'none';
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, 0.55 + boost * 0.42);
    const m = this.bloomMidContext;
    if (m && this.bloomMid) {
      m.globalCompositeOperation = 'copy';
      m.drawImage(this.bloom, 0, 0, w, h, 0, 0, w * 2, h * 2);
      c.imageSmoothingEnabled = false;
      c.drawImage(this.bloomMid, 0, 0, w * 2, h * 2, left, top, arenaWidth, arenaHeight);
    } else {
      c.drawImage(this.bloom, 0, 0, w, h, left, top, arenaWidth, arenaHeight);
    }
    c.restore();
  }

  /** Empty slot: composition space, after the bloom, before telegraphs' danger vignette. */
  drawPostBloom(_game: Game, _reducedMotion: boolean): void { /* reserved for world/escalation visuals */ }

  private frameRule(tier: number): CanvasGradient {
    let rule = this.frameRules[tier];
    if (!rule) {
      const [r, g, b] = FRAME_RGB[tier] ?? FRAME_RGB[0]!;
      const [sr, sg, sb] = FRAME_SLATE[tier] ?? FRAME_SLATE[0]!;
      const accent = (a: number) => `rgba(${r}, ${g}, ${b}, ${a})`;
      const slate = `rgba(${sr}, ${sg}, ${sb}, 0.72)`;
      rule = this.ctx.createLinearGradient(0, 0, CONFIG.arena.width, 0);
      rule.addColorStop(0, accent(0.34));
      rule.addColorStop(0.18, slate);
      rule.addColorStop(0.5, accent(0.3));
      rule.addColorStop(0.82, slate);
      rule.addColorStop(1, accent(0.34));
      this.frameRules[tier] = rule;
    }
    return rule;
  }

  /** HUD/footer divider rules and arena corner brackets, tinted by the arena temperature. Composition space. */
  drawFrame(): void {
    const c = this.ctx;
    const W = CONFIG.arena.width;
    const top = CONFIG.arena.hud;
    const bottom = CONFIG.arena.hud + CONFIG.arena.height;
    c.save();
    // Crisp horizontal HUD & footer divider rules, crossfaded between temperature tiers.
    const heat = Math.max(0, Math.min(2, this.heat));
    const lower = Math.min(1, Math.floor(heat));
    const blend = heat - lower;
    c.lineWidth = 1;
    for (const [tier, alpha] of [[lower, 1 - blend], [lower + 1, blend]] as const) {
      if (alpha <= 0.003) continue;
      c.globalAlpha = alpha;
      c.strokeStyle = this.frameRule(tier);
      c.beginPath();
      c.moveTo(0, top + 0.5); c.lineTo(W, top + 0.5);
      c.moveTo(0, bottom - 0.5); c.lineTo(W, bottom - 0.5);
      c.stroke();
    }
    c.globalAlpha = 1;

    // Geometric arcade corner micro-brackets inside the arena perimeter.
    const [r, g, b] = this.mix(FRAME_RGB, heat);
    c.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.5)`; c.lineWidth = 1.5;
    const inset = 7; const arm = 12;
    c.beginPath();
    // Top-left
    c.moveTo(inset, top + inset + arm); c.lineTo(inset, top + inset); c.lineTo(inset + arm, top + inset);
    // Top-right
    c.moveTo(W - inset - arm, top + inset); c.lineTo(W - inset, top + inset); c.lineTo(W - inset, top + inset + arm);
    // Bottom-left
    c.moveTo(inset, bottom - inset - arm); c.lineTo(inset, bottom - inset); c.lineTo(inset + arm, bottom - inset);
    // Bottom-right
    c.moveTo(W - inset - arm, bottom - inset); c.lineTo(W - inset, bottom - inset); c.lineTo(W - inset, bottom - inset - arm);
    c.stroke();

    // Subtle HUD center-round flanking brackets & side micro-ticks.
    c.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.32)`; c.lineWidth = 1;
    c.beginPath();
    c.moveTo(418, 13); c.lineTo(412, 13); c.lineTo(412, 36); c.lineTo(418, 36);
    c.moveTo(542, 13); c.lineTo(548, 13); c.lineTo(548, 36); c.lineTo(542, 36);
    // Small divider notches along top & bottom rails.
    for (const tx of [240, 720]) {
      c.moveTo(tx, top + 0.5); c.lineTo(tx, top + 4.5);
      c.moveTo(tx, bottom - 0.5); c.lineTo(tx, bottom - 4.5);
    }
    c.stroke();
    c.restore();
  }
}
