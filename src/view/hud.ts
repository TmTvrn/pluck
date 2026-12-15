// Text and status chrome: the top HUD, the footer (controls hint with fixed
// keycap slots and a demo monitor, a contextual tip that follows the fight),
// four distinct banner treatments (round start, reactor phase, castle
// destroyed, game over with its run stats and retry prompt), punchy floating
// damage numbers, the persisted best-round record, and on wide screens the two
// console side panels (REACTOR left, THREATS / PILOT right of the arena).
//
// Every state cue has exactly one home. With the side panels shown, the top
// bar is a clean centrepiece (reactor phase, ROUND, best round) and core
// integrity, lives and boost live big in the panels; on narrow viewports
// (no panels) the top bar carries all of them.
import { ACTIONS, BINDINGS, CONFIG, PALETTE, TAU } from '../config';
import type { Action } from '../config';
import { reactorPhase, thrustAuthority } from '../game';
import type { Game, GameEvent } from '../game';
import type { Input } from '../input';
import { font, NO_DASH, SIDES, stroke, text } from './common';
import type { ViewClock, ViewLayout } from './common';
import { arenaTone, FRAME_RGB } from './world';

interface KeyFeedback { level: number; actual: boolean; pressed?: boolean; }
type BannerKind = 'round' | 'phase' | 'castle' | 'over';
interface Banner {
  kind: BannerKind;
  title: string;
  subtitle: string;
  age: number;
  lifetime: number;
  /** round: round number; phase: reactor phase; castle: next round; over: round reached. */
  value: number;
  /** castle: an extra life was earned; over: a new best was set. */
  flag: boolean;
  /** castle: the killing blow ('FINAL BLOW' / 'COUNTER KILL ×2'). */
  lead: string;
  /** over: clears this run. */
  stat: number;
}
type FloatKind = 'hit' | 'counter' | 'tag';
interface FloatText { text: string; x: number; y: number; fill: string; edge: string; size: number; kind: FloatKind; age: number; lifetime: number; }
interface Tip { head: string; detail: string; color: string; }
type RGB = readonly [number, number, number];
interface HintSlot { x: number; actions: readonly Action[]; label: string; }

const PHASE_NAMES = ['', 'REACTOR STRAINED', 'REACTOR CRITICAL'];
const PHASE_TAGS = ['STABLE', 'STRAINED', 'CRITICAL'];
const PATTERN_NAMES = ['SINGLE', 'BURST ×2', 'SPREAD ×3'];
const RING_TAGS = ['OUT', 'MID', 'INN'];
const BEST_KEY = 'star-castle-best-round';
// Floating labels are hard-capped; at the cap the oldest one is replaced.
const MAX_FLOATS = 24;
const INK = 'rgba(8, 11, 18, 0.92)';

// Footer controls: every group has a fixed slot (keycaps, label) and the demo
// ship glyph lives in its own monitor at the far left, so nothing shifts.
const HINT_MONITOR = { x: 16, y: 778, size: 28 };
const HINT_SLOTS: readonly HintSlot[] = [
  { x: 58, actions: ['left', 'right'], label: 'Turn' },
  { x: 180, actions: ['thrust'], label: 'Thrust' },
  { x: 286, actions: ['brake'], label: 'Brake' },
  { x: 384, actions: ['boost'], label: 'Boost' },
  { x: 482, actions: ['fire'], label: 'Fire' },
];

// Side panels (composition units). Narrower sides show only the extended
// frame; from PANEL_MIN the panels take over core, lives and boost from the
// top bar (compact cards), and the full set of cards needs PANEL_FULL.
const PANEL_MIN = 100;
const PANEL_FULL = 165;
const PANEL_TOP = 58;
const PANEL_BOTTOM = 758;
// Card header height (title, rule and tag) and the gaps between cards.
const HEAD = 30;
const CARD_GAP = 10;
const CARD_GAP_MAX = 40;
const NO_TICKS: readonly number[] = [];
const QUARTERS = [0.25, 0.75] as const;
// Panel strips re-render at this readout rate (and at once on any discrete change).
const PANEL_REFRESH = 1 / 20;
const STATES: readonly Game['state'][] = ['playing', 'respawning', 'castle-destroyed', 'game-over'];
const CANNON_MODES: readonly Game['threats']['cannon']['mode'][] = ['tracking', 'charging', 'locked', 'recovery'];
const LAUNCHER_MODES: readonly Game['threats']['phase']['mode'][] = ['idle', 'charging', 'locked'];
const REBUILD_STATES: readonly Game['rings'][number]['rebuild'][] = ['solid', 'warning', 'pending'];
const AIM_DASH = [3, 3];
// State colours shared with the arena's own cues.
const C_CYAN: RGB = [102, 227, 255];
const C_TEXT: RGB = [220, 229, 239];
const C_MUTED: RGB = [152, 166, 183];
const C_HOSTILE: RGB = [255, 120, 79];
const C_CRIT: RGB = [255, 86, 62];
const C_WARN: RGB = [255, 197, 106];
const C_GOLD: RGB = [255, 214, 130];
const C_PHASE: RGB = [217, 107, 255];
const C_FIELD: RGB = [194, 160, 255];
const C_LIME: RGB = [184, 255, 90];
const RING_RGB: readonly RGB[] = [[132, 176, 204], [178, 154, 212], [118, 190, 178]];

// Contextual footer tips, most urgent first (see selectTip). At most ~42
// characters so the right-aligned block never reaches the keycaps.
const TIPS = {
  objective: { head: 'OBJECTIVE · BREAK A PATH TO THE CORE', detail: 'Shoot through the rings, then hit the core', color: PALETTE.playerAccent },
  cannon: { head: 'CANNON LOCKED · SIDESTEP THE LINE', detail: 'Or counter-shot the core now: ×2 damage', color: '#FF9A82' },
  critical: { head: 'REACTOR CRITICAL · FINISH IT', detail: 'Counter-shot the charging core: ×2 damage', color: '#FF6B4A' },
  blob: { head: 'PHASE BLOB · PIERCES EVERY SHIELD', detail: `Shoot it to slow it · ${BINDINGS.boost.label} boosts you clear`, color: '#E59BFF' },
  gravity: { head: 'GRAVITY WELL · HOLD YOUR ORBIT', detail: 'The pull tightens as the reactor weakens', color: '#C2A6FF' },
  strained: { head: 'REACTOR STRAINED · RINGS SPIN FASTER', detail: 'Counter-shot the charging core: ×2 damage', color: PALETTE.warning },
  moving: { head: 'KEEP MOVING · DODGE PHASE BLOBS', detail: 'Camping in one lane draws blob fire', color: PALETTE.text },
  shorted: { head: 'THRUSTERS SHORTED · SHOTS ½ SPEED', detail: 'Ring contact zaps you · drift clear', color: PALETTE.warning },
  sputter: { head: 'THRUSTERS SPUTTERING · SHOTS ½ SPEED', detail: 'Ring contact zaps you · drift clear', color: PALETTE.warning },
  // Game over: the retry prompt lives in the banner; the footer coaches the next run.
  nextRun: { head: 'NEXT RUN · COUNTER-SHOT FOR ×2', detail: 'Hit the core while the cannon charges', color: '#FF9A8C' },
} satisfies Record<string, Tip>;
const RESPAWN_TIPS: Tip[] = Array.from({ length: CONFIG.lives.maximum + 1 }, (_, lives) => ({
  head: 'HULL BREACHED · RESPAWNING',
  detail: `${lives} ${lives === 1 ? 'ship' : 'ships'} left in reserve`,
  color: '#FF9A82',
}));

/** What a round adds, for the between-fortress footer (at most ~30 characters). */
function roundIntel(round: number): string {
  if (round === CONFIG.gravity.fromRound) return 'GRAVITY WELL · LEAD CANNON';
  if (round === CONFIG.castle.healFromRound) return 'SHIELD REGEN · 4 SPARKS';
  return 'FASTER RINGS & SPARKS';
}

function loadBest(): number {
  try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
}
function clamp01(t: number): number { return t < 0 ? 0 : t > 1 ? 1 : t; }
function easeOutCubic(t: number): number { const u = 1 - t; return 1 - u * u * u; }
function easeOutBack(t: number): number { const u = t - 1; return 1 + 2.70158 * u * u * u + 1.70158 * u * u; }
function pad2(value: number): string { return String(value).padStart(2, '0'); }
/** Countdown readout: tenths from one second up, hundredths below it (never a misleading "0.0s"). */
function countdown(seconds: number): string {
  const t = Math.max(0, seconds);
  return t < 1 ? `${t.toFixed(2)}s` : `${t.toFixed(1)}s`;
}
/** A countdown at its printed precision, for the panel signature. */
function countdownKey(seconds: number): number {
  const t = Math.max(0, seconds);
  return t < 1 ? Math.round(t * 100) : 1000 + Math.round(t * 10);
}
/** Stable hash of a number to [0, 1) (presentation only; never Math.random). */
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const spacings = new Map<number, string>();
/** Interned `letterSpacing` strings. */
function spacing(px: number): string {
  const key = Math.round(px * 4) / 4;
  let value = spacings.get(key);
  if (value === undefined) { value = `${key}px`; spacings.set(key, value); }
  return value;
}

export class HudView {
  private hintAge = 0;
  private hintOpacity = 1;
  private hintFading = false;
  private triedRotate = false;
  private triedThrust = false;
  private triedFire = false;
  private keys = new Map<Action, KeyFeedback>();
  // Core hit accent on the HUD counter (EntitiesView keeps its own copy for the castle).
  private coreAccent = 0;
  private roundAccent = 0;
  private lifeGain = 0;
  private earnedLife = -1;
  private lifeLoss = 0;
  private lostLife = -1;
  private muteAccent = 0;
  private banner: Banner | undefined;
  private floats: FloatText[] = [];
  private best = loadBest();
  private readonly plates = new Map<string, CanvasGradient>();
  private shownHealth: number = CONFIG.castle.coreHealth;
  private chipDelay = 0;
  private readonly pose = { pop: 1, rise: 0, alpha: 1 };
  // Best round as it stood when this run began (a run that beats it shows gold).
  private bestAtReset = this.best;
  // The killing blow, folded into the CASTLE DESTROYED banner's subtitle.
  private killBlow = 'FINAL BLOW';
  // Between-fortress footer tip, rebuilt only when what it says changes.
  private fortressTip: Tip = { head: '', detail: '', color: PALETTE.warning };
  private fortressKey = -1;
  // Side panels: tint scratch and interned rgba strings.
  private readonly tint: [number, number, number] = [0, 0, 0];
  private readonly tintLight: [number, number, number] = [0, 0, 0];
  private readonly colors = new Map<number, string>();
  private readonly tops: number[] = [];
  private panelCache: { left: HTMLCanvasElement; right: HTMLCanvasElement; lc: CanvasRenderingContext2D; rc: CanvasRenderingContext2D; key: Float64Array; time: number; sig: number } | undefined;
  // Footer group the demo monitor is showing this frame (-1: idle).
  private monitorActive = -1;

  // Drawing target: the screen, or a side-panel strip while one is re-rendered.
  private ctx: CanvasRenderingContext2D;

  constructor(private readonly screen: CanvasRenderingContext2D, private readonly clock: ViewClock, readonly layout: ViewLayout) {
    this.ctx = screen;
  }

  syncForQA(game: Game, clearBanner: boolean, hintSeen = false): void {
    this.shownHealth = game.coreHealth;
    this.chipDelay = 0;
    if (clearBanner) this.banner = undefined;
    // Mid-game QA scenarios: the session's controls demo has long since played
    // and faded, exactly as it would by this point in real play.
    if (hintSeen) {
      this.hintAge = CONFIG.feedback.hintMaximum; this.hintOpacity = 0; this.hintFading = true;
      this.triedRotate = true; this.triedThrust = true; this.triedFire = true;
      this.keys.clear();
    }
  }

  replayHint(): void {
    this.hintAge = 0; this.hintOpacity = 0; this.hintFading = false;
    this.triedRotate = false; this.triedThrust = false; this.triedFire = false;
    this.keys.clear();
  }

  muteChanged(): void { this.muteAccent = CONFIG.feedback.statusAccent; }
  keyPressed(action: Action): void {
    this.keys.set(action, { level: 1, actual: true, pressed: true });
    if (action === 'left' || action === 'right') this.triedRotate = true;
    if (action === 'thrust') this.triedThrust = true;
  }
  suspend(): void { this.keys.clear(); }

  private recordBest(round: number): void {
    if (round <= this.best) return;
    this.best = round;
    try { localStorage.setItem(BEST_KEY, String(round)); } catch { /* storage unavailable */ }
  }
  private showBanner(kind: BannerKind, title: string, subtitle: string, value: number, lifetime: number = CONFIG.feedback.banner, flag = false, lead = '', stat = 0): void {
    this.banner = { kind, title, subtitle, age: 0, lifetime, value, flag, lead, stat };
  }
  /** Add a floating label; at the cap the oldest one is replaced. */
  private floatText(float: FloatText): void {
    if (this.floats.length < MAX_FLOATS) { this.floats.push(float); return; }
    let oldest = 0;
    for (let i = 1; i < this.floats.length; i++) if (this.floats[i]!.age > this.floats[oldest]!.age) oldest = i;
    this.floats[oldest] = float;
  }

  /**
   * Runs before FxView.onEvent for the same event: the core-hit label jitter
   * draws from Math.random ahead of FX's sparks, as it always has.
   */
  onEvent(event: GameEvent, game?: Game): void {
    if (event.type === 'reset') {
      this.coreAccent = 0; this.roundAccent = 0; this.lifeGain = 0; this.lifeLoss = 0;
      this.earnedLife = -1; this.lostLife = -1;
      this.keys.clear(); this.muteAccent = 0;
      this.floats.length = 0;
      this.shownHealth = CONFIG.castle.coreHealth; this.chipDelay = 0;
      this.bestAtReset = this.best; this.killBlow = 'FINAL BLOW';
      this.showBanner('round', 'ROUND 01', this.best > 1 ? `BEST ${pad2(this.best)} · BREAK A PATH TO THE CORE` : 'BREAK A PATH TO THE CORE', 1);
    } else if (event.type === 'fire') {
      this.triedFire = true;
      // Accelerate dismissal of the Round 1 intro banner once the player engages combat.
      if (this.banner && this.banner.kind === 'round' && this.banner.value === 1) {
        this.banner.age = Math.max(this.banner.age, this.banner.lifetime - 0.35);
      }
    } else if (event.type === 'core-hit') {
      this.coreAccent = CONFIG.feedback.coreHit;
      this.chipDelay = 0.35;
      // Damage numbers sit just off the core along the shot's line, coloured by
      // severity. The jitter is drawn even when unused so Math.random keeps its sequence.
      const jitter = (Math.random() - 0.5) * 16;
      const health = game ? game.coreHealth : CONFIG.castle.coreHealth;
      if (health <= 0) {
        // The killing blow gets no chip number: it is named in the CASTLE
        // DESTROYED banner's subtitle, the climax's one composed callout.
        this.killBlow = event.counter ? `COUNTER KILL ×${event.damage}` : 'FINAL BLOW';
        return;
      }
      const dx = event.x - CONFIG.castle.x; const dy = event.y - CONFIG.castle.y;
      const d = Math.hypot(dx, dy) || 1;
      const out = CONFIG.castle.coreRadius + 26;
      const severity = reactorPhase(health);
      const edge = event.counter ? '#FFB020' : severity === 2 ? '#FF4A32' : severity === 1 ? '#FF7A3D' : '#FFA24A';
      this.floatText({
        text: `-${event.damage}`, x: CONFIG.castle.x + (dx / d) * out + jitter, y: CONFIG.castle.y + (dy / d) * out - 6,
        fill: event.counter ? '#FFF6D2' : '#FFF0DE', edge, size: event.counter ? 38 : 28,
        kind: event.counter ? 'counter' : 'hit', age: 0, lifetime: event.counter ? 1 : 0.8,
      });
      if (event.counter) {
        this.floatText({
          text: `COUNTER ×${event.damage}`, x: CONFIG.castle.x, y: CONFIG.castle.y - CONFIG.castle.ringRadii[0] - 30,
          fill: '#FFE7A8', edge: '#FFB020', size: 15, kind: 'tag', age: 0, lifetime: CONFIG.feedback.counter + 0.2,
        });
      }
    } else if (event.type === 'phase') {
      const critical = event.phase === 2;
      const reversals = critical && (game?.round ?? 1) >= CONFIG.castle.reverseFromRound;
      this.showBanner('phase', PHASE_NAMES[event.phase] ?? '', critical ? (reversals ? 'FULL SPIN · REVERSALS ARMED' : 'SHIELDS AT FULL SPIN') : 'SHIELDS ACCELERATING', event.phase, 1.4);
    } else if (event.type === 'game-over') {
      // A new best is measured against the record as this run began.
      const record = event.round > this.bestAtReset;
      this.recordBest(event.round);
      this.showBanner('over', 'GAME OVER', '', event.round, CONFIG.transitions.gameOver, record, '', game?.clears ?? 0);
    } else if (event.type === 'death') {
      this.lostLife = event.lifeIndex; this.lifeLoss = CONFIG.feedback.lifeLoss;
    } else if (event.type === 'castle-kill') {
      this.shownHealth = 0; this.chipDelay = 0;
      // Do not overwrite the Game Over banner on a posthumous core kill.
      if (!game || game.lives > 0) {
        const next = (game?.round ?? 0) + 1;
        this.showBanner('castle', 'CASTLE DESTROYED', `ROUND ${pad2(next)} INBOUND`, next, CONFIG.transitions.castle, false, this.killBlow);
      }
      this.killBlow = 'FINAL BLOW';
    } else if (event.type === 'life-gain') {
      this.earnedLife = event.index; this.lifeGain = CONFIG.feedback.lifeGain;
      if (this.banner?.kind === 'castle') {
        this.banner.flag = true;
        this.banner.subtitle = 'EXTRA LIFE EARNED';
      }
    } else if (event.type === 'round-start') {
      this.coreAccent = 0; this.shownHealth = CONFIG.castle.coreHealth;
      this.roundAccent = CONFIG.feedback.roundAccent;
      this.recordBest(event.round);
      const subtitle = event.round === CONFIG.gravity.fromRound
        ? 'GRAVITY WELL & LEAD CANNON ONLINE'
        : event.round === CONFIG.castle.healFromRound
          ? 'SHIELD REGENERATION & 4 SPARKS'
          : event.round % CONFIG.lives.clearInterval === 0
            ? 'CLEAR THIS ONE FOR AN EXTRA LIFE'
            : 'FORTRESS ONLINE';
      this.showBanner('round', `ROUND ${pad2(event.round)}`, subtitle, event.round);
    }
  }

  update(dt: number, game: Game, input: Input, reducedMotion: boolean): void {
    this.coreAccent = Math.max(0, this.coreAccent - dt);
    this.muteAccent = Math.max(0, this.muteAccent - dt);
    this.roundAccent = Math.max(0, this.roundAccent - dt);
    this.lifeGain = Math.max(0, this.lifeGain - dt);
    this.lifeLoss = Math.max(0, this.lifeLoss - dt);
    this.chipDelay = Math.max(0, this.chipDelay - dt);
    if (this.chipDelay === 0) this.shownHealth = Math.max(game.coreHealth, this.shownHealth - dt * 6);
    if (game.coreHealth > this.shownHealth) this.shownHealth = game.coreHealth;
    if (this.banner) {
      this.banner.age += dt;
      if (this.banner.kind === 'over' && !game.playable && game.lives === 0) {
        this.banner.age = Math.min(this.banner.age, Math.max(0.25, this.banner.lifetime - 0.5));
      } else if (this.banner.age >= this.banner.lifetime) {
        this.banner = undefined;
      }
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const float = this.floats[i]!; float.age += dt;
      if (float.age >= float.lifetime) { this.floats[i] = this.floats[this.floats.length - 1]!; this.floats.pop(); }
    }
    this.hintAge += dt;
    this.triedRotate ||= input.isHeld('left') || input.isHeld('right');
    this.triedThrust ||= input.isHeld('thrust');
    if ((this.hintAge >= CONFIG.feedback.hintMinimum && this.triedRotate && this.triedThrust && this.triedFire)
      || this.hintAge >= CONFIG.feedback.hintMaximum) this.hintFading = true;
    this.hintOpacity = this.hintFading
      ? Math.max(0, this.hintOpacity - dt / CONFIG.feedback.hintFade)
      : Math.min(1, this.hintOpacity + dt / CONFIG.feedback.hintReveal);
    for (const action of ACTIONS) {
      const key = this.keys.get(action) ?? { level: 0, actual: false };
      key.actual ||= input.isHeld(action);
      const demo = game.playable && !key.actual && this.demoActive(action, reducedMotion);
      key.level = game.playable && (key.pressed || input.isHeld(action) || demo)
        ? 1
        : Math.max(0, key.level - dt / CONFIG.feedback.keyRelease);
      key.pressed = false;
      this.keys.set(action, key);
    }
  }

  private accentedText(value: string, x: number, y: number, amount: number, base: string = PALETTE.text, size = 16, weight = 400): void {
    const c = this.ctx;
    text(c, value, x, y, base, size, weight);
    if (amount <= 0) return;
    c.save(); c.globalAlpha *= Math.min(1, amount);
    text(c, value, x, y, PALETTE.playerAccent, size, weight); c.restore();
  }

  /** Letter-spaced text with a dark outline for contrast over the arena. Centred text is re-centred for the trailing spacing. */
  private outlined(value: string, x: number, y: number, size: number, weight: number, fill: string, tracking: number, outline: number): void {
    const c = this.ctx;
    c.letterSpacing = spacing(tracking);
    c.font = font(size, weight);
    const shift = c.textAlign === 'center' ? tracking / 2 : 0;
    if (outline > 0) { c.lineWidth = outline; c.lineJoin = 'round'; c.strokeStyle = INK; c.strokeText(value, x + shift, y); }
    c.fillStyle = fill; c.fillText(value, x + shift, y);
  }

  /** Pop, rise and fade of a floating label at its current age. */
  private floatPose(float: FloatText): { pop: number; rise: number; alpha: number } {
    const pose = this.pose;
    const t = float.age / float.lifetime;
    // Pop: overshoot from large, settle, then drift up and fade.
    const label = float.kind === 'tag';
    pose.pop = label
      ? 1.3 - 0.3 * easeOutBack(clamp01(float.age / 0.16))
      : 1.85 - 0.85 * easeOutBack(clamp01(float.age / 0.15));
    pose.rise = (label ? 8 : 30) * easeOutCubic(clamp01((float.age - 0.1) / (float.lifetime - 0.1)));
    pose.alpha = clamp01(float.age / 0.035) * (t < 0.62 ? 1 : Math.pow(1 - (t - 0.62) / 0.38, 1.5));
    return pose;
  }

  /**
   * Camera space, last thing drawn under the camera: only a coloured glow
   * underlay for the bloom to spread. The crisp, outlined numbers are drawn
   * after the bloom (see drawDamageNumbers) so they never haze over.
   */
  drawFloats(): void {
    const c = this.ctx;
    if (this.floats.length === 0) return;
    c.save(); c.textAlign = 'center'; c.lineJoin = 'round';
    for (const float of this.floats) {
      if (float.kind === 'tag') continue;
      const pose = this.floatPose(float);
      if (pose.alpha <= 0) continue;
      c.save();
      c.translate(float.x, float.y - pose.rise); c.scale(pose.pop, pose.pop);
      c.globalAlpha = pose.alpha * 0.45;
      c.font = font(float.size, 700);
      c.lineWidth = float.size * 0.22; c.strokeStyle = float.edge; c.strokeText(float.text, 0, 0);
      c.restore();
    }
    c.restore();
  }

  /** Crisp outlined damage numbers and counter tags. Composition space, after the bloom, clipped to the arena. */
  private drawDamageNumbers(): void {
    const c = this.ctx;
    if (this.floats.length === 0) return;
    c.save();
    c.beginPath(); c.rect(0, CONFIG.arena.hud, CONFIG.arena.width, CONFIG.arena.height); c.clip();
    c.translate(0, CONFIG.arena.hud);
    c.textAlign = 'center'; c.lineJoin = 'round';
    for (const float of this.floats) {
      const pose = this.floatPose(float);
      if (pose.alpha <= 0) continue;
      c.save();
      c.translate(float.x, float.y - pose.rise); c.scale(pose.pop, pose.pop);
      c.globalAlpha = pose.alpha;
      c.font = font(float.size, 700);
      if (float.kind === 'tag') {
        c.letterSpacing = '2px';
        const w = c.measureText(float.text).width + 22;
        c.fillStyle = 'rgba(26, 16, 4, 0.9)';
        c.beginPath(); c.roundRect(-w / 2, -16, w, 23, 3); c.fill();
        c.strokeStyle = float.edge; c.lineWidth = 1.5; c.stroke();
        c.fillStyle = float.edge;
        for (const side of SIDES) {
          c.beginPath(); c.moveTo(side * (w / 2 + 4), -10); c.lineTo(side * (w / 2 + 9), -4.5); c.lineTo(side * (w / 2 + 4), 1); c.closePath(); c.fill();
        }
        c.fillStyle = float.fill; c.fillText(float.text, 1, 0);
        c.letterSpacing = '0px';
      } else {
        c.lineWidth = float.size * 0.34; c.strokeStyle = INK; c.strokeText(float.text, 0, 0);
        c.lineWidth = Math.max(2.5, float.size * 0.12); c.strokeStyle = float.edge; c.strokeText(float.text, 0, 0);
        c.fillStyle = float.fill; c.fillText(float.text, 0, 0);
      }
      c.restore();
    }
    c.restore();
  }

  /** A soft-edged dark elliptical plate behind banner text (cached unit gradient per tint). */
  private plate(cy: number, rx: number, ry: number, rgb: string, alpha: number): void {
    const c = this.ctx;
    let gradient = this.plates.get(rgb);
    if (!gradient) {
      gradient = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      gradient.addColorStop(0, `rgba(${rgb}, 0.86)`);
      gradient.addColorStop(0.62, `rgba(${rgb}, 0.8)`);
      gradient.addColorStop(0.84, `rgba(${rgb}, 0.42)`);
      gradient.addColorStop(1, `rgba(${rgb}, 0)`);
      this.plates.set(rgb, gradient);
    }
    c.save();
    c.translate(480, cy); c.scale(rx, ry);
    c.globalAlpha = alpha; c.fillStyle = gradient;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }

  /** A luminous horizontal rule from x0 to x1 (glow pass plus crisp line). */
  private rule(x0: number, x1: number, y: number, color: string, alpha: number): void {
    const c = this.ctx;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = color;
    c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y);
    c.globalAlpha = alpha * 0.35; c.lineWidth = 4; c.stroke();
    c.globalAlpha = alpha; c.lineWidth = 1.5; c.stroke();
    c.restore();
  }

  private diamond(x: number, y: number, r: number): void {
    const c = this.ctx;
    c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fill();
  }

  /** Damage numbers, then the round/phase/castle/game-over banner. Composition space, after the frame rules. */
  drawBanner(reducedMotion: boolean): void {
    this.drawDamageNumbers();
    const banner = this.banner; if (!banner) return;
    const c = this.ctx;
    const fadeIn = clamp01(banner.age / 0.07); const fadeOut = clamp01((banner.lifetime - banner.age) / 0.35);
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0) return;
    c.save(); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    if (banner.kind === 'round') this.drawRoundBanner(banner, alpha, reducedMotion);
    else if (banner.kind === 'phase') this.drawPhaseBanner(banner, alpha, reducedMotion);
    else if (banner.kind === 'castle') this.drawCastleBanner(banner, alpha, reducedMotion);
    else this.drawGameOverBanner(banner, alpha, reducedMotion);
    c.letterSpacing = '0px';
    c.restore();
  }

  /** Round start: ice-cyan kicker, oversized round number flanked by rules, intel tag. */
  private drawRoundBanner(banner: Banner, alpha: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const y = 158;
    const reveal = reducedMotion ? 1 : easeOutCubic(clamp01(banner.age / 0.22));
    const accent = PALETTE.playerAccent;
    c.globalAlpha = alpha;
    this.plate(y + 2, 330, 78, '8, 11, 18', alpha);
    // Rules grow outward from the number.
    const inner = 56; const length = 150 * reveal;
    for (const side of SIDES) {
      this.rule(480 + side * inner, 480 + side * (inner + length), y - 2, accent, alpha);
      c.fillStyle = accent; c.globalAlpha = alpha;
      this.diamond(480 + side * (inner - 7), y - 2, 3.5);
      c.globalAlpha = alpha * 0.6;
      this.diamond(480 + side * (inner + length), y - 2, 2.5);
    }
    c.globalAlpha = alpha;
    this.outlined('ROUND', 480, y - 28, 12, 700, accent, 9, 3.5);
    this.outlined(pad2(banner.value), 480, y + 15, 46, 700, '#F2FAFF', 5 + (1 - reveal) * 16, 5);
    // Intel tag: the subtitle in a thin outlined capsule, after the title lands.
    const tagAlpha = alpha * clamp01((banner.age - 0.05) / 0.12);
    if (tagAlpha > 0) {
      c.globalAlpha = tagAlpha;
      c.letterSpacing = spacing(2.5); c.font = font(11, 700);
      const w = c.measureText(banner.subtitle).width + 24;
      c.beginPath(); c.roundRect(480 - w / 2, y + 30, w, 19, 9.5);
      c.fillStyle = 'rgba(102, 227, 255, 0.08)'; c.fill();
      c.strokeStyle = 'rgba(102, 227, 255, 0.55)'; c.lineWidth = 1; c.stroke();
      this.outlined(banner.subtitle, 480, y + 43.5, 11, 700, '#E8F6FF', 2.5, 0);
    }
  }

  /** Reactor phase change: compact skewed hazard plate with strobing alarm entry. */
  private drawPhaseBanner(banner: Banner, alpha: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const critical = banner.value === 2;
    const accent = critical ? '#FF5A3D' : PALETTE.warning;
    const y = 104;
    const open = reducedMotion ? 1 : easeOutCubic(clamp01(banner.age / 0.16));
    const strobe = !reducedMotion && banner.age < 0.32 && Math.floor(banner.age * 22) % 2 === 1 ? 0.45 : 1;
    const a = alpha * strobe;
    const halfW = 24 + 196 * open;
    const top = y - 24; const bottom = y + 20; const skew = 12;
    c.save();
    c.globalAlpha = a;
    c.beginPath();
    c.moveTo(480 - halfW, top); c.lineTo(480 + halfW + skew, top);
    c.lineTo(480 + halfW, bottom); c.lineTo(480 - halfW - skew, bottom); c.closePath();
    c.fillStyle = critical ? 'rgba(34, 8, 8, 0.88)' : 'rgba(30, 20, 6, 0.86)'; c.fill();
    c.strokeStyle = accent; c.lineWidth = 1.5; c.stroke();
    // Hazard stripes at both ends of the plate.
    c.clip();
    c.strokeStyle = accent; c.globalAlpha = a * 0.32; c.lineWidth = 4;
    c.beginPath();
    const slide = reducedMotion ? 0 : (this.clock.time * 30) % 11;
    for (const side of SIDES) {
      const end = 480 + side * halfW;
      for (let k = -1; k < 6; k++) {
        const x = end - side * (k * 11 + slide);
        c.moveTo(x - 8, bottom); c.lineTo(x + 8, top);
      }
    }
    c.stroke();
    c.restore();
    // Alarm chevrons pointing in at the plate.
    c.save(); c.globalAlpha = a; c.strokeStyle = accent; c.lineWidth = 2; c.lineCap = 'round'; c.lineJoin = 'round';
    const pulse = reducedMotion ? 0 : (this.clock.time * 2.5) % 1;
    for (const side of SIDES) {
      for (let k = 0; k < 3; k++) {
        const x = 480 + side * (halfW + 30 + k * 11 - pulse * 6);
        c.globalAlpha = a * (1 - k * 0.28);
        c.beginPath(); c.moveTo(x + side * 4, y - 9); c.lineTo(x - side * 3, y - 2); c.lineTo(x + side * 4, y + 5); c.stroke();
      }
    }
    c.restore();
    c.globalAlpha = a;
    this.outlined(banner.title, 480, y + 0, 22, 700, critical ? '#FFE3DA' : '#FFF1CF', 5, 0);
    this.outlined(banner.subtitle, 480, y + 15, 11, 700, accent, 2.5, 0);
  }

  /** Castle destroyed: gold double rules, punch-in title with glinting stars. */
  private drawCastleBanner(banner: Banner, alpha: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const gold = PALETTE.warning;
    const y = 106;
    const reveal = reducedMotion ? 1 : easeOutCubic(clamp01(banner.age / 0.2));
    const punch = reducedMotion ? 1 : 1 + 0.32 * (1 - easeOutBack(clamp01(banner.age / 0.2)));
    c.globalAlpha = alpha;
    this.plate(y - 2, 380, 74, '14, 11, 6', alpha);
    const halfRule = 40 + 220 * reveal;
    this.rule(480 - halfRule, 480 + halfRule, y - 42, gold, alpha);
    this.rule(480 - halfRule * 0.82, 480 + halfRule * 0.82, y - 37, gold, alpha * 0.35);
    this.rule(480 - halfRule, 480 + halfRule, y + 38, gold, alpha);
    this.rule(480 - halfRule * 0.82, 480 + halfRule * 0.82, y + 33, gold, alpha * 0.35);
    // Four-point glints at the rule ends.
    c.fillStyle = '#FFF2C8';
    const twinkle = reducedMotion ? 1 : 0.8 + 0.35 * Math.sin(this.clock.time * 9);
    for (const side of SIDES) {
      for (const ry of [y - 42, y + 38]) {
        const x = 480 + side * halfRule; const r = 7 * twinkle;
        c.globalAlpha = alpha;
        c.beginPath();
        c.moveTo(x, ry - r); c.lineTo(x + 1.6, ry - 1.6); c.lineTo(x + r, ry); c.lineTo(x + 1.6, ry + 1.6);
        c.lineTo(x, ry + r); c.lineTo(x - 1.6, ry + 1.6); c.lineTo(x - r, ry); c.lineTo(x - 1.6, ry - 1.6); c.closePath();
        c.fill();
      }
    }
    c.globalAlpha = alpha;
    c.save(); c.translate(480, y + 2); c.scale(punch, punch);
    this.outlined(banner.title, 0, 0, 34, 700, '#FFD27A', 7, 5);
    c.restore();
    // Subtitle: the killing blow (bright) and what comes next (an extra life in cyan).
    const subAlpha = alpha * clamp01((banner.age - 0.04) / 0.12);
    if (subAlpha > 0) {
      c.globalAlpha = subAlpha;
      this.outlinedParts(banner.lead || 'FINAL BLOW', '#FFF4D6', banner.subtitle, banner.flag ? PALETTE.playerAccent : '#FFD9A0', 480, y + 24, 13, 3, 3.5);
    }
  }

  /** Two centred, letter-spaced, outlined text runs joined by a gold separator dot. */
  private outlinedParts(first: string, firstColor: string, second: string, secondColor: string, cx: number, y: number, size: number, tracking: number, outline: number): void {
    const c = this.ctx;
    c.save();
    c.font = font(size, 700); c.letterSpacing = spacing(tracking); c.textAlign = 'left';
    const sep = 22;
    const w1 = c.measureText(first).width; const w2 = c.measureText(second).width;
    const x0 = cx - (w1 + sep + w2 - tracking) / 2;
    this.outlined(first, x0, y, size, 700, firstColor, tracking, outline);
    this.outlined(second, x0 + w1 + sep, y, size, 700, secondColor, tracking, outline);
    c.fillStyle = PALETTE.warning;
    this.diamond(x0 + w1 + sep / 2 - tracking / 2, y - size * 0.36, 2.6);
    c.restore();
  }

  /**
   * Game over: a crimson plate between two rules; the title lands with an RGB
   * split and torn scanline slices that settle into a faint CRT scanline
   * texture (with a brief flicker every few seconds); then the run's stats
   * (round reached, best, clears) and the retry prompt. Compact, high in the
   * arena, clear of the wreck.
   */
  private drawGameOverBanner(banner: Banner, alpha: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const red = '#FF3D52';
    const top = 62; const bottom = 198; const titleY = 126;
    const age = banner.age;
    const reveal = reducedMotion ? 1 : easeOutCubic(clamp01(age / 0.28));
    c.globalAlpha = alpha;
    this.plate(144, 400, 108, '16, 4, 8', alpha);
    const halfRule = 70 + 250 * reveal;
    this.rule(480 - halfRule, 480 + halfRule, top, red, alpha);
    this.rule(480 - halfRule, 480 + halfRule, bottom, red, alpha);
    c.fillStyle = red;
    for (const side of SIDES) for (const ry of [top, bottom]) this.diamond(480 + side * halfRule, ry, 3.5);

    // Title: glitch on entry (and a short flicker every ~3.2 s), then steady.
    const tracking = 14 + (1 - reveal) * 18;
    const cycle = age % 3.2;
    const glitch = reducedMotion ? 0 : Math.max(Math.pow(clamp01(1 - age / 0.5), 2), age > 1 && cycle > 3.05 ? 0.45 : 0);
    c.font = font(58, 700); c.letterSpacing = spacing(tracking);
    const halfW = (c.measureText(banner.title).width - tracking) / 2 + 6;
    // Crimson glow underlay (composition space is after the bloom).
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = alpha * 0.22; c.lineWidth = 12; c.lineJoin = 'round'; c.strokeStyle = '#FF2A44';
    c.strokeText(banner.title, 480 + tracking / 2, titleY);
    if (glitch > 0.01) {
      const split = 9 * glitch;
      c.globalAlpha = alpha * 0.6 * glitch;
      c.fillStyle = '#2FD6FF'; c.fillText(banner.title, 480 + tracking / 2 - split, titleY);
      c.fillStyle = '#FF1E3C'; c.fillText(banner.title, 480 + tracking / 2 + split, titleY + 1);
    }
    c.restore();
    c.globalAlpha = alpha;
    this.outlined(banner.title, 480, titleY, 58, 700, '#FF4A5C', tracking, 7);
    // Torn slices: two thin bands of the title knocked sideways while glitching.
    if (glitch > 0.3) {
      const seed = Math.floor(age * 22);
      for (let k = 0; k < 2; k++) {
        const band = titleY - 44 + hash(seed * 3.7 + k) * 40;
        const h = 3 + hash(seed * 5.3 + k) * 6;
        const shift = (hash(seed * 9.1 + k) - 0.5) * 34 * glitch;
        c.save();
        c.beginPath(); c.rect(480 - halfW - 30, band, 2 * halfW + 60, h); c.clip();
        c.fillStyle = 'rgba(16, 4, 8, 0.92)'; c.fillRect(480 - halfW - 30, band, 2 * halfW + 60, h);
        this.outlined(banner.title, 480 + shift, titleY, 58, 700, k === 0 ? '#FFB3BC' : '#FF4A5C', tracking, 0);
        c.restore();
      }
    }
    // Scanlines across the title: one batched fill of dark hairlines.
    c.fillStyle = 'rgba(10, 2, 6, 0.5)';
    c.beginPath();
    for (let ly = titleY - 44; ly < titleY + 4; ly += 3) c.rect(480 - halfW, ly, 2 * halfW, 1);
    c.fill();

    // Stats: round reached | best (gold on a new record) | clears this run.
    const statsAlpha = alpha * clamp01((age - 0.06) / 0.1);
    if (statsAlpha <= 0) return;
    c.globalAlpha = statsAlpha;
    const best = Math.max(this.best, banner.value);
    const stats = [
      ['ROUND', pad2(banner.value), '#F2FAFF', PALETTE.textMuted],
      [banner.flag ? 'NEW BEST' : 'BEST', pad2(best), banner.flag ? '#FFD27A' : '#F2FAFF', banner.flag ? PALETTE.warning : PALETTE.textMuted],
      ['CLEARS', String(banner.stat), '#F2FAFF', PALETTE.textMuted],
    ] as const;
    c.fillStyle = 'rgba(255, 61, 82, 0.45)';
    for (const side of SIDES) c.fillRect(480 + side * 78 - 0.5, 140, 1, 46);
    stats.forEach(([label, value, valueColor, labelColor], index) => {
      const x = 480 + (index - 1) * 156;
      this.outlined(label, x, 154, 11, 700, labelColor, 2.5, 0);
      this.outlined(value, x, 183, 27, 700, valueColor, 3, 4);
    });

    // Retry prompt under the lower rule.
    const promptAlpha = alpha * clamp01((age - 0.1) / 0.08);
    if (promptAlpha <= 0) return;
    const pulse = reducedMotion ? 1 : 0.74 + 0.26 * Math.sin(this.clock.time * 4);
    c.globalAlpha = promptAlpha * pulse;
    this.retryPrompt(480, 229);
  }

  /** "PRESS [R] TO RETRY", centred on x with its baseline at y. */
  private retryPrompt(cx: number, y: number): void {
    const c = this.ctx;
    c.save();
    c.font = font(15, 700); c.letterSpacing = spacing(3); c.textAlign = 'left';
    const w1 = c.measureText('PRESS').width; const w2 = c.measureText('TO RETRY').width;
    const cap = 28; const pad = 10;
    const x0 = cx - (w1 + pad + cap + pad + w2 - 3) / 2;
    this.outlined('PRESS', x0, y, 15, 700, '#FFE4DC', 3, 4);
    this.outlined('TO RETRY', x0 + w1 + pad + cap + pad, y, 15, 700, '#FFE4DC', 3, 4);
    const kx = x0 + w1 + pad - 1.5;
    c.beginPath(); c.roundRect(kx, y - 20, cap, cap, 4);
    c.fillStyle = 'rgba(255, 61, 82, 0.2)'; c.fill();
    c.strokeStyle = '#FF6A78'; c.lineWidth = 1.5; c.stroke();
    c.letterSpacing = '0px'; c.textAlign = 'center';
    text(c, BINDINGS.restart.label, kx + cap / 2, y, '#FFFFFF', 16, 700);
    c.restore();
  }

  /** Which footer tip fits the current moment, most urgent first. */
  private selectTip(game: Game): Tip {
    if (game.state === 'respawning') return RESPAWN_TIPS[Math.min(RESPAWN_TIPS.length - 1, game.lives)] ?? TIPS.moving;
    if (game.state === 'castle-destroyed') return this.fortressTipFor(game);
    if (game.playable && game.ship.stun > 0) return thrustAuthority(game.ship.stun) === 0 ? TIPS.shorted : TIPS.sputter;
    if (game.threats.phase.mode !== 'idle' || game.threats.blobs.length > 0) return TIPS.blob;
    const phase = reactorPhase(game.coreHealth);
    if (phase === 2) return TIPS.critical;
    if (game.threats.cannon.mode === 'locked') return TIPS.cannon;
    if (game.round >= CONFIG.gravity.fromRound) return TIPS.gravity;
    if (phase === 1) return TIPS.strained;
    if (game.round === 1 && game.coreHealth === CONFIG.castle.coreHealth) return TIPS.objective;
    return TIPS.moving;
  }

  /**
   * Between fortresses: what the next round adds, and the clears still needed
   * for an extra life (the banner already names the kill and the next round).
   */
  private fortressTipFor(game: Game): Tip {
    const next = game.round + 1;
    const interval = CONFIG.lives.clearInterval;
    const remaining = interval - (game.clears % interval);
    const earned = this.lifeGain > 0 || (this.banner?.kind === 'castle' && this.banner.flag);
    const capped = game.lives >= CONFIG.lives.maximum;
    const key = ((next * 8 + remaining) * 8 + game.lives) * 4 + (earned ? 1 : 0) + (capped ? 2 : 0);
    if (key !== this.fortressKey) {
      this.fortressKey = key;
      this.fortressTip = {
        head: `ROUND ${pad2(next)} · ${roundIntel(next)}`,
        detail: earned
          ? `Extra life banked · ${game.lives} ships ready`
          : capped
            ? `Fleet at maximum · ${game.lives} ships`
            : `${remaining} more ${remaining === 1 ? 'clear earns' : 'clears earn'} an extra life`,
        color: PALETTE.warning,
      };
    }
    return this.fortressTip;
  }

  /** Right-aligned two-line tip with an accent bar. Composition space. */
  private drawTip(tip: Tip): void {
    const c = this.ctx;
    c.save();
    c.fillStyle = tip.color; c.globalAlpha = 0.85;
    c.fillRect(941, 778, 2, 30);
    c.globalAlpha = 1;
    c.textAlign = 'right';
    c.letterSpacing = '0.5px';
    text(c, tip.head, 934, 789, tip.color, 12, 700);
    c.letterSpacing = '0px';
    text(c, tip.detail, 934, 805, PALETTE.textMuted, 12);
    c.restore();
  }

  /**
   * Game-over footer: the utility keys and a tip for the next run. The retry
   * prompt lives in the GAME OVER banner; it drops to the footer centre only
   * if that banner is not up.
   */
  private drawGameOverFooter(muted: boolean, reducedMotion: boolean): void {
    const c = this.ctx;
    c.save();
    c.textAlign = 'left';
    const lead = `${BINDINGS.hint.label} controls · `;
    text(c, lead, 16, 797, PALETTE.textMuted, 13);
    this.accentedText(`${BINDINGS.mute.label} sound ${muted ? 'off' : 'on'}`, 16 + c.measureText(lead).width, 797, Math.pow(this.muteAccent / CONFIG.feedback.statusAccent, 3), PALETTE.textMuted, 13);
    if (this.banner?.kind !== 'over') {
      c.globalAlpha = reducedMotion ? 1 : 0.74 + 0.26 * Math.sin(this.clock.time * 4);
      this.retryPrompt(400, 799);
      c.globalAlpha = 1;
    }
    c.restore();
    this.drawTip(TIPS.nextRun);
  }

  /** Top HUD bar, footer (controls hint, contextual tip) and side panels. Composition space, drawn last. */
  drawHud(game: Game, input: Input, muted: boolean, reducedMotion: boolean): void {
    const c = this.ctx;
    // With side panels up, they own core, lives and boost; the top bar keeps the round.
    if (this.layout.side >= PANEL_MIN) this.drawTopCentre(game, reducedMotion);
    else this.drawTopBar(game, reducedMotion);

    // Footer.
    const over = game.state === 'game-over' || (game.lives === 0 && !game.playable);
    if (over) this.drawGameOverFooter(muted, reducedMotion);
    else {
      if (this.hintOpacity > 0) {
        c.save(); c.globalAlpha = this.hintOpacity;
        this.drawHintMonitor(game, input, reducedMotion);
        HINT_SLOTS.forEach((slot, group) => this.hintGroup(slot, input, game.playable, reducedMotion, group));
        c.restore();
      }
      if (this.hintOpacity < 1) {
        // Utility keys take over the left of the footer once the controls hint has faded.
        c.save(); c.globalAlpha = 1 - this.hintOpacity; c.textAlign = 'left';
        const lead = `${BINDINGS.hint.label} controls · ${BINDINGS.restart.label} restart · `;
        text(c, lead, 16, 797, PALETTE.textMuted, 13);
        const x = 16 + c.measureText(lead).width;
        this.accentedText(`${BINDINGS.mute.label} sound ${muted ? 'off' : 'on'}`, x, 797, Math.pow(this.muteAccent / CONFIG.feedback.statusAccent, 3), PALETTE.textMuted, 13);
        c.restore();
      }
      this.drawTip(this.selectTip(game));
    }
    c.textAlign = 'left';
    this.drawPanels(game, reducedMotion);
    c.textAlign = 'left';
  }

  /**
   * Widescreen top bar, a clean centrepiece: the reactor phase (left of the
   * round brackets), ROUND, and the best round (right). Core integrity, lives
   * and boost are shown big in the side panels instead.
   */
  private drawTopCentre(game: Game, reducedMotion: boolean): void {
    const c = this.ctx;
    c.save();
    c.textAlign = 'center';
    c.letterSpacing = spacing(2);
    this.accentedText(`ROUND ${pad2(game.round)}`, 481, 31.5, Math.pow(this.roundAccent / CONFIG.feedback.roundAccent, 3), '#F2FAFF', 20, 700);
    // Reactor phase tag, the one authoritative phase cue (hidden between fortresses).
    if (game.castleAlive) {
      const phase = reactorPhase(game.coreHealth);
      const label = PHASE_TAGS[phase] ?? '';
      const color = phase === 2 ? C_CRIT : phase === 1 ? C_WARN : C_CYAN;
      c.font = font(12, 700); c.letterSpacing = spacing(2);
      const tw = Math.round(c.measureText(label).width + 18);
      const right = 396; const left = right - tw;
      c.globalAlpha = phase === 2 && !reducedMotion ? 0.8 + 0.2 * Math.sin(this.clock.time * 10) : 1;
      c.fillStyle = this.rgba(color, phase === 2 ? 0.26 : phase === 1 ? 0.16 : 0.1); c.fillRect(left, 14, tw, 21);
      c.strokeStyle = this.rgba(color, phase === 0 ? 0.6 : 0.9); c.lineWidth = 1; c.strokeRect(left + 0.5, 14.5, tw - 1, 20);
      c.fillStyle = phase === 2 ? '#FFF0E8' : this.rgba(color, 1);
      c.fillText(label, left + tw / 2 + 1, 29);
      c.globalAlpha = 1;
      c.textAlign = 'right'; c.letterSpacing = spacing(2);
      text(c, 'REACTOR', left - 10, 29, PALETTE.textMuted, 11, 600);
    }
    // Best round: gold while this run is setting a new record.
    const best = Math.max(this.best, game.round);
    const record = this.bestAtReset > 0 && game.round > this.bestAtReset;
    c.textAlign = 'left'; c.letterSpacing = spacing(2);
    text(c, 'BEST', 566, 29, PALETTE.textMuted, 11, 600);
    const bx = 566 + c.measureText('BEST').width + 10;
    c.letterSpacing = spacing(1);
    text(c, pad2(best), bx, 30, record ? '#FFD27A' : PALETTE.text, 16, 700);
    c.letterSpacing = '0px';
    c.restore();
  }

  /** Narrow-viewport top bar (no side panels): core pips, phase tag, round and best, boost, lives. */
  private drawTopBar(game: Game, reducedMotion: boolean): void {
    const c = this.ctx;
    const phase = reactorPhase(game.coreHealth);
    c.textAlign = 'left';
    text(c, 'CORE', 16, 31, PALETTE.textMuted, 14, 600);
    for (let cell = 0; cell < CONFIG.castle.coreHealth; cell++) {
      const cx = 68 + cell * 18;
      const cy = 18;
      const cw = 13;
      const ch = 14;
      // Dark recessed base frame for every pip so depleted cells never render solid white.
      c.fillStyle = 'rgba(255, 255, 255, 0.06)';
      c.fillRect(cx, cy, cw, ch);
      if (cell < game.coreHealth) {
        c.fillStyle = phase === 2 ? '#FF553D' : PALETTE.hostile;
        c.fillRect(cx, cy, cw, ch);
        c.fillStyle = 'rgba(255, 240, 212, 0.35)';
        c.fillRect(cx, cy, cw, 2);
        c.strokeStyle = phase === 2 ? PALETTE.warning : PALETTE.hostile;
        c.lineWidth = 1;
        c.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
      } else if (game.coreHealth > 0 && cell < Math.ceil(this.shownHealth)) {
        // Translucent amber-crimson chip-damage lag drain (never drawn when coreHealth <= 0).
        const frac = Math.max(0, Math.min(1, this.shownHealth - cell));
        c.fillStyle = 'rgba(255, 110, 75, 0.55)';
        c.fillRect(cx + 1, cy + 1, Math.round((cw - 2) * frac), ch - 2);
        c.strokeStyle = 'rgba(255, 140, 95, 0.45)';
        c.lineWidth = 1;
        c.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
      } else {
        c.strokeStyle = 'rgba(152, 166, 183, 0.3)';
        c.lineWidth = 1;
        c.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
      }
    }
    this.accentedText(`${game.coreHealth}/${CONFIG.castle.coreHealth}`, 222, 31, Math.pow(this.coreAccent / CONFIG.feedback.coreHit, 3), PALETTE.text, 15, 600);
    if (phase > 0 && game.castleAlive) {
      const critical = phase === 2;
      const pulse = critical && !reducedMotion ? 0.82 + 0.18 * Math.sin(this.clock.time * 10) : 1;
      const label = critical ? 'CRITICAL' : 'STRAINED';
      c.save(); c.globalAlpha = pulse;
      c.fillStyle = critical ? 'rgba(255, 70, 50, 0.24)' : 'rgba(255, 165, 70, 0.16)';
      c.strokeStyle = critical ? '#FF6B4A' : PALETTE.warning;
      c.lineWidth = 1;
      c.beginPath(); c.roundRect(264, 16, 78, 19, 3); c.fill(); c.stroke();
      c.textAlign = 'center';
      text(c, label, 303, 29.5, critical ? '#FFF0D6' : PALETTE.warning, 11, 700);
      c.restore();
    }

    c.textAlign = 'center';
    this.accentedText(`ROUND ${pad2(game.round)}`, 480, 29, Math.pow(this.roundAccent / CONFIG.feedback.roundAccent, 3), PALETTE.text, 15, 700);
    if (this.best > 0) text(c, `BEST ${pad2(Math.max(this.best, game.round))}`, 480, 43, PALETTE.textMuted, 11, 600);

    this.drawBoostGauge(game);

    this.drawLives(game, 862, 26, reducedMotion);
  }

  /**
   * Lives you actually have, as filled ship icons left-anchored at x: a
   * gained life pops in at the end of the row, a lost one flares red and
   * fades out where it stood. Nothing stands in for missing capacity.
   */
  private drawLives(game: Game, x: number, y: number, reducedMotion: boolean, labelled = true, step = 18, scale = 1): void {
    const c = this.ctx;
    if (labelled) { c.textAlign = 'right'; text(c, 'LIVES', x - 18, y + 5, PALETTE.textMuted, 14, 600); }
    c.textAlign = 'left';
    const losing = this.lostLife >= game.lives && this.lifeLoss > 0;
    if (game.lives <= 0 && !losing) {
      c.letterSpacing = '1.5px';
      text(c, 'NONE', x - 6, y + 4, 'rgba(255, 122, 102, 0.75)', 11 * scale, 700);
      c.letterSpacing = '0px';
      return;
    }
    for (let i = 0; i < CONFIG.lives.maximum; i++) {
      const alive = i < game.lives;
      const lost = !alive && i === this.lostLife && this.lifeLoss > 0;
      if (!alive && !lost) continue;
      const earned = alive && i === this.earnedLife && this.lifeGain > 0;
      c.save(); c.translate(x + i * step, y); c.rotate(-Math.PI / 2); c.scale(scale, scale);
      if (earned && !reducedMotion) {
        const pop = 1 + CONFIG.feedback.lifeScale * Math.sin(Math.PI * this.lifeGain / CONFIG.feedback.lifeGain);
        c.scale(pop, pop);
      }
      const fade = lost ? this.lifeLoss / CONFIG.feedback.lifeLoss : 1;
      if (lost && !reducedMotion) { const burst = 1 + 0.5 * (1 - fade); c.scale(burst, burst); }
      c.beginPath(); c.moveTo(6, 0); c.lineTo(-6, -4.5); c.lineTo(-3, 0); c.lineTo(-6, 4.5); c.closePath();
      c.globalAlpha *= fade;
      if (!lost) { c.fillStyle = earned ? 'rgba(102, 227, 255, 0.35)' : 'rgba(236, 252, 255, 0.16)'; c.fill(); }
      stroke(c, earned ? PALETTE.playerAccent : lost ? PALETTE.hostile : PALETTE.player, CONFIG.feedback.secondaryStroke, false);
      c.restore();
    }
  }

  // ------------------------------------------------------------ side panels

  /** Interned `rgba()` strings for the panel colours (alpha in 1/100 steps). */
  private rgba(rgb: RGB, alpha: number): string {
    const a = Math.round(Math.max(0, Math.min(1, alpha)) * 100);
    const key = ((rgb[0] * 256 + rgb[1]) * 256 + rgb[2]) * 128 + a;
    let value = this.colors.get(key);
    if (value === undefined) {
      if (this.colors.size > 2048) this.colors.clear();
      value = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a / 100})`;
      this.colors.set(key, value);
    }
    return value;
  }

  /** The arena frame accent at the world's current temperature (and a lighter variant for titles). */
  private updateTint(): void {
    const heat = Math.max(0, Math.min(2, arenaTone.heat));
    const lower = Math.min(1, Math.floor(heat)); const f = heat - lower;
    const a = FRAME_RGB[lower]!; const b = FRAME_RGB[lower + 1]!;
    for (let k = 0; k < 3; k++) {
      const value = Math.round(a[k]! + (b[k]! - a[k]!) * f);
      this.tint[k] = value;
      this.tintLight[k] = Math.round(value + (255 - value) * 0.5);
    }
  }

  /**
   * Widescreen side panels: a REACTOR console left of the arena and a
   * THREATS / PILOT console right of it, built from the HUD's own type and
   * rules and tinted with the arena's phase look. Composition space; covers
   * only the screen outside the arena.
   *
   * Each side renders into an opaque device-pixel strip that is re-rendered
   * at PANEL_REFRESH (a console readout rate) or at once when any discrete
   * state it shows changes, and is otherwise blitted 1:1: the panels are
   * text-heavy, and text is the costliest thing a software canvas draws.
   */
  private drawPanels(game: Game, reducedMotion: boolean): void {
    const side = this.layout.side;
    if (side < 1) return;
    this.updateTint();
    const screen = this.screen;
    const base = screen.getTransform();
    const leftW = Math.round(base.e);
    const rightX = Math.round(base.e + CONFIG.arena.width * base.a);
    const rightW = screen.canvas.width - rightX;
    if (typeof document === 'undefined' || base.b !== 0 || base.c !== 0 || base.a <= 0 || leftW <= 0 || rightW <= 0) {
      for (const dir of SIDES) this.renderPanelSide(game, reducedMotion, dir);
      return;
    }
    const height = screen.canvas.height;
    let cache = this.panelCache;
    if (!cache) {
      const left = document.createElement('canvas'); const right = document.createElement('canvas');
      const lc = left.getContext('2d', { alpha: false }); const rc = right.getContext('2d', { alpha: false });
      if (!lc || !rc) { for (const dir of SIDES) this.renderPanelSide(game, reducedMotion, dir); return; }
      cache = this.panelCache = { left, right, lc, rc, key: new Float64Array(6), time: -Infinity, sig: 0 };
    }
    const key = cache.key;
    const resized = key[0] !== base.a || key[1] !== base.d || key[2] !== base.e || key[3] !== side || key[4] !== screen.canvas.width || key[5] !== height;
    const sig = this.panelSignature(game);
    if (resized || sig !== cache.sig || Math.abs(this.clock.time - cache.time) >= PANEL_REFRESH) {
      if (resized) {
        cache.left.width = leftW; cache.left.height = height;
        cache.right.width = rightW; cache.right.height = height;
        key[0] = base.a; key[1] = base.d; key[2] = base.e; key[3] = side; key[4] = screen.canvas.width; key[5] = height;
      }
      for (const dir of SIDES) {
        const strip = dir < 0 ? cache.lc : cache.rc;
        strip.setTransform(1, 0, 0, 1, 0, 0);
        strip.globalAlpha = 1; strip.globalCompositeOperation = 'source-over';
        strip.fillStyle = PALETTE.background; strip.fillRect(0, 0, strip.canvas.width, strip.canvas.height);
        strip.setTransform(base.a, 0, 0, base.d, base.e - (dir < 0 ? 0 : rightX), base.f);
        this.ctx = strip;
        try { this.renderPanelSide(game, reducedMotion, dir); } finally { this.ctx = screen; }
      }
      cache.sig = sig; cache.time = this.clock.time;
    }
    screen.save();
    screen.setTransform(1, 0, 0, 1, 0, 0);
    screen.globalAlpha = 1; screen.globalCompositeOperation = 'source-over';
    screen.drawImage(cache.left, 0, 0);
    screen.drawImage(cache.right, rightX, 0);
    screen.restore();
  }

  /** A hash of every discrete state the panels show, so a change re-renders them at once. */
  private panelSignature(game: Game): number {
    let h = 17;
    const add = (value: number): void => { h = (Math.imul(h, 31) + (value | 0)) | 0; };
    add(game.coreHealth); add(game.lives); add(game.round); add(game.clears);
    add(STATES.indexOf(game.state)); add(game.reverseWarned ? 1 : 0); add(game.playable ? 1 : 0);
    const threats = game.threats;
    const cannon = threats.cannon; const launcher = threats.phase;
    add(CANNON_MODES.indexOf(cannon.mode)); add(cannon.pattern); add(cannon.burstRemaining);
    add(LAUNCHER_MODES.indexOf(launcher.mode)); add(launcher.cooldown > 0 ? 1 : 0); add(launcher.grace > 0 ? 1 : 0);
    for (const spark of threats.sparks) add(spark.mode === 'pursuing' ? 2 : 1);
    let orbs = 0; for (const orb of threats.orbs) if (!orb.absorbed) orbs++;
    let blobs = 0; for (const blob of threats.blobs) if (!Number.isFinite(blob.killedAt)) blobs++;
    add(threats.sparks.length); add(orbs); add(blobs);
    for (const ring of game.rings) {
      add(ring.speed >= 0 ? 1 : 2); add(REBUILD_STATES.indexOf(ring.rebuild));
      for (const segment of ring.segments) add(segment.hp);
    }
    add(game.ship.stun > 0 ? (thrustAuthority(game.ship.stun) === 0 ? 2 : 1) : 0);
    // Every number the panels print, at its printed precision.
    add(countdownKey(game.ship.boostCooldown)); add(countdownKey(game.reverseTimer));
    add(countdownKey(CONFIG.cannon.charge - CONFIG.cannon.lockedDuration - cannon.elapsed));
    add(countdownKey(CONFIG.cannon.charge - cannon.elapsed)); add(countdownKey(cannon.remaining));
    add(countdownKey(CONFIG.phaseBlob.warning - launcher.elapsed)); add(Math.round(launcher.charge * 100));
    add(Math.round(this.shownHealth * 10)); add(this.coreAccent > 0 ? 1 : 0);
    add(this.best); add(this.lifeGain > 0 ? 1 : 0); add(this.lifeLoss > 0 ? 1 : 0);
    add(arenaTone.heat * 50); add(arenaTone.gravity * 20);
    return h;
  }

  /** One side's frame continuation, console title and panel (dir -1 left, 1 right). */
  private renderPanelSide(game: Game, reducedMotion: boolean, dir: -1 | 1): void {
    const side = this.layout.side;
    const c = this.ctx;
    const tint = this.tint;
    const W = CONFIG.arena.width; const top = CONFIG.arena.hud; const bottom = top + CONFIG.arena.height;
    c.save();
    c.textBaseline = 'alphabetic';
    // The HUD and footer rules run on across the panel and fade toward the
    // screen edge; a rail with ticks at the core's height frames the arena side.
    const x0 = dir < 0 ? 0 : W; const x1 = x0 + dir * side;
    const fade = c.createLinearGradient(x0, 0, x1, 0);
    fade.addColorStop(0, this.rgba(tint, 0.34)); fade.addColorStop(1, this.rgba(tint, 0.04));
    c.fillStyle = fade;
    c.fillRect(Math.min(x0, x1), top, side, 1);
    c.fillRect(Math.min(x0, x1), bottom - 1, side, 1);
    const rail = x0 + dir * 2.5;
    c.fillStyle = this.rgba(tint, 0.16);
    c.fillRect(rail - 0.5, top + 4, 1, bottom - top - 8);
    c.fillStyle = this.rgba(tint, 0.5);
    const coreY = top + CONFIG.castle.y;
    c.fillRect(rail - 0.5, coreY - 14, 1, 28);
    c.fillRect(Math.min(rail, rail + dir * 6), coreY - 0.5, 6, 1);
    for (const quarter of QUARTERS) c.fillRect(Math.min(rail, rail + dir * 3), top + CONFIG.arena.height * quarter - 0.5, 3, 1);
    if (side >= PANEL_MIN) {
      const w = side - 12;
      const full = side >= PANEL_FULL;
      // Console titles sit in the HUD band above each panel.
      c.letterSpacing = spacing(2.5); c.font = font(12, 700);
      c.fillStyle = this.rgba(tint, 0.85);
      if (dir < 0) {
        this.diamond(-side + 12, 26.5, 3);
        c.fillStyle = this.rgba(this.tintLight, 0.92);
        c.textAlign = 'left'; c.fillText('FORTRESS', -side + 22, 31);
        c.letterSpacing = '0px';
        if (full) this.drawReactorPanel(game, -side + 6, w, reducedMotion);
        else this.drawReactorCompact(game, -side + 6, w, reducedMotion);
      } else {
        this.diamond(W + side - 12, 26.5, 3);
        c.fillStyle = this.rgba(this.tintLight, 0.92);
        c.textAlign = 'right'; c.fillText(full ? 'PILOT · THREATS' : 'PILOT', W + side - 20, 31);
        c.letterSpacing = '0px'; c.textAlign = 'left';
        if (full) this.drawThreatPanel(game, W + 6, w, reducedMotion);
        else this.drawThreatCompact(game, W + 6, w, reducedMotion);
      }
    }
    c.letterSpacing = '0px';
    c.restore();
  }

  /** A panel card: faint tinted plate, hairline border, corner brackets, title and title rule with an optional status tag. */
  private card(x: number, y: number, w: number, h: number, title: string, tag = '', tagColor: RGB = C_MUTED, tagLive = 1): void {
    const c = this.ctx;
    const tint = this.tint;
    // Plate, hairline border and corner brackets, all as plain rect fills
    // (Skia's fast rect path; stroked outlines cost several times more).
    c.fillStyle = this.rgba(tint, 0.045); c.fillRect(x, y, w, h);
    c.fillStyle = this.rgba(tint, 0.14);
    c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1); c.fillRect(x, y + 1, 1, h - 2); c.fillRect(x + w - 1, y + 1, 1, h - 2);
    c.fillStyle = this.rgba(tint, 0.55);
    const arm = 7; const t = 1.5;
    c.fillRect(x - 0.75, y - 0.75, arm, t); c.fillRect(x - 0.75, y - 0.75, t, arm);
    c.fillRect(x + w - arm + 0.75, y - 0.75, arm, t); c.fillRect(x + w - 0.75, y - 0.75, t, arm);
    c.fillRect(x - 0.75, y + h - 0.75, arm, t); c.fillRect(x - 0.75, y + h - arm + 0.75, t, arm);
    c.fillRect(x + w - arm + 0.75, y + h - 0.75, arm, t); c.fillRect(x + w - 0.75, y + h - arm + 0.75, t, arm);
    c.fillStyle = this.rgba(tint, 0.85); this.diamond(x + 10, y + 15, 2.75);
    c.textAlign = 'left'; c.letterSpacing = spacing(1.25); c.font = font(12, 700);
    c.fillStyle = this.rgba(this.tintLight, 0.96); c.fillText(title, x + 18, y + 19.5);
    const start = x + 18 + c.measureText(title).width + 4;
    let end = x + w - 8;
    c.letterSpacing = spacing(0.5); c.font = font(11, 700);
    const tw = tag ? Math.round(c.measureText(tag).width + 9) : 0;
    // A tag that would collide with the title is dropped (narrow panels).
    if (tag && end - tw - 4 >= start) {
      const tx = end - tw;
      c.globalAlpha = tagLive;
      c.fillStyle = this.rgba(tagColor, 0.14); c.fillRect(tx, y + 7, tw, 17);
      c.strokeStyle = this.rgba(tagColor, 0.7); c.lineWidth = 1; c.strokeRect(tx + 0.5, y + 7.5, tw - 1, 16);
      c.fillStyle = this.rgba(tagColor, 1); c.textAlign = 'center'; c.fillText(tag, tx + tw / 2 + 0.25, y + 19.5);
      c.globalAlpha = 1; c.textAlign = 'left';
      end = tx - 6;
    }
    if (end - start > 6) { c.fillStyle = this.rgba(tint, 0.24); c.fillRect(start, y + 15, end - start, 1); }
    c.letterSpacing = '0px';
  }

  /** Label left (11, muted) and value right on one baseline. */
  private row(x: number, w: number, y: number, label: string, value: string, valueColor: string, valueSize = 13): void {
    const c = this.ctx;
    c.letterSpacing = spacing(1);
    c.textAlign = 'left'; text(c, label, x, y, PALETTE.textMuted, 11, 600);
    c.letterSpacing = spacing(0.5);
    c.textAlign = 'right'; text(c, value, x + w, y, valueColor, valueSize, 700);
    c.letterSpacing = '0px'; c.textAlign = 'left';
  }

  /** A meter: recessed track, fill, optional tick marks (fractions). */
  private meter(x: number, y: number, w: number, h: number, fill: number, color: RGB, alpha = 0.85, ticks: readonly number[] = NO_TICKS): void {
    const c = this.ctx;
    c.fillStyle = 'rgba(255, 255, 255, 0.06)'; c.fillRect(x, y, w, h);
    const fw = Math.round(w * clamp01(fill));
    if (fw > 0) { c.fillStyle = this.rgba(color, alpha); c.fillRect(x, y, fw, h); }
    if (ticks.length) {
      c.fillStyle = 'rgba(8, 11, 18, 0.9)';
      for (const t of ticks) c.fillRect(Math.round(x + w * t) - 0.75, y, 1.5, h);
    }
  }

  /** Hatched track for a system that is offline (a cached pattern, one rect fill). */
  private offlineMeter(x: number, y: number, w: number, h: number, color: RGB): void {
    const c = this.ctx;
    c.fillStyle = 'rgba(255, 255, 255, 0.03)'; c.fillRect(x, y, w, h);
    const hatch = this.hatch();
    if (!hatch) return;
    c.save();
    c.globalAlpha *= color === C_MUTED ? 0.5 : 0.75;
    c.fillStyle = hatch; c.fillRect(x, y, w, h);
    c.restore();
  }

  private hatchPattern: CanvasPattern | null | undefined;
  /** A 6-unit diagonal hatch tile in muted slate, built once. */
  private hatch(): CanvasPattern | null {
    if (this.hatchPattern !== undefined) return this.hatchPattern;
    const tile = document.createElement('canvas'); tile.width = 6; tile.height = 6;
    const t = tile.getContext('2d');
    if (!t) { this.hatchPattern = null; return null; }
    t.strokeStyle = 'rgba(152, 166, 183, 0.6)'; t.lineWidth = 1.5;
    t.beginPath(); t.moveTo(-1, 7); t.lineTo(7, -1); t.moveTo(-1, 1); t.lineTo(1, -1); t.moveTo(5, 7); t.lineTo(7, 5); t.stroke();
    this.hatchPattern = this.ctx.createPattern(tile, 'repeat');
    return this.hatchPattern;
  }

  /**
   * Card tops for a column: fixed heights stacked from PANEL_TOP with an even
   * gap (at most CARD_GAP_MAX) so the column fills its height calmly.
   */
  private stack(heights: readonly number[]): number[] {
    const tops = this.tops; tops.length = 0;
    let used = 0; for (const h of heights) used += h;
    const gap = heights.length > 1 ? Math.max(CARD_GAP, Math.min(CARD_GAP_MAX, (PANEL_BOTTOM - PANEL_TOP - used) / (heights.length - 1))) : 0;
    let y = PANEL_TOP;
    for (const h of heights) { tops.push(y); y += h + gap; }
    return tops;
  }

  // ---- FORTRESS (left): core, shields, gravity

  /** Core integrity: the big value, the cells with chip-damage lag, and the phase thresholds beneath. */
  private coreReadout(game: Game, cx: number, cw: number, y0: number, valueSize: number, cellH: number, thresholds: boolean): void {
    const c = this.ctx;
    const alive = game.castleAlive;
    const phase = reactorPhase(game.coreHealth);
    const value = String(game.coreHealth);
    c.textAlign = 'left'; c.letterSpacing = spacing(1);
    this.accentedText(value, cx - 1, y0, Math.pow(this.coreAccent / CONFIG.feedback.coreHit, 3), alive ? '#F4FAFF' : 'rgba(255, 214, 130, 0.9)', valueSize, 700);
    const vw = c.measureText(value).width;
    text(c, `/${CONFIG.castle.coreHealth}`, cx + vw + 2, y0, PALETTE.textMuted, Math.round(valueSize * 0.5), 700);
    if (cw >= 110) {
      c.textAlign = 'right'; c.letterSpacing = spacing(1.5);
      text(c, 'INTEGRITY', cx + cw, y0 - 1, PALETTE.textMuted, 11, 600);
    }
    c.letterSpacing = '0px'; c.textAlign = 'left';
    const cells = CONFIG.castle.coreHealth; const gap = cw >= 110 ? 3 : 2;
    const cellW = (cw - gap * (cells - 1)) / cells;
    const py = y0 + Math.round(valueSize * 0.3);
    for (let i = 0; i < cells; i++) {
      const px = cx + i * (cellW + gap);
      c.fillStyle = 'rgba(255, 255, 255, 0.05)'; c.fillRect(px, py, cellW, cellH);
      if (i < game.coreHealth) {
        c.fillStyle = phase === 2 ? '#FF553D' : PALETTE.hostile; c.fillRect(px, py, cellW, cellH);
        c.fillStyle = 'rgba(255, 240, 212, 0.4)'; c.fillRect(px, py, cellW, 2);
      } else if (game.coreHealth > 0 && i < Math.ceil(this.shownHealth)) {
        // Chip-damage lag drain (never drawn once the core is gone).
        c.fillStyle = 'rgba(255, 110, 75, 0.5)'; c.fillRect(px, py + 1, cellW * clamp01(this.shownHealth - i), cellH - 2);
      } else {
        c.strokeStyle = 'rgba(152, 166, 183, 0.3)'; c.lineWidth = 1; c.strokeRect(px + 0.5, py + 0.5, cellW - 1, cellH - 1);
      }
    }
    if (!thresholds) return;
    // Phase thresholds under the cells: strained at 5, critical at 2.
    const [strained = 5, critical = 2] = CONFIG.castle.phaseThresholds;
    c.letterSpacing = spacing(1); c.textAlign = 'center';
    for (const [at, label, color, level] of [[critical, 'CRIT', C_CRIT, 2], [strained, 'STRAIN', C_WARN, 1]] as const) {
      const tx = cx + at * (cellW + gap) - gap / 2;
      const lit = alive && phase >= level;
      c.fillStyle = this.rgba(color, lit ? 0.95 : 0.45);
      c.fillRect(tx - 0.5, py + cellH + 2, 1, 6);
      text(c, label, tx + 0.5, py + cellH + 21, this.rgba(color, lit ? 1 : 0.55), 11, 700);
    }
    c.letterSpacing = '0px'; c.textAlign = 'left';
  }

  private drawReactorPanel(game: Game, x: number, w: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const alive = game.castleAlive;
    const phase = reactorPhase(game.coreHealth);
    const cx = x + 10; const cw = w - 20;
    const pulse = reducedMotion ? 1 : 0.82 + 0.18 * Math.sin(this.clock.time * 10);
    const R = Math.max(30, Math.min(66, cw / 2 - 4));
    const coreH = HEAD + 96 + 2 * R + 10;
    const shieldsH = HEAD + 124;
    const gravityH = HEAD + 62;
    const tops = this.stack([coreH, shieldsH, gravityH]);

    // CORE: the big integrity readout and cells, then the live schematic.
    let y = tops[0] ?? PANEL_TOP;
    this.card(x, y, w, coreH, 'CORE');
    this.coreReadout(game, cx, cw, y + HEAD + 34, 36, 18, true);
    this.drawSchematic(game, cx + cw / 2, y + HEAD + 96 + R, R, reducedMotion);

    // SHIELDS: per-ring integrity and spin direction, then the reversal countdown.
    y = tops[1] ?? y;
    let intact = 0; let total = 0;
    for (const ring of game.rings) for (const segment of ring.segments) { total++; if (segment.hp > 0) intact++; }
    this.card(x, y, w, shieldsH, 'SHIELDS', `${intact}/${total}`, alive && intact > 0 ? C_TEXT : C_MUTED);
    let ry = y + HEAD + 20;
    game.rings.forEach((ring, index) => {
      const color = RING_RGB[index] ?? C_TEXT;
      c.letterSpacing = spacing(1);
      text(c, RING_TAGS[index] ?? '', cx, ry, this.rgba(color, 1), 11, 700);
      c.letterSpacing = '0px';
      const x0 = cx + 32; const x1 = cx + cw - 36;
      const pitch = (x1 - x0) / ring.segments.length;
      let count = 0;
      ring.segments.forEach((segment, k) => {
        const px = x0 + k * pitch; const pw = pitch - 1.5;
        if (segment.hp >= CONFIG.castle.segmentHealth) { c.fillStyle = this.rgba(color, 0.92); c.fillRect(px, ry - 10, pw, 11); count++; }
        else if (segment.hp > 0) {
          // Cracked: half a cell.
          count++;
          c.fillStyle = this.rgba(color, 0.22); c.fillRect(px, ry - 10, pw, 11);
          c.fillStyle = this.rgba(color, 0.92); c.fillRect(px, ry - 4, pw, 5);
        } else {
          const rebuilding = ring.rebuild !== 'solid' && alive && !reducedMotion ? 0.25 + 0.25 * Math.sin(this.clock.time * 12) : 0.22;
          c.strokeStyle = this.rgba(ring.rebuild === 'pending' && alive ? C_WARN : color, rebuilding); c.lineWidth = 1;
          c.strokeRect(px + 0.5, ry - 9.5, pw - 1, 10);
        }
      });
      c.textAlign = 'right';
      text(c, String(count), cx + cw - 14, ry, count > 0 ? PALETTE.text : PALETTE.textMuted, 13, 700);
      c.textAlign = 'left';
      this.spinGlyph(cx + cw - 4, ry - 4.5, ring.speed, color);
      ry += 25;
    });
    // Reversal: armed in the critical phase from round 2.
    const armed = alive && game.round >= CONFIG.castle.reverseFromRound && phase === 2;
    const ry2 = y + HEAD + 102;
    const warned = armed && game.reverseWarned;
    const remaining = Math.max(0, game.reverseTimer);
    const status = !armed
      ? (!alive ? 'OFFLINE' : game.round < CONFIG.castle.reverseFromRound ? `ROUND ${pad2(CONFIG.castle.reverseFromRound)}+` : 'AT CRITICAL')
      : `${warned ? 'FLIP' : 'IN'} ${countdown(remaining)}`;
    this.row(cx, cw, ry2, 'REVERSE', status, armed ? this.rgba(C_LIME, warned ? pulse : 0.9) : PALETTE.textMuted, armed ? 13 : 11);
    if (armed) this.meter(cx, ry2 + 6, cw, 5, 1 - remaining / CONFIG.castle.reverseInterval, C_LIME, warned ? 0.4 + 0.6 * pulse : 0.6, [1 - CONFIG.castle.reverseWarning / CONFIG.castle.reverseInterval]);
    else this.offlineMeter(cx, ry2 + 6, cw, 5, C_MUTED);

    // GRAVITY: online from round 2; the pull rises with the reactor phase.
    y = tops[2] ?? y;
    const online = game.round >= CONFIG.gravity.fromRound && alive;
    this.card(x, y, w, gravityH, 'GRAVITY', online ? 'ONLINE' : 'OFFLINE', online ? C_FIELD : C_MUTED);
    const strengths = CONFIG.gravity.phaseStrength;
    const strength = strengths[phase] ?? 0;
    const max = strengths[strengths.length - 1] ?? 1;
    const gy = y + HEAD + 20;
    if (online) {
      this.row(cx, cw, gy, 'WELL PULL', `${strength}`, this.rgba(C_FIELD, 1), 14);
      this.meter(cx, gy + 6, cw, 5, (strength / max) * arenaTone.gravity, C_FIELD, 0.8, [strengths[0] / max, (strengths[1] ?? 0) / max]);
    } else {
      this.row(cx, cw, gy, 'WELL PULL', '—', PALETTE.textMuted, 14);
      this.offlineMeter(cx, gy + 6, cw, 5, C_MUTED);
    }
    text(c, online ? 'RISES AS CORE FALLS' : alive ? `ONLINE FROM ROUND ${pad2(CONFIG.gravity.fromRound)}` : 'FORTRESS DOWN', cx, gy + 32, PALETTE.textMuted, 11, 600);
  }

  /** A small circular arrow showing a ring's spin (clockwise on screen for positive speed). */
  private spinGlyph(x: number, y: number, speed: number, color: RGB): void {
    const c = this.ctx;
    const dir = speed >= 0 ? 1 : -1;
    const r = 4.5;
    const a0 = -Math.PI * 0.9; const a1 = a0 + dir * Math.PI * 1.35;
    c.strokeStyle = this.rgba(color, 0.95); c.lineWidth = 1.4;
    c.beginPath(); c.arc(x, y, r, a0, a1, dir < 0); c.stroke();
    const hx = x + Math.cos(a1) * r; const hy = y + Math.sin(a1) * r;
    const tx = -Math.sin(a1) * dir; const ty = Math.cos(a1) * dir;
    c.fillStyle = this.rgba(color, 0.95);
    c.beginPath(); c.moveTo(hx + tx * 3.4, hy + ty * 3.4); c.lineTo(hx - ty * 2.6, hy + tx * 2.6); c.lineTo(hx + ty * 2.6, hy - tx * 2.6); c.closePath(); c.fill();
  }

  /**
   * Live mini schematic of the castle: the three rings turning at their real
   * angles with every segment's state, the core, and the cannon's bearing
   * (with its aim line while it charges or is locked). Core integrity is
   * shown once, by the cells above it.
   */
  private drawSchematic(game: Game, x: number, y: number, R: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const tint = this.tint;
    const alive = game.castleAlive;
    const phase = reactorPhase(game.coreHealth);
    // Bezel: hairline circle, 12 ticks, faint crosshair.
    c.strokeStyle = this.rgba(tint, 0.2); c.lineWidth = 1;
    c.beginPath(); c.arc(x, y, R, 0, TAU); c.stroke();
    c.strokeStyle = this.rgba(tint, 0.08);
    c.beginPath(); c.moveTo(x - R + 6, y); c.lineTo(x + R - 6, y); c.moveTo(x, y - R + 6); c.lineTo(x, y + R - 6); c.stroke();
    c.strokeStyle = this.rgba(tint, 0.45);
    c.beginPath();
    for (let k = 0; k < 12; k++) {
      const a = k * TAU / 12; const inner = k % 3 === 0 ? R - 6 : R - 3;
      c.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner); c.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
    }
    c.stroke();
    const scale = (R - 9) / (CONFIG.castle.ringRadii[0] + CONFIG.castle.thickness / 2);
    const sector = TAU / CONFIG.castle.sectors; const gap = 0.06;
    const width = Math.max(2.5, CONFIG.castle.thickness * scale);
    game.rings.forEach((ring, index) => {
      const color = RING_RGB[index] ?? C_TEXT;
      const rr = ring.radius * scale;
      for (let pass = 0; pass < 3; pass++) {
        c.beginPath();
        let any = false;
        ring.segments.forEach((segment, k) => {
          const state = segment.hp >= CONFIG.castle.segmentHealth ? 0 : segment.hp > 0 ? 1 : 2;
          if (state !== pass) return;
          const a0 = ring.angle + k * sector + gap; const a1 = ring.angle + (k + 1) * sector - gap;
          c.moveTo(x + Math.cos(a0) * rr, y + Math.sin(a0) * rr); c.arc(x, y, rr, a0, a1);
          any = true;
        });
        if (!any) continue;
        if (pass === 0) { c.strokeStyle = this.rgba(color, 0.95); c.lineWidth = width; }
        else if (pass === 1) { c.strokeStyle = this.rgba(color, 0.42); c.lineWidth = width * 0.6; }
        else {
          const rebuilding = ring.rebuild !== 'solid' && alive;
          c.strokeStyle = this.rgba(ring.rebuild === 'pending' ? C_WARN : color, rebuilding && !reducedMotion ? 0.2 + 0.2 * Math.sin(this.clock.time * 12) : 0.14);
          c.lineWidth = 1;
        }
        c.stroke();
      }
    });
    // Core.
    const coreR = Math.max(5, CONFIG.castle.coreRadius * scale * 0.85);
    const coreColor = !alive ? C_GOLD : phase === 2 ? C_CRIT : C_HOSTILE;
    c.fillStyle = this.rgba(coreColor, 0.16);
    c.beginPath(); c.arc(x, y, coreR * 2, 0, TAU); c.fill();
    c.fillStyle = this.rgba(coreColor, alive ? 0.9 : 0.35);
    c.beginPath(); c.arc(x, y, coreR, 0, TAU); c.fill();
    if (!alive) return;
    // Cannon bearing, and its aim line while it charges or is locked.
    const cannon = game.threats.cannon;
    const ca = cannon.angle; const ux = Math.cos(ca); const uy = Math.sin(ca);
    const loaded = cannon.mode === 'charging' || cannon.mode === 'locked';
    const aimColor = cannon.mode === 'locked' ? C_CRIT : C_WARN;
    const base = coreR + 2;
    c.strokeStyle = loaded ? this.rgba(aimColor, 0.95) : this.rgba(C_HOSTILE, 0.8); c.lineWidth = 2;
    c.beginPath(); c.moveTo(x + ux * base, y + uy * base); c.lineTo(x + ux * (base + 6), y + uy * (base + 6)); c.stroke();
    if (loaded) {
      const spread = cannon.pattern === 2 ? [0, -CONFIG.cannon.spreadAngle, CONFIG.cannon.spreadAngle] : [0];
      c.strokeStyle = this.rgba(aimColor, cannon.mode === 'locked' ? 0.85 : 0.45); c.lineWidth = 1;
      c.setLineDash(AIM_DASH);
      c.beginPath();
      for (const offset of spread) {
        const a = ca + offset;
        c.moveTo(x + Math.cos(a) * (base + 7), y + Math.sin(a) * (base + 7)); c.lineTo(x + Math.cos(a) * (R - 2), y + Math.sin(a) * (R - 2));
      }
      c.stroke();
      c.setLineDash(NO_DASH);
    }
  }

  // ---- PILOT · THREATS (right)

  /** PILOT: lives (big ship icons), boost readiness and the clears toward the next extra life. */
  private drawPilotCard(game: Game, x: number, y: number, w: number, h: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const cx = x + 10; const cw = w - 20;
    this.card(x, y, w, h, 'PILOT');
    const y0 = y + HEAD;
    // Lives.
    c.letterSpacing = spacing(1); c.textAlign = 'left';
    text(c, 'LIVES', cx, y0 + 22, PALETTE.textMuted, 11, 600);
    c.letterSpacing = '0px';
    const step = Math.min(21, (cw - 74) / Math.max(1, CONFIG.lives.maximum - 1));
    this.drawLives(game, cx + 67, y0 + 17, reducedMotion, false, step, 1.35);
    // Boost.
    const destroyed = game.lives <= 0 || game.state === 'respawning' || game.state === 'game-over';
    const standby = game.state === 'castle-destroyed';
    const stunned = game.playable && game.ship.stun > 0;
    const ready = game.ship.boostCooldown <= 0 && !stunned;
    const charge = clamp01(1 - game.ship.boostCooldown / CONFIG.boost.cooldown);
    const status = destroyed ? 'OFFLINE' : standby ? 'STANDBY' : stunned ? (thrustAuthority(game.ship.stun) === 0 ? 'SHORTED' : 'SPUTTER') : ready ? 'READY' : countdown(game.ship.boostCooldown);
    const by = y0 + 52;
    this.row(cx, cw, by, `BOOST · ${BINDINGS.boost.label}`, status, destroyed ? '#FF9A82' : stunned ? PALETTE.warning : ready && !standby ? PALETTE.playerAccent : PALETTE.text, 15);
    if (destroyed || standby) this.offlineMeter(cx, by + 6, cw, 9, destroyed ? C_HOSTILE : C_CYAN);
    else {
      this.meter(cx, by + 6, cw, 9, charge, stunned ? C_WARN : C_CYAN, ready ? 1 : 0.5);
      if (ready) { c.fillStyle = 'rgba(255, 255, 255, 0.45)'; c.fillRect(cx, by + 6, cw, 2); }
    }
    // Clears toward the next extra life.
    const ny = y0 + 92;
    const interval = CONFIG.lives.clearInterval;
    const progress = game.clears % interval;
    const capped = game.lives >= CONFIG.lives.maximum;
    const left = interval - progress;
    this.row(cx, cw, ny, 'NEXT LIFE', capped ? 'AT MAX' : `${left} CLEAR${left === 1 ? '' : 'S'}`, capped ? PALETTE.textMuted : PALETTE.text, 13);
    const sw = (cw - 4 * (interval - 1)) / interval;
    for (let k = 0; k < interval; k++) {
      const sx = cx + k * (sw + 4);
      if (capped) { this.offlineMeter(sx, ny + 6, sw, 6, C_MUTED); continue; }
      c.fillStyle = k < progress ? this.rgba(C_CYAN, 0.9) : 'rgba(255, 255, 255, 0.07)';
      c.fillRect(sx, ny + 6, sw, 6);
    }
  }

  private drawThreatPanel(game: Game, x: number, w: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const alive = game.castleAlive;
    const threats = game.threats;
    const cx = x + 10; const cw = w - 20;
    const pulse = reducedMotion ? 1 : 0.82 + 0.18 * Math.sin(this.clock.time * 10);
    let hunting = 0; let docked = 0;
    for (const spark of threats.sparks) { if (spark.mode === 'pursuing') hunting++; else docked++; }
    let orbs = 0; for (const orb of threats.orbs) if (!orb.absorbed) orbs++;
    let blobs = 0; for (const blob of threats.blobs) if (!Number.isFinite(blob.killedAt)) blobs++;
    const launcher = threats.phase;
    const launching = alive && launcher.mode !== 'idle';

    const pilotH = HEAD + 112;
    const hostilesH = HEAD + 126;
    const cannonH = HEAD + 86;
    const launcherH = HEAD + 62;
    const tops = this.stack([pilotH, hostilesH, cannonH, launcherH]);
    this.drawPilotCard(game, x, tops[0] ?? PANEL_TOP, w, pilotH, reducedMotion);

    // HOSTILES: live counts with one pip per unit.
    let y = tops[1] ?? PANEL_TOP;
    this.card(x, y, w, hostilesH, 'HOSTILES');
    const rows = [
      [0, 'SPARKS', hunting, C_HOSTILE, hunting > 0 ? (docked ? `HUNTING · ${docked} DOCKED` : 'HUNTING YOU') : docked > 0 ? `${docked} DOCKED ON RINGS` : 'NONE'],
      [1, 'ORBS', orbs, C_CRIT, orbs > 0 ? 'IN FLIGHT' : 'NONE IN FLIGHT'],
      [2, 'BLOBS', blobs, C_PHASE, blobs > 0 ? 'HOMING · PIERCING' : launching ? 'LAUNCH IMMINENT' : 'NONE'],
    ] as const;
    rows.forEach(([glyph, label, count, color, detail], index) => {
      const ry = y + HEAD + 22 + index * 40;
      const lit = count > 0 || (glyph === 2 && launching);
      this.threatGlyph(cx + 5, ry - 5, glyph, color, lit ? 1 : 0.35, 1.3);
      c.letterSpacing = spacing(1);
      text(c, label, cx + 17, ry, lit ? PALETTE.text : PALETTE.textMuted, 12, 700);
      c.letterSpacing = '0px';
      c.textAlign = 'right';
      text(c, String(count), cx + cw, ry + 4, lit ? this.rgba(color, 1) : PALETTE.textMuted, 22, 700);
      c.textAlign = 'left';
      for (let p = 0; p < Math.min(5, count); p++) { c.fillStyle = this.rgba(color, 0.85); c.fillRect(cx + cw - 27 - p * 8, ry - 9, 5, 5); }
      text(c, detail, cx + 17, ry + 16, lit ? PALETTE.textMuted : 'rgba(152, 166, 183, 0.7)', 11, 600);
    });

    // CANNON: state, its countdown, the timing bar with the lock point, the pattern it fires.
    y = tops[2] ?? y;
    {
      const cannon = threats.cannon;
      const loaded = cannon.mode === 'charging' || cannon.mode === 'locked';
      const pattern = loaded ? cannon.pattern : Math.min(reactorPhase(game.coreHealth), game.round - 1);
      this.card(x, y, w, cannonH, 'CANNON', alive ? PATTERN_NAMES[pattern] ?? '' : '', pattern > 0 ? C_HOSTILE : C_MUTED);
      const y0 = y + HEAD;
      const lockAt = CONFIG.cannon.charge - CONFIG.cannon.lockedDuration;
      let state = 'OFFLINE'; let color: RGB = C_MUTED; let fill = 0; let detail = 'FORTRESS DOWN';
      let label = 'AIM'; let value = '—'; let ticks: readonly number[] = NO_TICKS;
      if (alive && !game.playable) {
        state = 'STANDBY'; detail = 'AWAITING A TARGET';
      } else if (alive) {
        if (cannon.mode === 'tracking') {
          state = 'TRACKING'; color = C_TEXT; detail = 'SWEEPING FOR YOU';
          value = game.round >= CONFIG.cannon.leadFromRound ? 'LEADS YOU' : 'DIRECT';
        } else if (cannon.mode === 'charging') {
          state = 'CHARGING'; color = C_WARN; fill = cannon.elapsed / CONFIG.cannon.charge; ticks = [lockAt / CONFIG.cannon.charge];
          label = 'LOCK IN'; value = countdown(lockAt - cannon.elapsed); detail = 'COUNTER-SHOT IT ×2';
        } else if (cannon.mode === 'locked') {
          state = 'LOCKED'; color = C_CRIT; fill = cannon.elapsed / CONFIG.cannon.charge; ticks = [lockAt / CONFIG.cannon.charge];
          label = 'FIRE IN'; value = countdown(CONFIG.cannon.charge - cannon.elapsed); detail = 'SIDESTEP THE LINE';
        } else {
          state = 'RECOVERY'; color = C_CYAN; fill = cannon.remaining / CONFIG.cannon.recovery;
          label = 'READY IN'; value = countdown(cannon.remaining); detail = cannon.burstRemaining > 0 ? 'BURST FOLLOW-UP' : 'YOUR OPENING';
        }
      }
      c.letterSpacing = spacing(2);
      text(c, state, cx, y0 + 23, this.rgba(color, state === 'LOCKED' ? pulse : 1), 17, 700);
      c.letterSpacing = '0px';
      this.row(cx, cw, y0 + 45, label, value, value === '—' ? PALETTE.textMuted : color === C_TEXT ? PALETTE.text : this.rgba(color, 1), 14);
      if (!alive || state === 'STANDBY') this.offlineMeter(cx, y0 + 52, cw, 8, C_MUTED);
      else if (state === 'TRACKING') {
        // A scanning block sweeps the idle track.
        this.meter(cx, y0 + 52, cw, 8, 0, C_TEXT);
        const sweep = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(this.clock.time * 2.4);
        c.fillStyle = 'rgba(220, 229, 239, 0.3)'; c.fillRect(cx + (cw - 16) * sweep, y0 + 52, 16, 8);
      } else this.meter(cx, y0 + 52, cw, 8, fill, color, 0.85, ticks);
      text(c, detail, cx, y0 + 78, PALETTE.textMuted, 11, 600);
    }

    // LAUNCHER: the phase-blob launch countdown, or its anti-camp meter.
    y = tops[3] ?? y;
    {
      const charging = launcher.mode === 'charging'; const locked = launcher.mode === 'locked';
      const cooling = launcher.cooldown > 0 || launcher.grace > 0;
      const tag = !alive ? 'OFFLINE' : locked ? 'LOCKED' : charging ? 'CHARGING' : !game.playable ? 'STANDBY' : launcher.grace > 0 ? 'GRACE' : cooling ? 'COOLING' : 'ARMED';
      this.card(x, y, w, launcherH, 'LAUNCHER', tag, !alive || !game.playable ? C_MUTED : launching ? C_PHASE : cooling ? C_MUTED : C_FIELD, locked ? pulse : 1);
      const ly = y + HEAD + 20;
      if (launching) {
        const warning = CONFIG.phaseBlob.warning;
        this.row(cx, cw, ly, 'BLOB LAUNCH', countdown(warning - launcher.elapsed), this.rgba(C_PHASE, locked ? pulse : 1), 14);
        this.meter(cx, ly + 6, cw, 6, launcher.elapsed / warning, C_PHASE, 0.9, [(warning - CONFIG.phaseBlob.lockedDuration) / warning]);
        text(c, locked ? 'LOCKED · BOOST CLEAR' : 'TRACKING YOU', cx, ly + 32, PALETTE.textMuted, 11, 600);
      } else {
        const charge = alive ? launcher.charge : 0;
        this.row(cx, cw, ly, 'CAMP METER', `${Math.round(charge * 100)}%`, charge > 0.6 ? this.rgba(C_PHASE, 1) : PALETTE.text, 14);
        if (alive) this.meter(cx, ly + 6, cw, 6, charge, C_PHASE, 0.45 + 0.45 * charge, [0.25, 0.5, 0.75]);
        else this.offlineMeter(cx, ly + 6, cw, 6, C_MUTED);
        text(c, alive ? 'CAMPING FILLS IT' : 'FORTRESS DOWN', cx, ly + 32, PALETTE.textMuted, 11, 600);
      }
    }
  }

  // ---- Compact panels (narrower sides): the essentials only, still authoritative for core, lives and boost.

  private drawReactorCompact(game: Game, x: number, w: number, reducedMotion: boolean): void {
    const alive = game.castleAlive;
    const phase = reactorPhase(game.coreHealth);
    const cx = x + 10; const cw = w - 20;
    const R = cw >= 80 ? Math.min(58, cw / 2 - 2) : 0;
    const coreH = HEAD + 50 + (R > 0 ? 2 * R + 12 : 0);
    let y = PANEL_TOP;
    this.card(x, y, w, coreH, 'CORE');
    this.coreReadout(game, cx, cw, y + HEAD + 24, 24, 12, false);
    if (R > 0) this.drawSchematic(game, cx + cw / 2, y + HEAD + 50 + R, R, reducedMotion);
    y += coreH + CARD_GAP;
    const online = game.round >= CONFIG.gravity.fromRound && alive;
    this.card(x, y, w, HEAD + 32, 'GRAVITY');
    const strengths = CONFIG.gravity.phaseStrength;
    const max = strengths[strengths.length - 1] ?? 1;
    const strength = strengths[phase] ?? 0;
    this.row(cx, cw, y + HEAD + 18, 'PULL', online ? `${strength}` : 'OFF', online ? this.rgba(C_FIELD, 1) : PALETTE.textMuted, 13);
    if (online) this.meter(cx, y + HEAD + 24, cw, 5, (strength / max) * arenaTone.gravity, C_FIELD, 0.8);
    else this.offlineMeter(cx, y + HEAD + 24, cw, 5, C_MUTED);
  }

  private drawThreatCompact(game: Game, x: number, w: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const alive = game.castleAlive;
    const threats = game.threats;
    const cx = x + 10; const cw = w - 20;
    let y = PANEL_TOP;
    // PILOT: lives and boost.
    const pilotH = HEAD + 64;
    this.card(x, y, w, pilotH, 'PILOT');
    this.drawLives(game, cx + 7, y + HEAD + 15, reducedMotion, false, Math.min(18, (cw - 14) / Math.max(1, CONFIG.lives.maximum - 1)), 1.15);
    const destroyed = game.lives <= 0 || game.state === 'respawning' || game.state === 'game-over';
    const ready = game.ship.boostCooldown <= 0 && game.playable && game.ship.stun <= 0;
    this.row(cx, cw, y + HEAD + 46, 'BOOST', destroyed ? 'OFF' : !game.playable ? 'WAIT' : ready ? 'READY' : countdown(game.ship.boostCooldown), ready ? PALETTE.playerAccent : PALETTE.textMuted, 13);
    if (game.playable) this.meter(cx, y + HEAD + 52, cw, 6, clamp01(1 - game.ship.boostCooldown / CONFIG.boost.cooldown), C_CYAN, ready ? 1 : 0.5);
    else this.offlineMeter(cx, y + HEAD + 52, cw, 6, destroyed ? C_HOSTILE : C_CYAN);
    y += pilotH + CARD_GAP;
    // THREATS: counts.
    let hunting = 0; for (const spark of threats.sparks) if (spark.mode === 'pursuing') hunting++;
    let orbs = 0; for (const orb of threats.orbs) if (!orb.absorbed) orbs++;
    let blobs = 0; for (const blob of threats.blobs) if (!Number.isFinite(blob.killedAt)) blobs++;
    const h = HEAD + 3 * 24;
    this.card(x, y, w, h, 'THREATS');
    const labelled = cw >= 84;
    const rows = [[0, 'SPARKS', hunting, C_HOSTILE], [1, 'ORBS', orbs, C_CRIT], [2, 'BLOBS', blobs, C_PHASE]] as const;
    rows.forEach(([glyph, label, count, color], index) => {
      const ry = y + HEAD + 18 + index * 24;
      this.threatGlyph(cx + 5, ry - 5, glyph, color, count > 0 ? 1 : 0.35, 1.15);
      if (labelled) { c.letterSpacing = spacing(1); text(c, label, cx + 16, ry, count > 0 ? PALETTE.text : PALETTE.textMuted, 11, 700); c.letterSpacing = '0px'; }
      c.textAlign = 'right'; text(c, String(count), cx + cw, ry + 2, count > 0 ? this.rgba(color, 1) : PALETTE.textMuted, 16, 700); c.textAlign = 'left';
    });
    y += h + CARD_GAP;
    // CANNON: state.
    const cannon = threats.cannon;
    const state = !alive ? 'OFFLINE' : !game.playable ? 'STANDBY' : cannon.mode.toUpperCase();
    const color = state === 'LOCKED' ? C_CRIT : state === 'CHARGING' ? C_WARN : state === 'RECOVERY' ? C_CYAN : state === 'TRACKING' ? C_TEXT : C_MUTED;
    this.card(x, y, w, HEAD + 30, 'CANNON');
    c.letterSpacing = spacing(1); text(c, state, cx, y + HEAD + 16, this.rgba(color, 1), 12, 700); c.letterSpacing = '0px';
    const fill = cannon.mode === 'recovery' ? cannon.remaining / CONFIG.cannon.recovery : cannon.mode === 'tracking' ? 0 : cannon.elapsed / CONFIG.cannon.charge;
    if (alive && game.playable) this.meter(cx, y + HEAD + 22, cw, 5, fill, color, 0.85);
    else this.offlineMeter(cx, y + HEAD + 22, cw, 5, C_MUTED);
  }

  /** Threat-class glyphs echoing the arena silhouettes: spark hexagon, orb, warbly blob. */
  private threatGlyph(x: number, y: number, kind: number, color: RGB, alpha: number, scale = 1): void {
    const c = this.ctx;
    c.strokeStyle = this.rgba(color, alpha); c.fillStyle = this.rgba(color, alpha * 0.35); c.lineWidth = 1.4;
    c.beginPath();
    if (kind === 0) {
      for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + Math.PI / 6; const px = x + Math.cos(a) * 4.2 * scale; const py = y + Math.sin(a) * 4.2 * scale; if (k === 0) c.moveTo(px, py); else c.lineTo(px, py); }
      c.closePath();
    } else if (kind === 1) {
      c.arc(x, y, 3.4 * scale, 0, TAU);
    } else {
      for (let k = 0; k <= 12; k++) { const a = k * TAU / 12; const r = (4.4 + 0.8 * Math.sin(a * 3)) * scale; const px = x + Math.cos(a) * r; const py = y + Math.sin(a) * r; if (k === 0) c.moveTo(px, py); else c.lineTo(px, py); }
      c.closePath();
    }
    c.fill(); c.stroke();
  }

  /** V BOOST readiness gauge; an explicit OFFLINE/STANDBY state when the ship cannot act. */
  private drawBoostGauge(game: Game): void {
    const c = this.ctx;
    const bx = 648; const by = 16; const bw = 82; const bh = 17;
    const label = `${BINDINGS.boost.label} BOOST`;
    const destroyed = game.lives <= 0 || game.state === 'respawning' || game.state === 'game-over';
    c.save();
    c.textAlign = 'left';
    if (destroyed || game.state === 'castle-destroyed') {
      // Offline (ship lost) or standby (between fortresses): dimmed, hatched, labelled.
      text(c, label, 584, 30, PALETTE.textMuted, 11, 700);
      c.globalAlpha = 0.7;
      c.fillStyle = 'rgba(255, 255, 255, 0.04)';
      c.fillRect(bx, by, bw, bh);
      c.save();
      c.beginPath(); c.rect(bx + 1, by + 1, bw - 2, bh - 2); c.clip();
      c.strokeStyle = destroyed ? 'rgba(255, 120, 95, 0.22)' : 'rgba(102, 227, 255, 0.2)'; c.lineWidth = 2;
      c.beginPath();
      for (let x = bx - bh; x < bx + bw; x += 7) { c.moveTo(x, by + bh); c.lineTo(x + bh, by); }
      c.stroke();
      c.restore();
      c.strokeStyle = destroyed ? 'rgba(255, 120, 95, 0.5)' : 'rgba(102, 227, 255, 0.4)'; c.lineWidth = 1;
      c.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      c.globalAlpha = 1;
      c.textAlign = 'center'; c.letterSpacing = '1.5px';
      c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = INK; c.font = font(11, 700);
      const status = destroyed ? 'OFFLINE' : 'STANDBY';
      c.strokeText(status, bx + bw / 2 + 0.75, by + 12.5);
      text(c, status, bx + bw / 2 + 0.75, by + 12.5, destroyed ? '#FF9A82' : '#9FEFFF', 11, 700);
      c.letterSpacing = '0px';
      c.restore();
      return;
    }
    const stunned = game.playable && game.ship.stun > 0;
    const ready = game.ship.boostCooldown <= 0 && !stunned;
    const charge = Math.max(0, Math.min(1, 1 - game.ship.boostCooldown / CONFIG.boost.cooldown));
    text(c, label, 584, 30, ready ? PALETTE.playerAccent : stunned ? PALETTE.warning : PALETTE.textMuted, 11, 700);
    c.fillStyle = 'rgba(255, 255, 255, 0.06)';
    c.fillRect(bx, by, bw, bh);
    if (charge > 0) {
      const fillW = Math.round((bw - 2) * charge);
      c.fillStyle = stunned ? 'rgba(255, 197, 106, 0.55)' : ready ? PALETTE.playerAccent : 'rgba(102, 227, 255, 0.42)';
      c.fillRect(bx + 1, by + 1, fillW, bh - 2);
      if (ready) {
        c.fillStyle = 'rgba(255, 255, 255, 0.45)';
        c.fillRect(bx + 1, by + 1, fillW, 2);
      }
    }
    c.strokeStyle = ready ? PALETTE.playerAccent : stunned ? PALETTE.warning : 'rgba(152, 166, 183, 0.35)';
    c.lineWidth = 1;
    c.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    c.restore();
  }

  private demoActive(action: Action, reducedMotion: boolean): boolean {
    if (reducedMotion) return false;
    const interval = CONFIG.feedback.demoInterval;
    if (action === 'left') return this.hintAge < interval / 2;
    if (action === 'right') return this.hintAge >= interval / 2 && this.hintAge < interval;
    if (action === 'thrust') return this.hintAge >= interval && this.hintAge < interval * 2;
    if (action === 'brake') return this.hintAge >= interval * 2 && this.hintAge < interval * 3;
    if (action === 'boost') return this.hintAge >= interval * 3 && this.hintAge < interval * 4;
    if (action === 'fire') return this.hintAge >= interval * 4 && this.hintAge < interval * 5;
    return false;
  }

  /** Which demo or held control the footer monitor should show (-1: idle). */
  private monitorGroup(game: Game, input: Input, reducedMotion: boolean): number {
    if (!game.playable) return -1;
    for (let group = 0; group < HINT_SLOTS.length; group++) {
      const slot = HINT_SLOTS[group]!;
      if (slot.actions.some((action) => input.isHeld(action))) return group;
    }
    for (let group = 0; group < HINT_SLOTS.length; group++) {
      const slot = HINT_SLOTS[group]!;
      if (slot.actions.some((action) => !this.keys.get(action)?.actual && this.demoActive(action, reducedMotion))) return group;
    }
    return -1;
  }

  /**
   * The demo monitor: a fixed bracketed viewport at the far left of the footer
   * where a little ship acts out the control being demonstrated (or held), so
   * the glyph never moves between key groups or crowds a keycap.
   */
  private drawHintMonitor(game: Game, input: Input, reducedMotion: boolean): void {
    const c = this.ctx;
    const { x, y, size } = HINT_MONITOR;
    const group = this.monitorGroup(game, input, reducedMotion);
    this.monitorActive = group;
    c.save();
    c.fillStyle = 'rgba(102, 227, 255, 0.05)'; c.fillRect(x, y, size, size);
    c.strokeStyle = group >= 0 ? 'rgba(102, 227, 255, 0.7)' : 'rgba(152, 166, 183, 0.45)'; c.lineWidth = 1.5;
    const arm = 6;
    c.beginPath();
    c.moveTo(x, y + arm); c.lineTo(x, y); c.lineTo(x + arm, y);
    c.moveTo(x + size - arm, y); c.lineTo(x + size, y); c.lineTo(x + size, y + arm);
    c.moveTo(x, y + size - arm); c.lineTo(x, y + size); c.lineTo(x + arm, y + size);
    c.moveTo(x + size - arm, y + size); c.lineTo(x + size, y + size); c.lineTo(x + size, y + size - arm);
    c.stroke();
    c.beginPath(); c.rect(x + 1, y + 1, size - 2, size - 2); c.clip();
    const demoTime = group >= 0 ? this.hintAge - group * CONFIG.feedback.demoInterval : 0;
    const held = group >= 0 && (HINT_SLOTS[group]?.actions.some((action) => input.isHeld(action)) ?? false);
    const time = held ? this.clock.time : demoTime;
    c.translate(x + size / 2, y + size / 2 + 3); c.rotate(-Math.PI / 2);
    if (group === 0) {
      const turn = held ? (input.isHeld('left') ? -0.6 : 0.6) : Math.sin(time * 8) * 0.8;
      c.rotate(turn);
    }
    const color = group >= 0 ? PALETTE.playerAccent : PALETTE.textMuted;
    c.beginPath(); c.moveTo(8, 0); c.lineTo(-5, -5.5); c.lineTo(-2, 0); c.lineTo(-5, 5.5); c.closePath();
    stroke(c, color, CONFIG.feedback.secondaryStroke, false);
    if (group === 1) {
      c.beginPath(); c.moveTo(-4, -2.5); c.lineTo(-11, 0); c.lineTo(-4, 2.5); stroke(c, PALETTE.playerAccent, CONFIG.feedback.secondaryStroke, false);
    } else if (group === 2) {
      c.beginPath(); c.moveTo(2, -4.5); c.lineTo(8, -9); c.moveTo(2, 4.5); c.lineTo(8, 9); stroke(c, PALETTE.text, CONFIG.feedback.secondaryStroke, false);
    } else if (group === 3) {
      c.beginPath(); c.moveTo(-4, -3.5); c.lineTo(-15, 0); c.lineTo(-4, 3.5); stroke(c, PALETTE.playerAccent, CONFIG.feedback.silhouetteStroke, false);
    } else if (group === 4) {
      const distance = 10 + (time * 20) % 6;
      c.beginPath(); c.moveTo(distance, 0); c.lineTo(distance + 3, 0); stroke(c, PALETTE.playerShot, CONFIG.feedback.secondaryStroke, false);
    }
    c.restore();
  }

  /** One footer control group in its fixed slot: keycaps, then the label. */
  private hintGroup(slot: HintSlot, input: Input, playable: boolean, reducedMotion: boolean, group: number): void {
    const c = this.ctx;
    const { x, actions, label } = slot;
    actions.forEach((action, index) => {
      const level = playable ? (input.isHeld(action) ? 1 : Math.pow(this.keys.get(action)?.level ?? 0, 3)) : 0;
      const y = 779 + (reducedMotion ? 0 : CONFIG.feedback.keyTravel * level);
      c.beginPath(); c.roundRect(x + index * 32, y, 26, 26, 4);
      c.fillStyle = PALETTE.keyFill; c.fill();
      stroke(c, PALETTE.textMuted, CONFIG.feedback.secondaryStroke, false);
      c.save(); c.globalAlpha *= level * 0.18; c.fillStyle = PALETTE.playerAccent; c.fill(); c.restore();
      c.save(); c.globalAlpha *= level; stroke(c, PALETTE.playerAccent, CONFIG.feedback.secondaryStroke, false); c.restore();
      c.textAlign = 'center'; this.accentedText(BINDINGS[action].label, x + index * 32 + 13, y + 19, level);
    });
    c.textAlign = 'left';
    const active = this.monitorActive === group;
    text(c, label, x + actions.length * 32 + 6, 797, active ? PALETTE.playerAccent : PALETTE.text, 14);
  }
}
