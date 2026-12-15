// Transient feedback: sparks, streaks and embers (a batched additive pool),
// debris shards, pulses (shockwave rings), fireballs, glints, muzzle flares
// and release beams, screen shakes, camera kick and zoom, the screen flash and its bloom
// boost, the castle-kill set piece and the game-over grade, plus the event ->
// VFX spawning that drives them, including warp-grid ripples and travelling
// grid shock fronts.
//
// Colour discipline: player cyan belongs to the player's own feedback (muzzle
// flash, thrust, the ship's death). Hostile releases are orange, the castle
// kill is fire-coloured (white -> gold -> orange -> red) with only ash-tinted
// ring shards, so the ship stays the one cyan object in the climax.
//
// Cosmetic randomness uses the global Math.random, which the capture harness
// seeds, so captures are repeatable. Nothing here feeds back into gameplay.
import { CONFIG, PALETTE, TAU } from '../config';
import type { Game, GameEvent } from '../game';
import { SECTOR_ANGLE, cannonRay, clearCastleRay } from '../geometry';
import { wrappedDelta } from '../math';
import { GRID_CYAN, GRID_MAGENTA, GRID_ORANGE, GRID_RED, RING_COLORS, SIDES } from './common';
import type { GridImpulse } from './common';

type Rgb = readonly [number, number, number];
const GRID_GOLD: Rgb = [255, 196, 104];
// Shield-impact grid tints, one per ring (outer, middle, inner).
const GRID_RINGS: readonly Rgb[] = [[92, 184, 255], [185, 140, 255], [77, 232, 200]];

// Additive spark palette, index-addressed so the pool can batch by colour.
const SPARK_COLORS = [
  '#FFFFFF', '#FFF4D6', PALETTE.warning, PALETTE.hostile, '#FF3D2E', PALETTE.playerAccent, PALETTE.phase,
  '#FF9BEA', '#5CB8FF', '#B98CFF', '#4DE8C8', '#FF9A3C', PALETTE.player, PALETTE.text,
] as const;
const WHITE = 0; const HOT = 1; const GOLD = 2; const ORANGE = 3; const RED = 4; const CYAN = 5; const MAGENTA = 6;
const PINK = 7; const AMBER = 11; const PLAYER = 12; const DUST = 13;
// Brightened ring tints: the shield colours are muted for the silhouettes, too dim as additive sparks.
const RING_SPARK = [8, 9, 10] as const;
const RING_BRIGHT = ['#5CB8FF', '#B98CFF', '#4DE8C8'] as const;
// Saturated ring hues for compact shield-impact flashes (never white or pale cyan).
const RING_HOT = ['#2E9BFF', '#9A62FF', '#18E0B4'] as const;
// Castle-kill ring chunks: dark ash-tinted bodies, desaturated ring-hue rims and a hot edge.
// Segment-break chunks: deep saturated ring-hue bodies (rimmed with RING_HOT).
const RING_CHUNK = ['#245E98', '#5A3C9C', '#1A7E6C'] as const;
const RING_ASH_BODY = ['#3E5262', '#4D4462', '#3C5852'] as const;
const RING_ASH = ['#8DA3B6', '#A797BE', '#8AB0A6'] as const;
const SHARD_EDGE = '#FFA24A';
// Player muzzle flash: a white-cyan hot core and saturated cyan rays.
const MUZZLE_RAY = '#14D2FF';
const MUZZLE_CORE = '#E8FDFF';

// Spark pool. Separate from (and much larger than) the debris cap, because it
// is drawn in a handful of batched fills: one path per colour x alpha level.
const SPARK_CAP = 1500;
const LEVEL_ALPHA = [0.3, 0.55, 0.8, 1] as const;
const LEVEL_WIDTH = [1.0, 1.35, 1.75, 2.2] as const;
const STREAK_KEYS = SPARK_COLORS.length * 4;
const CORE_BASE = STREAK_KEYS;
const EMBER_BASE = CORE_BASE + 1;
const PATH_KEYS = EMBER_BASE + SPARK_COLORS.length * 4;

// Castle-kill timeline (FX seconds): the opening blast, then staggered
// secondary detonations so the set piece keeps peaking through the slow-mo.
const CLIMAX_STAGES = [0, 0.07, 0.14, 0.2, 0.32, 0.5, 0.75] as const;
const CLIMAX_END = 2.4;
// Held fire (one shot every CONFIG.bullet.interval) keeps a flickering muzzle
// flame alive between shots; each shot adds a brief bright pop on top.
const MUZZLE_HOLD = CONFIG.bullet.interval * 1.2;
const MUZZLE_FADE = 0.07;
const MUZZLE_POP = 0.06;
// Cannon release beam: the lit lane grows out from the barrel in BEAM_GROW seconds.
const BEAM_GROW = 0.045;
const DENT_LIFE = 1.3;

interface Spark { x: number; y: number; ox: number; oy: number; vx: number; vy: number; age: number; life: number; size: number; drag: number; color: number; ember: boolean; seed: number; }
/**
 * Arc chunks are curved slabs of ring (`size` is their half arc length, `thick`
 * their radial thickness, `color` the body, `rim` the outline and `edge` a hot
 * outer face that cools over `heat` seconds); polygon shards use `size` as a
 * scale and `core` as their inner line. `emberColor` tints shed embers.
 */
interface Debris {
  x: number; y: number; vx: number; vy: number; age: number; lifetime: number; color: string; size: number; angle: number; spin: number; drag: number;
  arcRadius?: number; thick?: number; rim?: string; edge?: string; heat?: number;
  points?: readonly (readonly [number, number])[]; core?: string; solid?: boolean; embers?: boolean; emberColor?: number;
}
/** A live simulation body an effect rides on (read only), interpolated the way the entity layer draws it. */
interface Anchor { readonly x: number; readonly y: number; readonly previous: { readonly x: number; readonly y: number } }
/**
 * `over` pulses draw above the entities (compact hit rings that must not hide
 * what they hit). With `follow`, x/y are an offset from that body.
 */
interface Pulse { x: number; y: number; age: number; lifetime: number; start: number; end: number; color: string; wave: boolean; width?: number; ease: boolean; band: boolean; over: boolean; solid: boolean; follow?: Anchor; }
/** A straight tapered light streak along `angle`, from `from` to `to` px out: the cannon's release beam, a blob's knock-back. */
interface Beam { x: number; y: number; angle: number; from: number; to: number; age: number; life: number; width: number; tail: number; color: string; core: string; over: boolean; follow?: Anchor; }
interface Shake { age: number; duration: number; strength: number; phase: number; }
interface Fireball { x: number; y: number; age: number; life: number; r0: number; r1: number; grow: number; heat: number; seed: number; }
interface GridWave { x: number; y: number; age: number; life: number; r0: number; r1: number; strength: number; radius: number; color: Rgb; }
/** kind 0: four-point star; 1: cannon muzzle cone. */
/** `hot` is the inner-ray colour (white unless the flash must keep its hue). */
interface Glint { x: number; y: number; age: number; life: number; size: number; angle: number; color: string; hot: string; halo: CanvasGradient; kind: 0 | 1; }
/** `solid` paints the ring source-over on a dark sleeve, so it keeps its hue over a bright lane. */
interface PulseOptions { ease?: boolean; band?: boolean; over?: boolean; solid?: boolean; follow?: Anchor; }
interface Burst {
  count: number;
  /** Centre direction and full angular spread; without a spread the burst is an even all-round ring. */
  dir?: number; spread?: number;
  speed: readonly [number, number]; life: readonly [number, number];
  colors: readonly number[];
  size?: number; drag?: number; offset?: number; ember?: boolean; delay?: number;
  /** Below 1 skews speeds toward the fast end. */
  bias?: number;
  vx?: number; vy?: number;
}

const HULL_SHARDS: readonly (readonly (readonly [number, number])[])[] = [
  [[21, 0], [4, -8], [8, 3], [21, 0]],
  [[3, -8], [-12, -12], [-3, 0], [3, -8]],
  [[3, 8], [-12, 12], [-3, 0], [3, 8]],
  [[-12, -10], [-12, 10], [-4, 0], [-12, -10]],
  [[12, -3], [1, -6], [6, 4], [12, -3]],
  [[10, 3], [-2, 6], [3, -3], [10, 3]],
  [[-4, -9], [-14, -4], [-6, 2], [-4, -9]],
  [[-4, 9], [-14, 4], [-6, -2], [-4, 9]],
  [[7, -1], [-1, -4], [1, 3], [7, -1]],
  [[-6, -1], [-11, -6], [-9, 3], [-6, -1]],
];
const ARMOR_SHARD: readonly (readonly [number, number])[] = [[-6, -3], [6, -3], [8, 2], [-6, -3]];
const SPARK_SHARD: readonly (readonly [number, number])[] = [[-3, -2.5], [5, 0], [-3, 2.5], [-3, -2.5]];

function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }
function easeOut(t: number): number { const u = 1 - Math.min(1, Math.max(0, t)); return 1 - u * u * u; }
function pick(colors: readonly number[]): number { return colors[Math.floor(Math.random() * colors.length)] ?? WHITE; }

export class FxView {
  // Every transient effect collection is hard-capped: debris and pulses by
  // CONFIG.limits, sparks by SPARK_CAP, shakes by CONFIG.feedback, the rest
  // by small fixed caps.
  private debris: Debris[] = [];
  private readonly sparks: Spark[] = [];
  private sparkCount = 0;
  private readonly paths: (Path2D | undefined)[] = new Array<Path2D | undefined>(PATH_KEYS);
  private pulses: Pulse[] = [];
  private shakes: Shake[] = [];
  private fireballs: Fireball[] = [];
  private waves: GridWave[] = [];
  private glints: Glint[] = [];
  private beams: Beam[] = [];
  private emission = 0;
  private flash = 0;
  private flashColor: string = PALETTE.player;
  private flashStrength = 0;
  private bloomExtra = 0;
  private kickX = 0;
  private kickY = 0;
  private zoom = 0;
  private reduced = false;
  private muzzleAge = Infinity;
  private muzzleSeed = 0;
  private climaxAge = -1;
  private climaxStage = 0;
  private dentAge = -1;
  private wreckX = 0;
  private wreckY = 0;
  private gameOverAge = 0;
  private overlayGrade: CanvasGradient | undefined;
  // Unit-radius sprite gradients (scaled at draw time) and fixed composition gradients.
  private readonly gWhite: CanvasGradient;
  private readonly gGold: CanvasGradient;
  private readonly gOrange: CanvasGradient;
  private readonly gRed: CanvasGradient;
  private readonly gCyan: CanvasGradient;
  private readonly gMagenta: CanvasGradient;
  private readonly gRing: CanvasGradient[];

  constructor(private readonly ctx: CanvasRenderingContext2D, private readonly ripples: GridImpulse) {
    for (let i = 0; i < SPARK_CAP; i++) this.sparks.push({ x: 0, y: 0, ox: 0, oy: 0, vx: 0, vy: 0, age: 0, life: 1, size: 1, drag: 0, color: 0, ember: false, seed: i * 2.399 });
    const unit = (stops: readonly (readonly [number, string])[]): CanvasGradient => {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [at, color] of stops) g.addColorStop(at, color);
      return g;
    };
    this.gWhite = unit([[0, 'rgba(255,255,252,1)'], [0.35, 'rgba(255,250,232,0.78)'], [0.7, 'rgba(255,240,205,0.25)'], [1, 'rgba(255,236,200,0)']]);
    this.gGold = unit([[0, 'rgba(255,228,150,0.95)'], [0.45, 'rgba(255,198,96,0.55)'], [1, 'rgba(255,170,60,0)']]);
    this.gOrange = unit([[0, 'rgba(255,150,64,0.85)'], [0.5, 'rgba(255,108,48,0.42)'], [1, 'rgba(255,84,40,0)']]);
    this.gRed = unit([[0, 'rgba(255,82,52,0.5)'], [0.55, 'rgba(210,38,32,0.26)'], [1, 'rgba(150,18,24,0)']]);
    this.gCyan = unit([[0, 'rgba(190,246,255,0.95)'], [0.4, 'rgba(102,227,255,0.45)'], [1, 'rgba(102,227,255,0)']]);
    this.gMagenta = unit([[0, 'rgba(250,200,255,0.95)'], [0.4, 'rgba(217,107,255,0.5)'], [1, 'rgba(217,107,255,0)']]);
    this.gRing = RING_BRIGHT.map((color) => unit([[0, 'rgba(255,255,255,0.9)'], [0.35, color], [1, 'rgba(0,0,0,0)']]));
  }

  /** Grid ripples at half strength under reduced motion (fewer, calmer waves; the cue stays). */
  private readonly calmRipples: GridImpulse = {
    impulse: (x, y, strength, radius, color) => this.ripples.impulse(x, y, strength * (this.reduced ? 0.5 : 1), radius, color),
  };

  /** Extra bloom strength requested by recent flashes; WorldView.drawBloom consumes it. */
  get bloomBoost(): number { return this.bloomExtra; }

  suspend(): void {
    this.shakes.length = 0; this.emission = 0;
  }

  private shake(strength: number, duration: number): void {
    if (this.shakes.length >= CONFIG.feedback.shakeImpulses) this.shakes.shift();
    this.shakes.push({ age: 0, duration, strength, phase: Math.random() * TAU });
  }
  private screenFlash(color: string, strength: number, bloom = 0): void {
    this.flashColor = color; this.flashStrength = Math.min(0.18, strength); this.flash = CONFIG.feedback.flash;
    this.bloomExtra = Math.max(this.bloomExtra, bloom);
  }
  private shard(shard: Debris): void {
    if (this.debris.length < CONFIG.limits.particles) this.debris.push(shard);
  }
  private pulse(x: number, y: number, lifetime: number, start: number, end: number, color: string, wave = false, width?: number, delay = 0, options?: PulseOptions): void {
    if (this.pulses.length < CONFIG.limits.playerShots * 2) {
      this.pulses.push({ x, y, lifetime, start, end, color, wave, age: -delay, width, ease: options?.ease ?? false, band: options?.band ?? false, over: options?.over ?? false, solid: options?.solid ?? false, follow: options?.follow });
    }
  }
  /** `tail` is the far end's width as a fraction of the near end's (0 tapers to a point). */
  private beam(x: number, y: number, angle: number, from: number, to: number, life: number, width: number, tail: number, color: string, core: string, over: boolean, follow?: Anchor): void {
    if (this.beams.length >= 12) this.beams.shift();
    this.beams.push({ x, y, angle, from, to, age: 0, life, width, tail, color, core, over, follow });
  }
  private glint(x: number, y: number, size: number, life: number, color: string, halo: CanvasGradient, angle = 0, kind: 0 | 1 = 0, hot = '#FFFFFF'): void {
    if (this.glints.length >= 40) this.glints.shift();
    this.glints.push({ x, y, age: 0, life, size: size * (this.reduced ? 0.7 : 1), angle, color, hot, halo, kind });
  }
  private fireball(x: number, y: number, r0: number, r1: number, grow: number, life: number, heat: number, delay = 0): void {
    if (this.fireballs.length >= 6) this.fireballs.shift();
    this.fireballs.push({ x, y, age: -delay, life, r0, r1, grow, heat, seed: Math.random() * TAU });
  }
  private gridWave(x: number, y: number, r0: number, r1: number, life: number, strength: number, radius: number, color: Rgb): void {
    if (this.reduced) return;
    if (this.waves.length >= 8) this.waves.shift();
    this.waves.push({ x, y, age: 0, life, r0, r1, strength, radius, color });
  }
  private spark(x: number, y: number, vx: number, vy: number, life: number, color: number, size: number, drag: number, ember: boolean, delay: number): void {
    if (this.sparkCount >= SPARK_CAP) return;
    const s = this.sparks[this.sparkCount++]!;
    s.x = x; s.y = y; s.ox = x; s.oy = y; s.vx = vx; s.vy = vy; s.age = -delay; s.life = life;
    s.color = color; s.size = size; s.drag = drag; s.ember = ember;
  }
  private burst(x: number, y: number, b: Burst): void {
    const count = Math.max(1, Math.round(b.count * (this.reduced ? 0.4 : 1)));
    const size = b.size ?? 1; const drag = b.drag ?? 0; const offset = b.offset ?? 5;
    for (let i = 0; i < count; i++) {
      const angle = b.spread === undefined
        ? (i / count) * TAU + (Math.random() - 0.5) * (TAU / count) * 1.6
        : (b.dir ?? 0) + (Math.random() - 0.5) * b.spread;
      const speed = lerp(b.speed[0], b.speed[1], Math.pow(Math.random(), b.bias ?? 1));
      const ca = Math.cos(angle); const sa = Math.sin(angle);
      const r = offset * (0.35 + 0.65 * Math.random());
      this.spark(x + ca * r, y + sa * r, ca * speed + (b.vx ?? 0), sa * speed + (b.vy ?? 0),
        lerp(b.life[0], b.life[1], Math.random()), pick(b.colors), size * (0.8 + Math.random() * 0.4), drag, b.ember ?? false, b.delay ?? 0);
    }
  }

  onEvent(event: GameEvent, game?: Game): void {
    const g = this.calmRipples;
    // Every meaningful impact ripples the warp grid with semantic neon color, scaled by importance.
    if (event.type === 'fire') g.impulse(event.x, event.y, 35, 48, GRID_CYAN);
    else if (event.type === 'shield-hit') g.impulse(event.x, event.y, 85, 70, event.siphoned ? GRID_MAGENTA : GRID_RINGS[event.ring] ?? GRID_CYAN);
    else if (event.type === 'segment-break') g.impulse(event.x, event.y, 230, 150, GRID_RINGS[event.ring] ?? GRID_ORANGE);
    else if (event.type === 'core-hit') g.impulse(event.x, event.y, event.counter ? 480 : 270, event.counter ? 300 : 185, event.counter ? GRID_GOLD : GRID_RED);
    else if (event.type === 'spark-kill') g.impulse(event.x, event.y, 190, 120, GRID_GOLD);
    else if (event.type === 'spark-detach') g.impulse(event.x, event.y, 65, 75, GRID_ORANGE);
    else if (event.type === 'boost') g.impulse(event.x, event.y, 200, 130, GRID_CYAN);
    else if (event.type === 'phase-charge') g.impulse(CONFIG.castle.x, CONFIG.castle.y, -220, 240, GRID_MAGENTA);
    else if (event.type === 'phase-fire') g.impulse(event.x, event.y, 320, 210, GRID_MAGENTA);
    else if (event.type === 'blob-pierce') g.impulse(event.x, event.y, 260, 150, GRID_MAGENTA);
    else if (event.type === 'blob-hit') g.impulse(event.x, event.y, -170, 70, GRID_MAGENTA);
    else if (event.type === 'blob-kill') g.impulse(event.x, event.y, 400, 240, GRID_MAGENTA);
    else if (event.type === 'ricochet-hit') g.impulse(event.x, event.y, 75, 62, GRID_ORANGE);
    else if (event.type === 'cannon-fire') g.impulse(event.x, event.y, 300, 190, GRID_ORANGE);
    else if (event.type === 'death') g.impulse(event.x, event.y, 440, 210, GRID_RED);
    else if (event.type === 'zap' || event.type === 'discharge') g.impulse(event.x, event.y, 140, 105, GRID_ORANGE);
    // Screen-wide shove: every node in the arena is thrown outward from the core.
    else if (event.type === 'castle-kill') g.impulse(CONFIG.castle.x, CONFIG.castle.y, 440, 760, GRID_ORANGE);
    else if (event.type === 'phase') g.impulse(CONFIG.castle.x, CONFIG.castle.y, -280, 310, GRID_RED);

    if (event.type === 'reset') {
      this.debris.length = 0; this.pulses.length = 0; this.sparkCount = 0;
      this.fireballs.length = 0; this.waves.length = 0; this.glints.length = 0; this.beams.length = 0;
      this.emission = 0; this.shakes.length = 0;
      this.flash = 0; this.bloomExtra = 0;
      this.kickX = 0; this.kickY = 0; this.zoom = 0;
      this.muzzleAge = Infinity; this.climaxAge = -1; this.dentAge = -1; this.gameOverAge = 0;
    } else if (event.type === 'fire') {
      this.kickX -= Math.cos(event.angle) * 1.2; this.kickY -= Math.sin(event.angle) * 1.2;
      this.muzzleAge = 0; this.muzzleSeed++;
      const ship = game?.ship;
      // A few short side sparks at the nose (they die within ~15 px, clear of the bolt stream).
      for (const side of SIDES) this.burst(event.x, event.y, { count: 2, dir: event.angle + side * 0.95, spread: 0.6, speed: [120, 240], life: [0.05, 0.09], colors: [CYAN, CYAN, PLAYER], size: 0.8, drag: 8, offset: 2, vx: ship?.vx ?? 0, vy: ship?.vy ?? 0 });
    } else if (event.type === 'boost') {
      this.pulse(event.x, event.y, 0.28, 6, 42, PALETTE.playerAccent, false, 3);
      this.pulse(event.x, event.y, 0.22, 4, 26, PALETTE.warning, false, 2);
      this.burst(event.x, event.y, { count: 16, dir: event.angle + Math.PI, spread: 1.0, speed: [150, 420], life: [0.2, 0.34], colors: [CYAN, CYAN, WHITE, GOLD], size: 1.1, drag: 2.5 });
      this.burst(event.x, event.y, { count: 8, speed: [90, 240], life: [0.18, 0.28], colors: [CYAN, PLAYER], size: 0.9, drag: 3 });
    } else if (event.type === 'phase-charge') {
      this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.45, 76, CONFIG.castle.coreRadius, PALETTE.phase, true);
    } else if (event.type === 'phase-fire') {
      this.pulse(event.x, event.y, 0.42, 10, 56, PALETTE.phase, true);
      this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.36, CONFIG.castle.coreRadius, 92, PALETTE.hostile, true);
      this.shake(2.0, 0.18);
      this.screenFlash(PALETTE.phase, 0.08, 0.5);
      this.glint(event.x, event.y, 34, 0.16, PALETTE.phase, this.gMagenta, event.angle);
      this.burst(event.x, event.y, { count: 22, dir: event.angle, spread: 1.3, speed: [140, 520], life: [0.24, 0.42], colors: [MAGENTA, MAGENTA, PINK, GOLD, WHITE], size: 1.2, drag: 2.4 });
    } else if (event.type === 'phase-absorb') {
      g.impulse(event.x, event.y, 100, 85, GRID_MAGENTA);
      this.pulse(event.x, event.y, 0.16, 4, 16, PALETTE.phase);
      this.burst(event.x, event.y, { count: 8, speed: [80, 220], life: [0.14, 0.24], colors: [MAGENTA, PINK], size: 0.9, drag: 3 });
    } else if (event.type === 'blob-pierce') {
      // Warped ripple right on the shield barrier as the energy blob crosses it.
      const color = RING_COLORS[event.ring] ?? PALETTE.shieldOuter;
      this.pulse(event.x, event.y, 0.38, 8, 44, PALETTE.phase, true);
      this.pulse(event.x, event.y, 0.28, 6, 28, color);
      const tangent = Math.atan2(event.y - CONFIG.castle.y, event.x - CONFIG.castle.x) + Math.PI / 2;
      for (const side of SIDES) {
        this.burst(event.x, event.y, { count: 7, dir: tangent + (side < 0 ? Math.PI : 0), spread: 0.6, speed: [90, 260], life: [0.22, 0.34], colors: [MAGENTA, PINK, RING_SPARK[event.ring] ?? CYAN], size: 1.1, drag: 2 });
      }
    } else if (event.type === 'zap') {
      this.emission = 0;
      this.pulse(event.x, event.y, CONFIG.feedback.zapFlash, 8, 0, PALETTE.warning);
      this.glint(event.x, event.y, 20, 0.12, PALETTE.warning, this.gGold, Math.random() * TAU);
      this.burst(event.x, event.y, { count: 14, speed: [120, 420], life: [0.14, 0.3], colors: [GOLD, WHITE, CYAN], size: 1, drag: 3 });
    } else if (event.type === 'core-hit') {
      const out = Math.atan2(event.y - CONFIG.castle.y, event.x - CONFIG.castle.x);
      // Compact orange wound flash: a tight ring, an orange star and a short spray back out.
      this.pulse(event.x, event.y, 0.18, 4, event.counter ? 22 : 15, event.counter ? PALETTE.warning : PALETTE.hostile, false, 2, 0, { ease: true, over: true });
      this.glint(event.x, event.y, event.counter ? 22 : 15, event.counter ? 0.16 : 0.11, event.counter ? PALETTE.warning : PALETTE.hostile, event.counter ? this.gGold : this.gOrange, out + Math.PI / 4, 0, '#FFD08A');
      this.burst(event.x, event.y, { count: 14, dir: out, spread: 1.5, speed: [180, 520], life: [0.12, 0.26], colors: [ORANGE, ORANGE, ORANGE, RED, GOLD], size: 1.15, drag: 4.5, offset: 3, bias: 0.85 });
      this.burst(event.x, event.y, { count: 5, dir: out, spread: 1.4, speed: [50, 160], life: [0.35, 0.65], colors: [ORANGE, GOLD, RED], size: 1.3, drag: 2, ember: true });
      for (let i = 0; i < 2; i++) {
        const d = out + (Math.random() - 0.5) * 1.2; const v = 110 + Math.random() * 90;
        this.shard({ x: event.x, y: event.y, vx: Math.cos(d) * v, vy: Math.sin(d) * v, age: 0, lifetime: 0.32 + Math.random() * 0.12,
          color: PALETTE.hostile, core: '#FFD08A', size: 0.8, angle: d, spin: (Math.random() - 0.5) * 20, drag: 3, points: SPARK_SHARD });
      }
      this.screenFlash(PALETTE.hostile, 0.04, 0.3);
      if (event.counter) {
        // Counter x2: the whole reactor coughs a gold ring of fire.
        this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.42, CONFIG.castle.coreRadius, 82, PALETTE.warning, true, 3.0);
        this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.55, CONFIG.castle.coreRadius, 150, '#FFF4D6', false, 3.4, 0.03, { ease: true, band: true });
        this.burst(CONFIG.castle.x, CONFIG.castle.y, { count: 46, speed: [260, 1100], life: [0.32, 0.68], colors: [GOLD, GOLD, GOLD, HOT, HOT, WHITE, ORANGE], size: 1.7, drag: 2.2, offset: CONFIG.castle.coreRadius, bias: 0.8 });
        this.burst(CONFIG.castle.x, CONFIG.castle.y, { count: 16, speed: [50, 200], life: [0.5, 0.9], colors: [GOLD, AMBER, ORANGE], size: 1.6, drag: 1.4, ember: true, offset: 20 });
        this.fireball(CONFIG.castle.x, CONFIG.castle.y, 10, 54, 0.18, 0.42, 0.7);
        this.screenFlash(PALETTE.warning, 0.14, 0.8);
        this.shake(2.6, 0.2);
      }
    } else if (event.type === 'phase') {
      this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.6, CONFIG.castle.coreRadius, 175, PALETTE.hostile, true, 3.2);
      this.burst(CONFIG.castle.x, CONFIG.castle.y, { count: 36, speed: [160, 600], life: [0.3, 0.6], colors: [ORANGE, RED, GOLD, HOT], size: 1.3, drag: 2.2, offset: 24 });
      this.shake(2.5, 0.25);
    } else if (event.type === 'reverse') {
      this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.4, CONFIG.castle.ringRadii[2]!, CONFIG.castle.ringRadii[0]! + 20, PALETTE.hostile, true);
      this.shake(2, 0.2);
    } else if (event.type === 'segment-heal' && game) {
      const ring = game.rings[event.ring];
      if (ring) {
        const angle = ring.angle + (event.sector + 0.5) * SECTOR_ANGLE;
        const x = CONFIG.castle.x + Math.cos(angle) * ring.radius; const y = CONFIG.castle.y + Math.sin(angle) * ring.radius;
        this.pulse(x, y, 0.35, 14, 3, RING_COLORS[event.ring] ?? PALETTE.shieldOuter);
      }
    } else if (event.type === 'discharge') {
      this.pulse(event.x, event.y, 0.3, 8, 32, PALETTE.warning, false, 2.2, 0, { ease: true });
      this.pulse(event.x, event.y, 0.4, 6, 70, PALETTE.warning, true, 2.4, 0, { ease: true });
      this.burst(event.x, event.y, { count: 22, speed: [160, 520], life: [0.2, 0.4], colors: [GOLD, WHITE, CYAN, AMBER], size: 1.2, drag: 2.6 });
      this.shake(1.5, 0.12);
    } else if (event.type === 'blob-dissipate') {
      this.pulse(event.x, event.y, 0.28, CONFIG.phaseBlob.radius, CONFIG.phaseBlob.radius + 14, PALETTE.phase);
      this.burst(event.x, event.y, { count: 12, speed: [60, 200], life: [0.22, 0.36], colors: [MAGENTA, PINK], size: 1, drag: 2 });
    } else if (event.type === 'blob-hit') {
      this.blobHit(event, game);
    } else if (event.type === 'blob-kill') {
      this.pulse(event.x, event.y, 0.4, CONFIG.phaseBlob.radius * 0.7, CONFIG.phaseBlob.radius + 60, PALETTE.phase, true, 3.2);
      this.pulse(event.x, event.y, 0.5, 8, 110, '#FFE6FF', false, 3.4, 0.02, { ease: true, band: true });
      this.pulse(event.x, event.y, 0.24, 10, 36, PALETTE.warning, false, 2.2, 0, { ease: true });
      this.glint(event.x, event.y, 64, 0.24, PALETTE.phase, this.gMagenta, Math.random() * TAU);
      this.shake(2.2, 0.18);
      this.screenFlash(PALETTE.phase, 0.1, 0.65);
      this.burst(event.x, event.y, { count: 66, speed: [180, 1100], life: [0.32, 0.8], colors: [MAGENTA, MAGENTA, MAGENTA, MAGENTA, PINK, PINK, WHITE, HOT], size: 1.6, drag: 2.2, bias: 0.8 });
      this.burst(event.x, event.y, { count: 24, speed: [40, 220], life: [0.5, 1.0], colors: [MAGENTA, PINK, HOT], size: 1.5, drag: 1.6, ember: true, offset: 10 });
      this.gridWave(event.x, event.y, 10, 230, 0.45, 50, 56, GRID_MAGENTA);
    } else if (event.type === 'ricochet-hit') {
      // Compact and amber: the tumbling ricochet shard sitting on the hit point stays readable.
      this.pulse(event.x, event.y, 0.1, 2, 8, '#FFA62E', false, 1.3, 0, { ease: true, over: true });
      this.burst(event.x, event.y, { count: 4, speed: [120, 280], life: [0.07, 0.14], colors: [GOLD, AMBER, AMBER], size: 0.8, drag: 5, offset: 3 });
    } else if (event.type === 'cannon-lock' && game) {
      const a = game.threats.cannon.angle;
      const px = CONFIG.castle.x + Math.cos(a) * 26;
      const py = CONFIG.castle.y + Math.sin(a) * 26;
      this.pulse(px, py, 0.16, 4, 18, PALETTE.warning);
      for (const side of SIDES) {
        this.burst(px, py, { count: 2, dir: a + side * (Math.PI / 2), spread: 0.35, speed: [70, 130], life: [0.14, 0.18], colors: [HOT], size: 0.9 });
      }
    } else if (event.type === 'cannon-blocked') {
      this.pulse(event.x, event.y, CONFIG.feedback.cannonBlocked, 10, 0, PALETTE.hostile, false, 2.8);
    } else if (event.type === 'cannon-fire') {
      this.cannonRelease(event, game);
    } else if (event.type === 'orb-absorbed') {
      this.pulse(event.x, event.y, CONFIG.feedback.orbAbsorb, CONFIG.feedback.orbAbsorbRadius, 0, PALETTE.hostile);
    } else if (event.type === 'spark-kill') {
      this.pulse(event.x, event.y, 0.24, 8, 40, PALETTE.warning, false, 2.2, 0, { ease: true });
      this.pulse(event.x, event.y, 0.16, 6, 22, '#FF9A3C', false, 1.4, 0, { ease: true });
      this.glint(event.x, event.y, 30, 0.16, PALETTE.warning, this.gGold, Math.random() * TAU);
      this.burst(event.x, event.y, { count: 28, speed: [180, 660], life: [0.22, 0.46], colors: [GOLD, GOLD, GOLD, GOLD, HOT, AMBER, AMBER], size: 1.25, drag: 2.8, bias: 0.85 });
      this.burst(event.x, event.y, { count: 8, speed: [40, 160], life: [0.35, 0.65], colors: [GOLD, AMBER], size: 1.3, drag: 1.8, ember: true });
      for (let i = 0; i < 5; i++) {
        const dir = i * TAU / 5 + Math.random() * 0.8;
        const speed = 120 + Math.random() * 180;
        this.shard({ x: event.x, y: event.y, vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed, age: 0, lifetime: 0.4 + Math.random() * 0.2,
          color: PALETTE.warning, size: 1, angle: dir, spin: (Math.random() - 0.5) * 18, drag: 2.5, points: SPARK_SHARD });
      }
    } else if (event.type === 'shield-hit' || event.type === 'segment-break') {
      this.shieldImpact(event, game);
    } else if (event.type === 'death') {
      this.shipDeath(event);
    } else if (event.type === 'castle-kill') {
      this.castleKill(event.arcs);
    } else if (event.type === 'spawn') {
      this.emission = 0;
    }
  }

  /**
   * Compact, and drawn over the blob so its body stays readable: a thin
   * magenta ring at the impact, a few sharp sparks thrown back toward the
   * shooter and two short knock-back speed lines trailing the shoved blob.
   */
  private blobHit(event: Extract<GameEvent, { type: 'blob-hit' }>, game?: Game): void {
    const { x, y } = event;
    const r = CONFIG.phaseBlob.radius;
    // The struck blob: the ring and streaks ride on it, so they stay attached as it is shoved.
    let blob: Anchor | undefined; let best = r * 2.5;
    for (const candidate of game?.threats.blobs ?? []) {
      const d = Math.hypot(candidate.x - x, candidate.y - y);
      if (d < best) { best = d; blob = candidate; }
    }
    // Knock-back runs from the impact point through the blob's centre.
    const dir = blob && best > 0.5 ? Math.atan2(blob.y - y, blob.x - x) : game ? Math.atan2(y - game.ship.y, x - game.ship.x) : 0;
    const back = dir + Math.PI;
    const ox = blob ? x - blob.x : x; const oy = blob ? y - blob.y : y;
    // A crisp magenta impact ring on the blob's edge (about 18 px across), plus a small pink inner snap.
    this.pulse(ox, oy, 0.22, 4, 9.5, PALETTE.phase, false, 2.4, 0, { ease: true, over: true, solid: true, follow: blob });
    this.pulse(ox, oy, 0.12, 2, 5, '#FF9BEA', false, 1.6, 0, { ease: true, over: true, follow: blob });
    // Magenta and pink shards flung back toward the shooter, with a few sharp sparks.
    const shards = this.reduced ? 4 : 6;
    for (let i = 0; i < shards; i++) {
      const d = back + (i / (shards - 1) - 0.5) * 1.9 + (Math.random() - 0.5) * 0.3;
      const v = 300 + Math.random() * 260;
      this.shard({ x: x + Math.cos(d) * 5, y: y + Math.sin(d) * 5, vx: Math.cos(d) * v, vy: Math.sin(d) * v, age: 0, lifetime: 0.3 + Math.random() * 0.16,
        color: i % 3 === 1 ? '#FF6FD8' : '#C84BFF', core: '#FF9BEA', solid: true, size: 1.35 + Math.random() * 0.4, angle: d, spin: (Math.random() - 0.5) * 24, drag: 3.2, points: SPARK_SHARD });
    }
    this.burst(x, y, { count: 5, dir: back, spread: 1.6, speed: [260, 620], life: [0.1, 0.18], colors: [MAGENTA, MAGENTA, PINK], size: 0.9, drag: 4.5, offset: 2 });
    if (!blob) return;
    // Two short knock-back speed lines trailing the shove, on the struck side.
    const px = -Math.sin(dir) * r * 0.5; const py = Math.cos(dir) * r * 0.5;
    for (const side of SIDES) this.beam(px * side, py * side, back, r * 0.95, r + 26, 0.15, 1.6, 0, PALETTE.phase, '#FFC8F2', true, blob);
  }

  /**
   * The release has to hit harder than its telegraph: a big orange muzzle
   * burst on every barrel that fired, a beam flash down each lane, a grid
   * kick along the line of fire and a camera kick against it.
   */
  private cannonRelease(event: Extract<GameEvent, { type: 'cannon-fire' | 'cannon-blocked' }>, game?: Game): void {
    const spread = CONFIG.cannon.spreadAngle;
    const angles = game?.threats.cannon.pattern === 2 ? [event.angle, event.angle - spread, event.angle + spread] : [event.angle];
    let lanes = 0;
    for (const angle of angles) {
      const ray = cannonRay(angle);
      const main = angle === event.angle;
      // A spread barrel blocked by a ring launched nothing: no flash down its lane.
      if (!main && game && !clearCastleRay(game.rings, ray.from, ray.to, CONFIG.cannon.orbRadius)) continue;
      lanes++;
      const reach = Math.hypot(ray.to.x - ray.from.x, ray.to.y - ray.from.y);
      this.glint(ray.from.x, ray.from.y, main ? 1.5 : 1.05, 0.18, PALETTE.hostile, this.gOrange, angle, 1);
      this.beam(ray.from.x, ray.from.y, angle, 4, reach, main ? 0.2 : 0.16, main ? 6.5 : 4.6, 0.4, '#FF6A30', '#FFCB7A', false);
      this.burst(ray.from.x, ray.from.y, { count: main ? 22 : 10, dir: angle, spread: 0.55, speed: [320, 1050], life: [0.12, 0.28], colors: [HOT, GOLD, GOLD, ORANGE, ORANGE, ORANGE, RED], size: 1.35, drag: 3.4, bias: 0.75, offset: 8 });
      // Grid kick down the lane: the release shoves the mesh along its line of fire.
      for (let k = 1; k <= 3 && k * 85 < reach; k++) {
        this.calmRipples.impulse(ray.from.x + Math.cos(angle) * k * 85, ray.from.y + Math.sin(angle) * k * 85, 190 - k * 40, 66, GRID_ORANGE);
      }
    }
    for (const side of SIDES) {
      this.burst(event.x, event.y, { count: 4, dir: event.angle + side * 1.3, spread: 0.4, speed: [140, 340], life: [0.1, 0.18], colors: [GOLD, ORANGE], size: 1, drag: 4 });
    }
    this.pulse(event.x, event.y, 0.28, 8, 62, PALETTE.hostile, true, 3.0, 0, { ease: true });
    this.pulse(event.x, event.y, 0.16, 6, 30, PALETTE.warning, false, 2.0, 0, { ease: true });
    const heavy = lanes > 1 ? 1.3 : 1;
    this.shake(2.6 * heavy, 0.18);
    this.screenFlash(PALETTE.hostile, 0.07 * heavy, 0.55);
    this.kickX -= Math.cos(event.angle) * 5 * heavy; this.kickY -= Math.sin(event.angle) * 5 * heavy;
  }

  /**
   * Shield impacts stay compact and in the ring's own saturated hue so they
   * never hide the bolts or the cannon lane: a small crisp flash, a few short
   * sparks along the reflection and a chip. A break also shatters the
   * segment into 3-4 tumbling curved chunks of ring flung along the normal.
   */
  private shieldImpact(event: Extract<GameEvent, { type: 'shield-hit' | 'segment-break' }>, game?: Game): void {
    const broken = event.type === 'segment-break';
    const ringIndex = event.ring;
    const hot = event.siphoned ? PALETTE.phase : RING_HOT[ringIndex] ?? RING_HOT[0];
    const bright = RING_BRIGHT[ringIndex] ?? RING_BRIGHT[0];
    const sparkColor = RING_SPARK[ringIndex] ?? CYAN;
    const halo = this.gRing[ringIndex] ?? this.gCyan;
    // Reflection of the incoming shot about the surface normal, leaned toward the normal.
    const incoming = Math.hypot(event.vx, event.vy) || 1;
    const ux = event.vx / incoming; const uy = event.vy / incoming;
    const dot = ux * event.nx + uy * event.ny;
    const rx = ux - 2 * dot * event.nx; const ry = uy - 2 * dot * event.ny;
    const dir = Math.atan2(event.ny + rx * 0.6, event.nx + ry * 0.6);
    const normal = Math.atan2(event.ny, event.nx);
    // Crisp flash: a tight ring and a small hue-tinted star (no white halo).
    this.pulse(event.x, event.y, broken ? 0.16 : 0.12, 3, broken ? 12 : 9, hot, false, broken ? 2 : 1.6, 0, { ease: true, over: true });
    this.glint(event.x, event.y, broken ? 13 : 9, broken ? 0.12 : 0.08, hot, halo, normal + Math.PI / 4, 0, bright);
    this.burst(event.x, event.y, { count: broken ? 8 : 5, dir, spread: 0.9, speed: [140, 320], life: [0.08, 0.16], colors: [sparkColor, sparkColor, sparkColor, sparkColor, AMBER], size: 0.85, drag: 5, offset: 2 });
    // The chip knocked off the surface.
    const chipDir = dir + (Math.random() - 0.5) * 0.7; const chipSpeed = 90 + Math.random() * 90;
    this.shard({ x: event.x, y: event.y, vx: Math.cos(chipDir) * chipSpeed + event.tangentialX, vy: Math.sin(chipDir) * chipSpeed + event.tangentialY, age: 0,
      lifetime: 0.3 + Math.random() * 0.12, color: bright, core: hot, size: 0.75, angle: chipDir, spin: (Math.random() - 0.5) * 22, drag: 3, points: SPARK_SHARD });
    if (broken) {
      this.shake(CONFIG.feedback.breakShake * 1.6, CONFIG.feedback.breakShakeTime * 1.3);
      // One ring-hued shock, under the entities so it never veils the shots.
      this.pulse(event.x, event.y, 0.22, 6, 22, hot, false, 1.5, 0.02, { ease: true });
      this.burst(event.x, event.y, { count: 12, dir: normal, spread: 1.8, speed: [160, 460], life: [0.18, 0.36], colors: [sparkColor, sparkColor, sparkColor, GOLD], size: 1.05, drag: 3.4, offset: 6, vx: event.tangentialX, vy: event.tangentialY });
      this.burst(event.x, event.y, { count: 6, dir: normal, spread: 2.0, speed: [50, 160], life: [0.45, 0.8], colors: [sparkColor, GOLD, AMBER], size: 1.25, drag: 1.8, ember: true, delay: 0.04, offset: 10 });
      // The segment itself shatters into 3-4 curved slabs of ring, flung out along the normal.
      const ring = game?.rings[ringIndex];
      const radius = ring?.radius ?? CONFIG.castle.ringRadii[ringIndex] ?? 120;
      const centre = ring ? ring.angle + (event.sector + 0.5) * SECTOR_ANGLE : Math.atan2(event.y - CONFIG.castle.y, event.x - CONFIG.castle.x);
      const hitAt = Math.atan2(event.y - CONFIG.castle.y, event.x - CONFIG.castle.x);
      const pieces = Math.random() < 0.5 ? 3 : 4;
      const piece = SECTOR_ANGLE / pieces;
      for (let i = 0; i < pieces; i++) {
        const angle = centre + (i - (pieces - 1) / 2) * piece + (Math.random() - 0.5) * piece * 0.15;
        const x = CONFIG.castle.x + Math.cos(angle) * radius; const y = CONFIG.castle.y + Math.sin(angle) * radius;
        // Chunks nearest the impact take the hardest kick.
        const near = Math.max(0, 1 - Math.abs(wrappedDelta(hitAt, angle, TAU)) / SECTOR_ANGLE);
        const kick = 90 + 150 * near + Math.random() * 90;
        const scatter = (Math.random() - 0.5) * 110;
        const ox = Math.cos(angle); const oy = Math.sin(angle);
        this.shard({ x, y,
          vx: event.nx * kick + ox * 45 - event.ny * scatter + event.tangentialX, vy: event.ny * kick + oy * 45 + event.nx * scatter + event.tangentialY,
          age: 0, lifetime: 0.85 + Math.random() * 0.35, color: RING_CHUNK[ringIndex] ?? RING_CHUNK[0], rim: RING_HOT[ringIndex] ?? RING_HOT[0], edge: bright, heat: 0.25,
          size: radius * piece * (0.4 + Math.random() * 0.06), thick: CONFIG.castle.thickness, arcRadius: radius,
          angle: angle + Math.PI / 2, spin: (Math.random() < 0.5 ? -1 : 1) * (2.5 + Math.random() * 5), drag: 1.7,
          embers: i % 2 === 0, emberColor: Math.random() < 0.5 ? sparkColor : GOLD });
      }
    }
    // Stationary shield spam visibly siphons phase energy inward to the core.
    if (event.siphoned) {
      const toCore = Math.atan2(CONFIG.castle.y - event.y, CONFIG.castle.x - event.x);
      const dist = Math.hypot(CONFIG.castle.x - event.x, CONFIG.castle.y - event.y);
      const speed = Math.max(180, dist * 3.2);
      this.burst(event.x, event.y, { count: 5, dir: toCore, spread: 0.25, speed: [speed, speed], life: [Math.min(0.32, dist / speed), Math.min(0.32, dist / speed)], colors: [MAGENTA, PINK], size: 1.2 });
    }
  }

  /**
   * The ship's own signature, kept compact (nothing travels past ~190 px, so
   * the GAME OVER banner stays clean): the hull's cyan light collapses onto
   * the wreck, then the hull breaks into tumbling white and cyan shards inside
   * a red-orange burst. Drag caps every travel distance at speed / drag.
   */
  private shipDeath(event: Extract<GameEvent, { type: 'death' }>): void {
    const { x, y, angle } = event;
    this.wreckX = x; this.wreckY = y; this.dentAge = 0;
    this.overlayGrade = undefined;
    this.debris.splice(0, Math.max(0, this.debris.length + 24 - CONFIG.limits.particles));
    this.shake(CONFIG.feedback.deathShake * 1.4, CONFIG.feedback.deathShakeTime * 1.3);
    this.screenFlash('#FF8A6A', 0.16, 0.9);
    // The hull's light implodes, then a white snap and a compact red-orange shock.
    this.pulse(x, y, 0.14, 44, 6, PALETTE.playerAccent, false, 2.4, 0, { ease: true });
    this.pulse(x, y, 0.26, 6, 72, '#FFF4E8', false, 3.2, 0.03, { ease: true });
    this.pulse(x, y, 0.62, 10, 176, PALETTE.hostile, false, 3.0, 0.04, { ease: true, band: true });
    this.pulse(x, y, 0.8, 8, 128, '#FF3D2E', true, 2.4, 0.09, { ease: true });
    this.gridWave(x, y, 12, 180, 0.6, 46, 56, GRID_RED);
    this.fireball(x, y, 8, 50, 0.2, 0.8, 0.45, 0.02);
    // The pilot's last light: a white-cyan star over the wreck.
    this.glint(x, y, 54, 0.3, '#CFF8FF', this.gCyan, angle + Math.PI / 2);
    this.burst(x, y, { count: 64, speed: [220, 860], life: [0.45, 0.95], colors: [ORANGE, ORANGE, ORANGE, RED, RED, GOLD, HOT], size: 1.45, drag: 4.6, offset: 8, bias: 0.8 });
    this.burst(x, y, { count: 14, speed: [180, 640], life: [0.3, 0.6], colors: [CYAN, CYAN, PLAYER, WHITE], size: 1.1, drag: 4.2, offset: 6 });
    this.burst(x, y, { count: 24, speed: [30, 160], life: [0.8, 1.6], colors: [ORANGE, RED, AMBER], size: 1.5, drag: 2.2, ember: true, offset: 12 });
    // Hull plates: white and cyan polygons tumbling out, some still burning.
    HULL_SHARDS.forEach((points, idx) => {
      const dir = angle + (idx / HULL_SHARDS.length) * TAU + (Math.random() - 0.5) * 0.45;
      const speed = 480 + Math.random() * 330;
      this.shard({ x: x + Math.cos(dir) * 6, y: y + Math.sin(dir) * 6, vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed,
        age: 0, lifetime: 1.5 + Math.random() * 0.5, color: idx % 3 === 0 ? '#FFFFFF' : MUZZLE_RAY, size: 1.7,
        angle: angle + idx * 0.5, spin: (idx % 2 === 0 ? 1 : -1) * (5 + Math.random() * 6), drag: 4.3, points, embers: idx % 3 === 0 });
    });
    // The hull outline snaps into cyan and white edge strips.
    const hull = [[24, 0], [-12, -12], [-12, 12], [24, 0]] as const;
    for (let edge = 0; edge < 3; edge++) {
      const a = hull[edge]!; const b = hull[edge + 1]!;
      const count = edge === 1 ? 2 : 3;
      for (let part = 0; part < count; part++) {
        const x1 = a[0] + (b[0] - a[0]) * part / count; const y1 = a[1] + (b[1] - a[1]) * part / count;
        const x2 = a[0] + (b[0] - a[0]) * (part + 1) / count; const y2 = a[1] + (b[1] - a[1]) * (part + 1) / count;
        const mx = (x1 + x2) / 2; const my = (y1 + y2) / 2;
        const direction = angle + Math.atan2(my, mx) + (Math.random() - 0.5) * 0.5;
        const speed = 380 + Math.random() * 380;
        this.shard({
          x: x + Math.cos(angle) * mx - Math.sin(angle) * my, y: y + Math.sin(angle) * mx + Math.cos(angle) * my,
          vx: Math.cos(direction) * speed, vy: Math.sin(direction) * speed,
          age: 0, lifetime: 1.2 + Math.random() * 0.4, color: part % 2 === 0 ? MUZZLE_RAY : '#FFFFFF', size: 1.3,
          angle, spin: (Math.random() - 0.5) * 12, drag: 4.0, points: [[x1 - mx, y1 - my], [x2 - mx, y2 - my]],
        });
      }
    }
  }

  private castleKill(arcs: Extract<GameEvent, { type: 'castle-kill' }>['arcs']): void {
    const cx = CONFIG.castle.x; const cy = CONFIG.castle.y;
    this.debris.splice(0, Math.max(0, this.debris.length + arcs.length * 2 + 24 - CONFIG.limits.particles));
    this.climaxAge = 0; this.climaxStage = 1;
    this.shake(CONFIG.feedback.castleShake * 1.5, CONFIG.feedback.castleShakeTime * 1.6);
    // The white-hot frame in drawFlash is the climax's single full-arena flash.
    this.bloomExtra = Math.max(this.bloomExtra, 0.75);
    this.zoom = 1;
    // Core fireball: white-hot -> gold -> orange -> red, billowing out over ~1.6 s.
    this.fireball(cx, cy, 30, 210, 0.6, 1.75, 1);
    // Screen-wide shock rings, eased so they race to the arena edges and then hang.
    this.pulse(cx, cy, 0.85, 28, 780, '#FFE6A8', false, 5.2, 0, { ease: true, band: true });
    this.pulse(cx, cy, 1.0, 22, 600, PALETTE.hostile, true, 4.4, 0.05, { ease: true });
    this.pulse(cx, cy, 1.1, 36, 430, '#FF9A3C', false, 3.0, 0.1, { ease: true });
    this.pulse(cx, cy, 1.0, 12, 300, '#FF3D2E', true, 2.6, 0.16, { ease: true });
    this.gridWave(cx, cy, 28, 780, 0.85, 22, 60, GRID_GOLD);
    this.gridWave(cx, cy, 22, 600, 1.05, 14, 50, GRID_RED);
    this.glint(cx, cy, 170, 0.34, '#FFE6A8', this.gGold, 0);
    this.glint(cx, cy, 90, 0.28, '#FFFFFF', this.gWhite, Math.PI / 4);
    // Primary starburst, strictly in fire colours.
    this.burst(cx, cy, { count: 84, speed: [220, 2200], life: [0.55, 1.4], colors: [WHITE, HOT, GOLD, GOLD, GOLD, ORANGE, ORANGE, ORANGE, RED, RED], size: 1.85, drag: 1.6, offset: 30, bias: 0.8 });
    this.burst(cx, cy, { count: 40, speed: [40, 330], life: [0.9, 2.0], colors: [GOLD, ORANGE, ORANGE, RED, AMBER, HOT], size: 1.7, drag: 1.2, ember: true, offset: 60 });
    // Every surviving segment blows apart into 1-2 curved chunks of ring: dark ash bodies,
    // desaturated ring-hue rims and a white-hot outer face, flung out at varied speeds
    // and swept along by the ring's spin. Every third chunk sheds embers.
    let chunk = 0;
    arcs.forEach((arc, index) => {
      const delay = arcs.length > 0 ? index / arcs.length * 0.04 : 0;
      const pieces = Math.random() < 0.55 ? 2 : 1;
      const piece = SECTOR_ANGLE / pieces;
      for (let i = 0; i < pieces; i++) {
        const angle = arc.angle + (i - (pieces - 1) / 2) * piece + (Math.random() - 0.5) * piece * 0.2;
        const outward = 170 + Math.pow(Math.random(), 0.8) * 620;
        const swirl = arc.speed * arc.radius * 1.3 + (Math.random() - 0.5) * 180;
        const ca = Math.cos(angle); const sa = Math.sin(angle);
        this.shard({ x: cx + ca * arc.radius, y: cy + sa * arc.radius,
          vx: ca * outward - sa * swirl, vy: sa * outward + ca * swirl,
          age: -delay, lifetime: 1.9 + Math.random() * 0.5, color: RING_ASH_BODY[arc.ring] ?? RING_ASH_BODY[0], rim: RING_ASH[arc.ring] ?? RING_ASH[0],
          edge: SHARD_EDGE, heat: 1.1, size: arc.radius * piece * (0.3 + Math.random() * 0.16), thick: CONFIG.castle.thickness, arcRadius: arc.radius,
          angle: angle + Math.PI / 2 + (Math.random() - 0.5) * 0.5, spin: arc.speed * 3 + (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random() * 4.5),
          drag: 0.9, embers: chunk++ % 3 === 0, emberColor: Math.random() < 0.6 ? ORANGE : GOLD });
      }
    });
    // Core armour plates spraying outward.
    for (let i = 0; i < 14; i++) {
      const angle = i * TAU / 14 + (Math.random() - 0.5) * 0.25;
      const spawnR = 14 + Math.random() * 18;
      const speed = 300 + Math.random() * 420;
      this.shard({
        x: cx + Math.cos(angle) * spawnR, y: cy + Math.sin(angle) * spawnR,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        age: 0, lifetime: 1.0 + Math.random() * 0.4, color: i % 2 === 0 ? PALETTE.warning : PALETTE.hostile, size: 1.15, angle,
        spin: (i % 2 === 0 ? 1 : -1) * (5 + Math.random() * 5), drag: 1.5, points: ARMOR_SHARD, embers: i % 3 === 0,
      });
    }
  }

  /** Staggered secondary detonations of the castle kill, all in fire colours. */
  private climaxBurst(stage: number): void {
    const cx = CONFIG.castle.x; const cy = CONFIG.castle.y;
    const a = Math.random() * TAU; const d = 18 + Math.random() * 46;
    const x = cx + Math.cos(a) * d; const y = cy + Math.sin(a) * d;
    if (stage === 1) {
      this.burst(x, y, { count: 36, speed: [160, 1200], life: [0.4, 0.95], colors: [GOLD, GOLD, GOLD, HOT, ORANGE, ORANGE], size: 1.65, drag: 2, bias: 0.85 });
      this.pulse(x, y, 0.4, 8, 130, '#FFF4D6', false, 3.2, 0, { ease: true });
      this.glint(x, y, 90, 0.2, PALETTE.warning, this.gGold, a);
      this.calmRipples.impulse(x, y, 200, 220, GRID_GOLD);
    } else if (stage === 2) {
      this.burst(x, y, { count: 32, speed: [160, 1100], life: [0.4, 0.95], colors: [WHITE, HOT, HOT, GOLD, GOLD, ORANGE], size: 1.65, drag: 2, bias: 0.85 });
      this.pulse(x, y, 0.45, 10, 160, '#FFD27A', false, 3, 0, { ease: true });
      this.glint(x, y, 72, 0.2, '#FFF4D6', this.gWhite, a + 0.6);
      this.calmRipples.impulse(x, y, 180, 220, GRID_GOLD);
    } else if (stage === 3) {
      this.burst(x, y, { count: 40, speed: [180, 1300], life: [0.45, 1.05], colors: [ORANGE, ORANGE, RED, RED, GOLD, HOT], size: 1.75, drag: 2, bias: 0.85 });
      this.burst(x, y, { count: 18, speed: [40, 260], life: [0.8, 1.6], colors: [ORANGE, RED, AMBER], size: 1.6, drag: 1.3, ember: true });
      this.pulse(x, y, 0.5, 10, 190, PALETTE.hostile, false, 3.4, 0, { ease: true, band: true });
      this.fireball(x, y, 10, 80, 0.35, 0.9, 0.6);
      this.glint(x, y, 76, 0.22, PALETTE.warning, this.gGold, a + 1.2);
      this.calmRipples.impulse(x, y, 220, 240, GRID_ORANGE);
    } else if (stage === 4) {
      this.burst(x, y, { count: 34, speed: [120, 800], life: [0.4, 0.9], colors: [GOLD, ORANGE, ORANGE, HOT, RED], size: 1.55, drag: 2 });
      this.burst(x, y, { count: 18, speed: [30, 200], life: [0.9, 1.8], colors: [ORANGE, RED, AMBER, GOLD], size: 1.5, drag: 1.2, ember: true, offset: 40 });
      this.pulse(x, y, 0.5, 8, 150, PALETTE.warning, false, 2.6, 0, { ease: true });
    } else if (stage === 5) {
      this.burst(cx, cy, { count: 30, speed: [20, 160], life: [1.0, 1.8], colors: [ORANGE, RED, AMBER, GOLD], size: 1.5, drag: 1, ember: true, offset: 120 });
      this.pulse(cx, cy, 0.7, 30, 260, PALETTE.hostile, true, 2.4, 0, { ease: true });
    } else if (stage === 6) {
      this.burst(cx, cy, { count: 24, speed: [20, 120], life: [0.9, 1.6], colors: [ORANGE, RED, AMBER], size: 1.4, drag: 1, ember: true, offset: 160 });
    }
  }

  update(dt: number, game: Game, reducedMotion: boolean): void {
    this.reduced = reducedMotion;
    if (reducedMotion) this.shakes.length = 0;
    else for (let i = this.shakes.length - 1; i >= 0; i--) {
      const shake = this.shakes[i];
      if (!shake) continue;
      shake.age += dt;
      if (shake.age >= shake.duration) { this.shakes[i] = this.shakes[this.shakes.length - 1]!; this.shakes.pop(); }
    }
    this.flash = Math.max(0, this.flash - dt);
    const kickDecay = Math.exp(-dt * 18); this.kickX *= kickDecay; this.kickY *= kickDecay;
    this.zoom = Math.max(0, this.zoom - dt / 0.6);
    this.bloomExtra = Math.max(0, this.bloomExtra - dt * 2.5);
    this.muzzleAge += dt;
    if (this.climaxAge >= 0) {
      this.climaxAge += dt;
      while (this.climaxStage < CLIMAX_STAGES.length && this.climaxAge >= CLIMAX_STAGES[this.climaxStage]!) this.climaxBurst(this.climaxStage++);
      if (this.climaxAge > CLIMAX_END) this.climaxAge = -1;
    }
    this.gameOverAge = game.lives === 0 && !game.playable ? this.gameOverAge + dt : 0;
    // The wreck dents space: a fading inward pull on the grid where the ship died.
    if (this.dentAge >= 0) {
      this.dentAge += dt;
      if (this.dentAge > DENT_LIFE) this.dentAge = -1;
      else if (!reducedMotion && this.dentAge > 0.12) this.ripples.impulse(this.wreckX, this.wreckY, -90 * (1 - this.dentAge / DENT_LIFE), 120, GRID_RED);
    }
    // Travelling grid shock fronts: a ring of small impulses riding the shock ring's radius.
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wave = this.waves[i]!;
      wave.age += dt;
      const t = wave.age / wave.life;
      if (t >= 1) { this.waves.splice(i, 1); continue; }
      const r = wave.r0 + (wave.r1 - wave.r0) * easeOut(t);
      const strength = wave.strength * (1 - t);
      const n = Math.max(8, Math.ceil(TAU * r / 70));
      const spin = wave.age * 3;
      for (let k = 0; k < n; k++) {
        const angle = spin + k * TAU / n;
        const px = wave.x + Math.cos(angle) * r; const py = wave.y + Math.sin(angle) * r;
        if (px < -wave.radius || py < -wave.radius || px > CONFIG.arena.width + wave.radius || py > CONFIG.arena.height + wave.radius) continue;
        this.ripples.impulse(px, py, strength, wave.radius, wave.color);
      }
    }
    if (game.playable && game.ship.thrusting) {
      this.emission += dt * CONFIG.feedback.particleRate * (reducedMotion ? 0.3 : 1);
      const ship = game.ship;
      while (this.emission >= 1) {
        this.emission--;
        if (ship.stun > 0 && Math.random() < 0.5) continue;
        const direction = ship.angle + Math.PI + (Math.random() - 0.5) * 0.5;
        this.spark(ship.x - Math.cos(ship.angle) * 9, ship.y - Math.sin(ship.angle) * 9,
          ship.vx + Math.cos(direction) * 75, ship.vy + Math.sin(direction) * 75, CONFIG.feedback.particleLifetime, CYAN, 0.8, 0, false, 0);
      }
    } else {
      this.emission = 0;
    }
    if (game.playable && game.ship.braking && !reducedMotion && Math.random() < dt * 30) {
      const ship = game.ship; const side = Math.random() < 0.5 ? -1 : 1;
      const c = Math.cos(ship.angle); const sn = Math.sin(ship.angle);
      const direction = ship.angle + side * 0.5 + (Math.random() - 0.5) * 0.3;
      this.spark(ship.x + c * 2 - sn * side * 7, ship.y + sn * 2 + c * side * 7,
        ship.vx + Math.cos(direction) * 90, ship.vy + Math.sin(direction) * 90, 0.14, DUST, 0.7, 0, false, 0);
    }
    const travelScale = reducedMotion ? CONFIG.feedback.reducedParticleTravel : 1;
    for (let i = this.sparkCount - 1; i >= 0; i--) {
      const s = this.sparks[i]!;
      const travel = Math.max(0, dt + Math.min(0, s.age)); s.age += dt;
      if (s.age >= s.life) {
        // Swap the dead spark with the last live one (objects are recycled, never freed).
        const last = this.sparks[this.sparkCount - 1]!;
        this.sparks[i] = last; this.sparks[this.sparkCount - 1] = s; this.sparkCount--;
        continue;
      }
      if (s.age < 0 || travel <= 0) continue;
      s.x += s.vx * travel * travelScale; s.y += s.vy * travel * travelScale;
      if (s.drag > 0) { const f = Math.exp(-s.drag * travel); s.vx *= f; s.vy *= f; }
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const p = this.debris[i];
      if (!p) continue;
      const travel = Math.max(0, dt + Math.min(0, p.age)); p.age += dt;
      if (p.age >= 0) {
        p.x += p.vx * travel * travelScale; p.y += p.vy * travel * travelScale;
        if (p.drag > 0) { const f = Math.exp(-p.drag * travel); p.vx *= f; p.vy *= f; }
        p.angle += reducedMotion ? 0 : p.spin * travel;
        // Flying shards shed trailing fiery embers.
        if (p.embers && !reducedMotion && Math.random() < dt * 7) {
          const jitter = Math.random() * TAU;
          this.spark(p.x, p.y, p.vx * 0.15 + Math.cos(jitter) * 35, p.vy * 0.15 + Math.sin(jitter) * 35,
            0.25 + Math.random() * 0.25, p.emberColor ?? (Math.random() < 0.5 ? GOLD : ORANGE), 1.1, 1.5, true, 0);
        }
      }
      if (p.age >= p.lifetime) { this.debris[i] = this.debris[this.debris.length - 1]!; this.debris.pop(); }
    }
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const pulse = this.pulses[i];
      if (!pulse) continue;
      pulse.age += dt;
      if (pulse.age >= pulse.lifetime) { this.pulses[i] = this.pulses[this.pulses.length - 1]!; this.pulses.pop(); }
    }
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const f = this.fireballs[i]!; f.age += dt;
      if (f.age >= f.life) this.fireballs.splice(i, 1);
    }
    for (let i = this.glints.length - 1; i >= 0; i--) {
      const glint = this.glints[i]!; glint.age += dt;
      if (glint.age >= glint.life) this.glints.splice(i, 1);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const beam = this.beams[i]!; beam.age += dt;
      if (beam.age >= beam.life) this.beams.splice(i, 1);
    }
  }

  /**
   * Applies shake, recoil kick and the castle-kill zoom punch to the current
   * transform (arena space). Returns the zoom scale applied (1 when none), so
   * the caller can keep device-pixel-sensitive draws exact.
   */
  applyCamera(reducedMotion: boolean): number {
    if (reducedMotion) return 1;
    const c = this.ctx;
    let sx = 0; let sy = 0;
    for (const shake of this.shakes) {
      const strength = shake.strength * Math.pow(1 - shake.age / shake.duration, 3);
      sx += Math.cos(shake.phase + shake.age * 85) * strength;
      sy += Math.sin(shake.phase + shake.age * 97) * strength;
    }
    const scale = Math.min(1, CONFIG.feedback.shakeCap / (Math.hypot(sx, sy) || 1));
    c.translate(sx * scale + this.kickX, sy * scale + this.kickY);
    if (this.zoom > 0) {
      const z = 1 + 0.045 * Math.sin(Math.PI * (1 - this.zoom)) * this.zoom;
      c.translate(CONFIG.castle.x, CONFIG.castle.y); c.scale(z, z); c.translate(-CONFIG.castle.x, -CONFIG.castle.y);
      return z;
    }
    return 1;
  }

  /** Fireballs, sparks, debris then pulses, additive, in camera space between the castle and the threats. */
  drawEffects(reducedMotion: boolean): void {
    const c = this.ctx;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round'; c.lineJoin = 'round';
    this.drawFireballs(c, reducedMotion);
    for (const beam of this.beams) if (!beam.over) this.drawBeam(c, beam, reducedMotion);
    this.drawSparks(c, reducedMotion);
    this.drawCannonFlares(c, reducedMotion);
    const baseOpacity = reducedMotion ? CONFIG.feedback.reducedParticleOpacity * 1.6 : 0.95;
    for (const p of this.debris) {
      if (p.age < 0) continue;
      const fade = Math.max(0, 1 - p.age / p.lifetime);
      const alpha = baseOpacity * Math.pow(fade, 1.4);
      if (p.arcRadius) { this.drawChunk(c, p, fade, reducedMotion); continue; }
      if (p.points) {
        const k = p.size * (0.55 + 0.45 * fade);
        c.save(); c.translate(p.x, p.y); c.rotate(p.angle); c.scale(k, k);
        c.beginPath();
        for (let index = 0; index < p.points.length; index++) {
          const point = p.points[index]!;
          if (index === 0) c.moveTo(point[0], point[1]); else c.lineTo(point[0], point[1]);
        }
        if (p.solid) {
          // Solid shard: dark sleeve and an opaque body, so it reads over a bright lane.
          c.globalCompositeOperation = 'source-over';
          c.strokeStyle = PALETTE.background; c.globalAlpha = alpha * 0.75; c.lineWidth = 3.2 / k; c.stroke();
          c.fillStyle = p.color; c.globalAlpha = alpha; c.fill();
          c.globalCompositeOperation = 'lighter';
          c.strokeStyle = p.core ?? '#FFFFFF'; c.globalAlpha = alpha * 0.5; c.lineWidth = 0.8 / k; c.stroke();
          c.restore(); continue;
        }
        if (p.points.length >= 3) {
          c.fillStyle = p.color; c.globalAlpha = alpha * 0.3; c.fill();
        }
        c.strokeStyle = p.color; c.globalAlpha = alpha * 0.35; c.lineWidth = 5; c.stroke();
        c.globalAlpha = alpha; c.lineWidth = 2.0; c.stroke();
        c.strokeStyle = p.core ?? '#FFFFFF'; c.globalAlpha = alpha * 0.6; c.lineWidth = 0.9; c.stroke();
        c.restore(); continue;
      }
    }
    for (const pulse of this.pulses) if (!pulse.over) this.drawPulse(c, pulse, reducedMotion);
    c.restore();
    c.globalAlpha = 1;
  }

  /**
   * A tumbling chunk of shield ring: a curved slab in the ring's own geometry
   * (centred on its arc, local -y pointing outward). The body is painted
   * source-over so it reads as solid matter even over a fireball; the rim and
   * the cooling hot outer face are additive.
   */
  private drawChunk(c: CanvasRenderingContext2D, p: Debris, fade: number, reducedMotion: boolean): void {
    const r = p.arcRadius ?? 100; const half = (p.thick ?? 10) / 2;
    const span = p.size / r;
    const alpha = Math.min(1, 1.6 * Math.pow(fade, 0.7)) * (reducedMotion ? 0.75 : 1);
    const k = 0.82 + 0.18 * fade;
    c.save(); c.translate(p.x, p.y); c.rotate(p.angle); c.scale(k, k);
    c.beginPath();
    c.arc(0, r, r + half, -Math.PI / 2 - span, -Math.PI / 2 + span);
    c.arc(0, r, r - half, -Math.PI / 2 + span * 0.94, -Math.PI / 2 - span * 1.04, true);
    c.closePath();
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = p.color; c.globalAlpha = alpha * 0.92; c.fill();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = p.rim ?? p.color; c.globalAlpha = alpha * 0.7; c.lineWidth = 1.3; c.stroke();
    const heat = p.edge ? Math.exp(-p.age / (p.heat ?? 0.5)) : 0;
    if (heat > 0.03) {
      c.beginPath(); c.arc(0, r, r + half, -Math.PI / 2 - span * 0.9, -Math.PI / 2 + span * 0.9);
      c.strokeStyle = p.edge ?? SHARD_EDGE; c.globalAlpha = Math.min(1, alpha * heat * 1.2); c.lineWidth = 2.4; c.stroke();
    }
    c.restore();
  }

  /** Additive shock ring: optional pressure band, a soft halo stroke and a crisp inner ring. */
  private drawPulse(c: CanvasRenderingContext2D, pulse: Pulse, reducedMotion: boolean, alpha = 1): void {
    if (pulse.age < 0) return;
    if (pulse.wave && reducedMotion) return;
    const x = pulse.follow ? pulse.x + FxView.at(pulse.follow.previous.x, pulse.follow.x, alpha) : pulse.x;
    const y = pulse.follow ? pulse.y + FxView.at(pulse.follow.previous.y, pulse.follow.y, alpha) : pulse.y;
    const t = pulse.age / pulse.lifetime;
    const r = Math.max(0, pulse.start + (pulse.ease ? easeOut(t) : t) * (pulse.end - pulse.start));
    const fade = Math.pow(1 - t, pulse.ease ? 1.5 : 2.2);
    if (r < 3) return;
    const w = (pulse.width ?? 2.0) * (0.55 + 0.45 * (1 - t));
    if (pulse.band && r > 12) {
      // Pressure band: a broad faint wash trailing just inside the shock front.
      const band = 12 + r * 0.045;
      c.beginPath(); c.arc(x, y, Math.max(1, r - band * 0.55), 0, TAU);
      c.strokeStyle = pulse.color; c.globalAlpha = fade * 0.13; c.lineWidth = band; c.stroke();
    }
    c.beginPath(); c.arc(x, y, r, 0, TAU);
    if (pulse.solid) {
      c.save(); c.globalCompositeOperation = 'source-over';
      c.strokeStyle = PALETTE.background; c.globalAlpha = fade * 0.7; c.lineWidth = w + 2.2; c.stroke();
      c.strokeStyle = pulse.color; c.globalAlpha = fade; c.lineWidth = w; c.stroke();
      c.restore(); return;
    }
    // Tight crisp outer additive shockwave halo (none on compact over-entity rings: no glare).
    if (!pulse.over) {
      c.strokeStyle = pulse.color; c.globalAlpha = fade * (pulse.wave ? 0.28 : 0.35); c.lineWidth = Math.min(w * 2.1, r * 0.4 + 1); c.stroke();
    }
    // Crisp luminous inner shockwave ring.
    c.strokeStyle = (pulse.width ?? 0) >= 3.2 ? '#FFF9EA' : pulse.color;
    c.globalAlpha = fade * (pulse.wave ? 0.9 : 0.95); c.lineWidth = w; c.stroke();
  }

  /**
   * Tapered additive light streak: a faint wide sheath, the coloured body and
   * a hot core, all narrowing to a point at the far end. It shoots out over
   * BEAM_GROW seconds, then thins and fades.
   */
  private drawBeam(c: CanvasRenderingContext2D, beam: Beam, reducedMotion: boolean, alpha = 1): void {
    const t = beam.age / beam.life;
    if (t < 0 || t >= 1) return;
    const fade = Math.pow(1 - t, 1.6) * (reducedMotion ? 0.6 : 1);
    const to = beam.from + (beam.to - beam.from) * Math.min(1, beam.age / BEAM_GROW + 0.25);
    const w = beam.width * (1 - 0.55 * t);
    const ca = Math.cos(beam.angle); const sa = Math.sin(beam.angle);
    const bx = beam.follow ? beam.x + FxView.at(beam.follow.previous.x, beam.follow.x, alpha) : beam.x;
    const by = beam.follow ? beam.y + FxView.at(beam.follow.previous.y, beam.follow.y, alpha) : beam.y;
    const x0 = bx + ca * beam.from; const y0 = by + sa * beam.from;
    const x1 = bx + ca * to; const y1 = by + sa * to;
    const kite = (half: number, color: string, alpha: number): void => {
      const far = half * beam.tail;
      c.beginPath();
      c.moveTo(x0 - ca * half, y0 - sa * half);
      c.lineTo(x0 - sa * half, y0 + ca * half);
      c.lineTo(x1 - sa * far, y1 + ca * far);
      c.lineTo(x1 + ca * far, y1 + sa * far);
      c.lineTo(x1 + sa * far, y1 - ca * far);
      c.lineTo(x0 + sa * half, y0 - ca * half);
      c.closePath();
      c.fillStyle = color; c.globalAlpha = alpha; c.fill();
    };
    kite(w * 2.4, beam.color, fade * 0.18);
    kite(w, beam.color, fade * 0.7);
    kite(w * 0.3, beam.core, fade * 0.9);
  }

  /** Interpolated coordinate between the previous and current tick (bodies that ride effects never wrap). */
  private static at(previous: number, current: number, alpha: number): number { return previous + (current - previous) * alpha; }

  private sprite(c: CanvasRenderingContext2D, gradient: CanvasGradient, x: number, y: number, radius: number, alpha: number): void {
    if (alpha <= 0.004 || radius <= 0.5) return;
    c.save(); c.translate(x, y); c.scale(radius, radius);
    c.globalAlpha = Math.min(1, alpha); c.fillStyle = gradient;
    c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill();
    c.restore();
  }

  /** Layered additive fireballs: red halo, billowing orange lobes, gold body, white-hot core. */
  private drawFireballs(c: CanvasRenderingContext2D, reducedMotion: boolean): void {
    for (const f of this.fireballs) {
      if (f.age < 0) continue;
      const t = f.age;
      const radius = f.r0 + (f.r1 - f.r0) * easeOut(t / f.grow);
      const body = Math.pow(Math.max(0, 1 - t / f.life), 1.3) * (reducedMotion ? 0.6 : 1);
      // Colour temperature drops with age: white-hot first, then gold, leaving orange and red.
      const white = body * Math.exp(-t / (0.16 * f.heat + 0.04));
      const gold = body * Math.exp(-t / (0.42 * f.heat + 0.1));
      this.sprite(c, this.gRed, f.x, f.y, radius * 1.3, Math.sqrt(body) * 0.66);
      const lobes = 3;
      for (let i = 0; i < lobes; i++) {
        const angle = f.seed + i * TAU / lobes + t * (i % 2 === 0 ? 0.7 : -0.5);
        const reach = radius * (0.48 + 0.14 * Math.sin(i * 2.3 + t * 5));
        this.sprite(c, this.gOrange, f.x + Math.cos(angle) * reach, f.y + Math.sin(angle) * reach, radius * (0.5 + 0.08 * Math.sin(i * 1.7 + t * 3)), body * 0.36);
      }
      this.sprite(c, this.gOrange, f.x, f.y, radius, body * 0.42);
      this.sprite(c, this.gGold, f.x, f.y, radius * 0.5, gold * 0.4);
      this.sprite(c, this.gWhite, f.x, f.y, radius * 0.2, white * 0.9);
    }
  }

  /** The spark pool in a few batched fills: one path per colour and alpha level. */
  private drawSparks(c: CanvasRenderingContext2D, reducedMotion: boolean): void {
    if (this.sparkCount === 0) return;
    const paths = this.paths;
    paths.fill(undefined);
    const take = (key: number): Path2D => {
      let path = paths[key];
      if (!path) { path = new Path2D(); paths[key] = path; }
      return path;
    };
    for (let i = 0; i < this.sparkCount; i++) {
      const s = this.sparks[i]!;
      if (s.age < 0) continue;
      const fade = 1 - s.age / s.life;
      if (fade <= 0) continue;
      if (s.ember) {
        const flicker = 0.6 + 0.4 * Math.sin(s.age * 24 + s.seed * 7);
        const level = Math.min(3, Math.floor(fade * flicker * 4));
        const r = s.size * (0.55 + 0.6 * fade);
        take(EMBER_BASE + s.color * 4 + level).rect(s.x - r, s.y - r, r * 2, r * 2);
        continue;
      }
      const speed = Math.hypot(s.vx, s.vy);
      if (speed < 1) continue;
      const level = Math.min(3, Math.floor(fade * 4));
      const big = s.size >= 1.45 ? 1 : 0;
      // Motion-blur length, clamped so a fresh streak's tail never reaches back past its spawn point.
      const travelled = Math.abs(s.x - s.ox) + Math.abs(s.y - s.oy);
      const length = Math.min(30 + 36 * s.size, Math.max(2.5, speed * 0.05 * s.size), Math.max(2, travelled * 0.8)) * (0.5 + 0.5 * fade);
      // A filled comet kite (pointed nose, wide head, long tapered tail):
      // cheaper to raster than a stroked segment, and reads as a hot streak.
      const ux = s.vx / speed; const uy = s.vy / speed;
      const half = LEVEL_WIDTH[level]! * (big ? 1.05 : 0.72);
      const nose = half * 1.2;
      const body = take(s.color * 4 + level);
      body.moveTo(s.x + ux * nose, s.y + uy * nose);
      body.lineTo(s.x - uy * half, s.y + ux * half);
      body.lineTo(s.x - ux * length, s.y - uy * length);
      body.lineTo(s.x + uy * half, s.y - ux * half);
      body.closePath();
      if (level === 3 && big) {
        const core = take(CORE_BASE);
        const w = half * 0.4; const tail = length * 0.55;
        core.moveTo(s.x + ux * w, s.y + uy * w);
        core.lineTo(s.x - uy * w, s.y + ux * w);
        core.lineTo(s.x - ux * tail, s.y - uy * tail);
        core.lineTo(s.x + uy * w, s.y - ux * w);
        core.closePath();
      }
    }
    const base = reducedMotion ? 0.6 : 1;
    for (let key = 0; key < STREAK_KEYS; key++) {
      const path = paths[key];
      if (!path) continue;
      c.fillStyle = SPARK_COLORS[key >> 2] ?? '#FFFFFF';
      c.globalAlpha = LEVEL_ALPHA[key & 3]! * 0.86 * base;
      c.fill(path);
    }
    const core = paths[CORE_BASE];
    if (core) { c.fillStyle = '#FFFFFF'; c.globalAlpha = 0.75 * base; c.fill(core); }
    for (let key = EMBER_BASE; key < PATH_KEYS; key++) {
      const path = paths[key];
      if (!path) continue;
      const level = (key - EMBER_BASE) & 3;
      c.fillStyle = SPARK_COLORS[(key - EMBER_BASE) >> 2] ?? '#FFFFFF';
      c.globalAlpha = LEVEL_ALPHA[level]! * base;
      c.fill(path);
    }
  }

  private static diamond(c: CanvasRenderingContext2D, rx: number, ry: number, shift = 0): void {
    c.beginPath(); c.moveTo(shift - rx, 0); c.lineTo(shift, -ry); c.lineTo(shift + rx, 0); c.lineTo(shift, ry); c.closePath(); c.fill();
  }

  /** Four-point star glint: soft halo, coloured rays, white-hot inner rays. */
  private drawStar(c: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number, alpha: number, color: string, halo: CanvasGradient, hot = '#FFFFFF'): void {
    if (size > 40) this.sprite(c, halo, x, y, size * 0.4, alpha * 0.45);
    c.save(); c.translate(x, y); c.rotate(angle);
    const w = Math.max(1.1, size * 0.06);
    // Main cross plus a thinner diagonal cross: a crisp eight-ray starburst.
    c.fillStyle = color; c.globalAlpha = alpha * 0.9;
    FxView.diamond(c, size, w); FxView.diamond(c, w, size * 0.62);
    c.rotate(Math.PI / 4); c.globalAlpha = alpha * 0.6;
    FxView.diamond(c, size * 0.42, w * 0.6); FxView.diamond(c, w * 0.6, size * 0.42);
    c.rotate(-Math.PI / 4);
    c.fillStyle = hot; c.globalAlpha = alpha * 0.85;
    FxView.diamond(c, size * 0.42, w * 0.4); FxView.diamond(c, w * 0.4, size * 0.24);
    c.restore();
  }

  /** Forward flame cone with side flanges: the muzzle flare silhouette. */
  private drawCone(c: CanvasRenderingContext2D, x: number, y: number, angle: number, length: number, half: number, alpha: number, color: string, core = '#FFFFFF'): void {
    c.save(); c.translate(x, y); c.rotate(angle);
    c.fillStyle = color; c.globalAlpha = alpha * 0.85;
    c.beginPath(); c.moveTo(-length * 0.08, 0); c.lineTo(length * 0.3, -half); c.lineTo(length, 0); c.lineTo(length * 0.3, half); c.closePath(); c.fill();
    for (const side of SIDES) {
      c.save(); c.rotate(side * 1.05); FxView.diamond(c, length * 0.3, half * 0.32, length * 0.18); c.restore();
    }
    c.fillStyle = core; c.globalAlpha = alpha;
    c.beginPath(); c.moveTo(-length * 0.05, 0); c.lineTo(length * 0.26, -half * 0.36); c.lineTo(length * 0.74, 0); c.lineTo(length * 0.26, half * 0.36); c.closePath(); c.fill();
    c.restore();
  }

  /** Cannon muzzle flares: hostile orange cone + star at the barrel, drawn beneath the orbs they launch. */
  private drawCannonFlares(c: CanvasRenderingContext2D, reducedMotion: boolean): void {
    for (const glint of this.glints) {
      if (glint.kind !== 1) continue;
      const t = glint.age / glint.life;
      const a = Math.pow(1 - t, 1.5) * (reducedMotion ? 0.6 : 1);
      const pop = (t < 0.15 ? 0.75 + t / 0.15 * 0.25 : 1 - 0.3 * (t - 0.15)) * glint.size;
      this.sprite(c, this.gOrange, glint.x, glint.y, 30 * pop, a * 0.6);
      this.drawCone(c, glint.x, glint.y, glint.angle, 58 * pop, 14 * pop, a, glint.color, PALETTE.warning);
      this.drawStar(c, glint.x, glint.y, glint.angle + Math.PI / 2, 26 * pop, a, PALETTE.hostile, this.gOrange);
    }
  }

  /**
   * Camera space, after all entities and world telegraphs: compact hit rings,
   * knock-back streaks, glints and the player's muzzle flash sit on top.
   */
  drawOverEntities(game: Game, alpha: number, reducedMotion: boolean): void {
    const muzzle = this.muzzleAge < MUZZLE_HOLD + MUZZLE_FADE && game.playable;
    if (!muzzle && this.glints.length === 0 && !this.pulses.some((p) => p.over) && !this.beams.some((b) => b.over)) return;
    const c = this.ctx;
    c.save(); c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round'; c.lineJoin = 'round';
    const calm = reducedMotion ? 0.6 : 1;
    for (const pulse of this.pulses) if (pulse.over) this.drawPulse(c, pulse, reducedMotion, alpha);
    for (const beam of this.beams) if (beam.over) this.drawBeam(c, beam, reducedMotion, alpha);
    for (const glint of this.glints) {
      if (glint.kind === 1) continue;
      const t = glint.age / glint.life;
      const a = Math.pow(1 - t, 1.5) * calm;
      const pop = t < 0.18 ? 0.6 + t / 0.18 * 0.4 : 1 - 0.35 * (t - 0.18);
      this.drawStar(c, glint.x, glint.y, glint.angle, glint.size * pop, a, glint.color, glint.halo, glint.hot);
    }
    if (muzzle) this.drawMuzzle(c, game, alpha, calm);
    c.restore();
    c.globalAlpha = 1;
  }

  /**
   * Player muzzle flash, kept compact so it never fuses with the bolt stream:
   * a short cyan star and fan right at the nose (nothing reaches more than
   * ~12 units ahead of it, so bolts leaving the nose stay visible), painted
   * source-over so it keeps its hue over the hull glow, with a hot core. It holds, flickering,
   * for as long as fire is held, re-popping each shot.
   */
  private drawMuzzle(c: CanvasRenderingContext2D, game: Game, alpha: number, calm: number): void {
    const ship = game.ship;
    const age = this.muzzleAge;
    const hold = age < MUZZLE_HOLD ? 1 : Math.max(0, 1 - (age - MUZZLE_HOLD) / MUZZLE_FADE);
    if (hold <= 0) return;
    const x = ship.previous.x + wrappedDelta(ship.previous.x, ship.x, CONFIG.arena.width) * alpha;
    const y = ship.previous.y + wrappedDelta(ship.previous.y, ship.y, CONFIG.arena.height) * alpha;
    const snap = Math.max(0, 1 - age / MUZZLE_POP);
    // Deterministic per-shot variation and flicker (no extra random draws).
    const seed = (this.muzzleSeed * 0.618034) % 1;
    const flicker = 0.5 + 0.5 * Math.sin(age * 95 + seed * TAU);
    const a = hold * (0.8 + 0.2 * snap) * calm;
    const s = (1 + 0.15 * snap) * (0.94 + 0.08 * flicker);
    const fan = 0.62 + 0.12 * seed;
    const d = CONFIG.ship.length * 2 / 3 + 1.5;
    c.save();
    c.translate(x + Math.cos(ship.angle) * d, y + Math.sin(ship.angle) * d); c.rotate(ship.angle);
    this.sprite(c, this.gCyan, 0, 0, 10 * s, a * 0.5);
    c.beginPath();
    FxView.ray(c, 0, 10.5 * s, 2.3 * s);
    FxView.ray(c, -fan, 9 * s, 2 * s); FxView.ray(c, fan, (8 + 1.5 * flicker) * s, 2 * s);
    FxView.ray(c, -1.45, 8 * s, 1.8 * s); FxView.ray(c, 1.45, 8 * s, 1.8 * s);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = MUZZLE_RAY; c.globalAlpha = a; c.fill();
    c.fillStyle = MUZZLE_CORE; c.globalAlpha = Math.min(1, a * 1.05);
    c.beginPath(); c.arc(0, 0, 3.3 * s, 0, TAU); c.fill();
    c.restore();
  }

  /** Adds one kite-shaped ray (base just behind the origin, tip `length` out along `angle`) to the current path. */
  private static ray(c: CanvasRenderingContext2D, angle: number, length: number, half: number): void {
    const ca = Math.cos(angle); const sa = Math.sin(angle);
    const base = half * 1.4;
    c.moveTo(-ca * half * 0.6, -sa * half * 0.6);
    c.lineTo(ca * base + sa * half, sa * base - ca * half);
    c.lineTo(ca * length, sa * length);
    c.lineTo(ca * base - sa * half, sa * base + ca * half);
    c.closePath();
  }

  /** Additive full-arena flash. Composition space, after the bloom and danger vignette. */
  drawFlash(reducedMotion: boolean): void {
    const c = this.ctx;
    const calm = reducedMotion ? 0.4 : 1;
    if (this.flash > 0) {
      c.save(); c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.min(0.18, this.flashStrength * Math.pow(this.flash / CONFIG.feedback.flash, 2)) * calm;
      c.fillStyle = this.flashColor; c.fillRect(0, CONFIG.arena.hud, CONFIG.arena.width, CONFIG.arena.height); c.restore();
    }
    if (this.climaxAge >= 0) {
      // Castle kill: one white-hot frame (its lingering glow is the fireball's own red halo).
      const white = 0.85 * Math.exp(-this.climaxAge / 0.05) * calm;
      if (white > 0.02) {
        c.save(); c.globalCompositeOperation = 'lighter';
        c.globalAlpha = Math.min(1, white); c.fillStyle = '#FFF8EC';
        c.fillRect(0, CONFIG.arena.hud, CONFIG.arena.width, CONFIG.arena.height);
        c.restore();
      }
    }
  }

  /**
   * Composition space, after the flash, before the frame rules and HUD. On
   * game over the arena is graded down: desaturated, multiplied toward a dark
   * blood red and vignetted, with the wreck left lit at the centre of focus.
   */
  drawScreenOverlay(_game: Game, _reducedMotion: boolean): void {
    if (this.gameOverAge <= 0) return;
    const c = this.ctx;
    const W = CONFIG.arena.width; const H = CONFIG.arena.height; const top = CONFIG.arena.hud;
    if (!this.overlayGrade) {
      const x = this.wreckX; const y = this.wreckY + top;
      // Multiply grade: the wreck stays lit, the rest of the arena drains toward blood red
      // (green and blue crushed harder than red reads as a desaturated red wash).
      // It also closes in from the edges as a vignette.
      // Strong by design: past the wreck the arena keeps roughly a third to a fifth of its light.
      this.overlayGrade = c.createRadialGradient(x, y, 40, x, y, 820);
      this.overlayGrade.addColorStop(0, 'rgb(255,236,230)');
      this.overlayGrade.addColorStop(0.1, 'rgb(212,124,118)');
      this.overlayGrade.addColorStop(0.26, 'rgb(118,42,50)');
      this.overlayGrade.addColorStop(0.55, 'rgb(74,20,30)');
      this.overlayGrade.addColorStop(1, 'rgb(46,12,20)');
    }
    // Fully graded within ~0.12 FX seconds of the loss (the death slow-motion stretches this).
    const k = Math.min(1, this.gameOverAge / 0.12);
    const ramp = k * k * (3 - 2 * k);
    c.save();
    c.globalCompositeOperation = 'multiply'; c.globalAlpha = ramp;
    c.fillStyle = this.overlayGrade; c.fillRect(0, top, W, H);
    // Lift the blacks to a deep blood red so the whole arena reads as washed.
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = ramp * 0.6;
    c.fillStyle = '#1C0306'; c.fillRect(0, top, W, H);
    c.restore();
    c.globalAlpha = 1;
  }
}
