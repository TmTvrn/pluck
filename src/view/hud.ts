// Text and status chrome: the top HUD (core pips with chip-damage lag, reactor
// state badge, round and best round, boost gauge with offline/standby states,
// lives with gain/loss accents), the footer (controls hint with keycaps and
// demo animation, a contextual tip that follows the fight, the retry prompt on
// game over), four distinct banner treatments (round start, reactor phase,
// castle destroyed, game over), punchy floating damage numbers, and the
// persisted best-round record.
import { ACTIONS, BINDINGS, CONFIG, PALETTE } from '../config';
import type { Action } from '../config';
import { reactorPhase, thrustAuthority } from '../game';
import type { Game, GameEvent } from '../game';
import type { Input } from '../input';
import { font, SIDES, stroke, text } from './common';
import type { ViewClock, ViewLayout } from './common';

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
}
type FloatKind = 'hit' | 'counter' | 'tag';
interface FloatText { text: string; x: number; y: number; fill: string; edge: string; size: number; kind: FloatKind; age: number; lifetime: number; }
interface Tip { head: string; detail: string; color: string; }

const PHASE_NAMES = ['', 'REACTOR STRAINED', 'REACTOR CRITICAL'];
const BEST_KEY = 'star-castle-best-round';
// Floating labels are hard-capped; at the cap the oldest one is replaced.
const MAX_FLOATS = 24;
const INK = 'rgba(8, 11, 18, 0.92)';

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
  fortress: { head: 'FORTRESS DOWN · NEXT ROUND INBOUND', detail: 'The next castle spins faster', color: PALETTE.warning },
  shorted: { head: 'THRUSTERS SHORTED · SHOTS ½ SPEED', detail: 'Ring contact zaps you · drift clear', color: PALETTE.warning },
  sputter: { head: 'THRUSTERS SPUTTERING · SHOTS ½ SPEED', detail: 'Ring contact zaps you · drift clear', color: PALETTE.warning },
} satisfies Record<string, Tip>;
const RESPAWN_TIPS: Tip[] = Array.from({ length: CONFIG.lives.maximum + 1 }, (_, lives) => ({
  head: 'HULL BREACHED · RESPAWNING',
  detail: `${lives} ${lives === 1 ? 'ship' : 'ships'} left in reserve`,
  color: '#FF9A82',
}));

function loadBest(): number {
  try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
}
function clamp01(t: number): number { return t < 0 ? 0 : t > 1 ? 1 : t; }
function easeOutCubic(t: number): number { const u = 1 - t; return 1 - u * u * u; }
function easeOutBack(t: number): number { const u = t - 1; return 1 + 2.70158 * u * u * u + 1.70158 * u * u; }
function pad2(value: number): string { return String(value).padStart(2, '0'); }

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

  constructor(private readonly ctx: CanvasRenderingContext2D, private readonly clock: ViewClock, readonly layout: ViewLayout) {}

  syncForQA(game: Game, clearBanner: boolean): void {
    this.shownHealth = game.coreHealth;
    this.chipDelay = 0;
    if (clearBanner) this.banner = undefined;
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
  private showBanner(kind: BannerKind, title: string, subtitle: string, value: number, lifetime: number = CONFIG.feedback.banner, flag = false): void {
    this.banner = { kind, title, subtitle, age: 0, lifetime, value, flag };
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
      // Damage numbers sit just off the core along the shot's line, coloured by severity.
      const jitter = (Math.random() - 0.5) * 16;
      const dx = event.x - CONFIG.castle.x; const dy = event.y - CONFIG.castle.y;
      const d = Math.hypot(dx, dy) || 1;
      const out = CONFIG.castle.coreRadius + 26;
      const health = game ? game.coreHealth : CONFIG.castle.coreHealth;
      const severity = health <= 0 ? 2 : reactorPhase(health);
      const edge = event.counter ? '#FFB020' : severity === 2 ? '#FF4A32' : severity === 1 ? '#FF7A3D' : '#FFA24A';
      this.floatText({
        text: `-${event.damage}`, x: CONFIG.castle.x + (dx / d) * out + jitter, y: CONFIG.castle.y + (dy / d) * out - 6,
        fill: event.counter ? '#FFF6D2' : '#FFF0DE', edge, size: event.counter ? 38 : health <= 0 ? 34 : 28,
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
      const record = event.round > this.best;
      this.recordBest(event.round);
      this.showBanner('over', 'GAME OVER', '', event.round, CONFIG.transitions.gameOver, record);
    } else if (event.type === 'death') {
      this.lostLife = event.lifeIndex; this.lifeLoss = CONFIG.feedback.lifeLoss;
    } else if (event.type === 'castle-kill') {
      this.shownHealth = 0; this.chipDelay = 0;
      // Do not overwrite the Game Over banner on a posthumous core kill.
      if (!game || game.lives > 0) {
        const next = (game?.round ?? 0) + 1;
        this.showBanner('castle', 'CASTLE DESTROYED', `NEXT FORTRESS INBOUND · ROUND ${pad2(next)}`, next, CONFIG.transitions.castle);
      }
    } else if (event.type === 'life-gain') {
      this.earnedLife = event.index; this.lifeGain = CONFIG.feedback.lifeGain;
      if (this.banner?.kind === 'castle') {
        this.banner.flag = true;
        this.banner.subtitle = `EXTRA LIFE EARNED · ROUND ${pad2(this.banner.value)} INBOUND`;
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
    pose.pop = float.kind === 'tag'
      ? 1.3 - 0.3 * easeOutBack(clamp01(float.age / 0.16))
      : 1.85 - 0.85 * easeOutBack(clamp01(float.age / 0.15));
    pose.rise = (float.kind === 'tag' ? 8 : 30) * easeOutCubic(clamp01((float.age - 0.1) / (float.lifetime - 0.1)));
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
    this.outlined(banner.title, 480, y + 1, 22, 700, critical ? '#FFE3DA' : '#FFF1CF', 5, 0);
    this.outlined(banner.subtitle, 480, y + 15, 10, 700, accent, 2.5, 0);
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
    const subAlpha = alpha * clamp01((banner.age - 0.04) / 0.12);
    if (subAlpha > 0) {
      c.globalAlpha = subAlpha;
      this.outlined(banner.subtitle, 480, y + 23, 12, 700, banner.flag ? PALETTE.playerAccent : '#FFE6B0', 3, 3.5);
    }
  }

  /** Game over: crimson plate, heavy title, round reached and best in two columns. */
  private drawGameOverBanner(banner: Banner, alpha: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const red = '#FF5A4A';
    const y = 146;
    const reveal = reducedMotion ? 1 : easeOutCubic(clamp01(banner.age / 0.24));
    c.globalAlpha = alpha;
    this.plate(y + 4, 390, 112, '18, 6, 9', alpha);
    const halfRule = 60 + 240 * reveal;
    this.rule(480 - halfRule, 480 + halfRule, y - 64, red, alpha);
    this.rule(480 - halfRule, 480 + halfRule, y + 72, red, alpha);
    c.fillStyle = red;
    for (const side of SIDES) for (const ry of [y - 64, y + 72]) this.diamond(480 + side * halfRule, ry, 3.5);
    c.globalAlpha = alpha;
    this.outlined(banner.title, 480, y - 8, 48, 700, '#FF7A66', 12 + (1 - reveal) * 14, 6);
    // Stats: round reached | best (gold when a new record was set).
    const statsAlpha = alpha * clamp01((banner.age - 0.04) / 0.12);
    if (statsAlpha <= 0) return;
    c.globalAlpha = statsAlpha;
    c.strokeStyle = 'rgba(255, 90, 74, 0.5)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(480.5, y + 14); c.lineTo(480.5, y + 58); c.stroke();
    this.outlined('ROUND REACHED', 400, y + 26, 10, 700, PALETTE.textMuted, 2.5, 0);
    this.outlined(pad2(banner.value), 400, y + 56, 26, 700, '#F2FAFF', 3, 4);
    const best = Math.max(this.best, banner.value);
    this.outlined(banner.flag ? 'NEW BEST' : 'BEST', 560, y + 26, 10, 700, banner.flag ? PALETTE.warning : PALETTE.textMuted, 2.5, 0);
    this.outlined(pad2(best), 560, y + 56, 26, 700, banner.flag ? '#FFD27A' : '#F2FAFF', 3, 4);
  }

  /** Which footer tip fits the current moment, most urgent first. */
  private selectTip(game: Game): Tip {
    if (game.state === 'respawning') return RESPAWN_TIPS[Math.min(RESPAWN_TIPS.length - 1, game.lives)] ?? TIPS.moving;
    if (game.state === 'castle-destroyed') return TIPS.fortress;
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

  /** Game-over footer: a single, clear retry prompt. */
  private drawRetryFooter(muted: boolean, reducedMotion: boolean): void {
    const c = this.ctx;
    const pulse = reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(this.clock.time * 4);
    c.save();
    c.textAlign = 'left';
    text(c, `${BINDINGS.hint.label} controls`, 16, 797, PALETTE.textMuted, 13);
    c.textAlign = 'right';
    this.accentedText(`${BINDINGS.mute.label} sound ${muted ? 'off' : 'on'}`, 944, 797, Math.pow(this.muteAccent / CONFIG.feedback.statusAccent, 3), PALETTE.textMuted, 13);
    c.globalAlpha = pulse;
    c.textAlign = 'right';
    c.letterSpacing = '3px';
    text(c, 'PRESS', 458, 798, '#FFE0D6', 14, 700);
    c.textAlign = 'left';
    text(c, 'TO RETRY', 504, 798, '#FFE0D6', 14, 700);
    c.letterSpacing = '0px';
    c.beginPath(); c.roundRect(467, 779, 28, 28, 4);
    c.fillStyle = 'rgba(255, 90, 74, 0.16)'; c.fill();
    c.strokeStyle = '#FF7A66'; c.lineWidth = 1.5; c.stroke();
    c.textAlign = 'center';
    text(c, BINDINGS.restart.label, 481, 799, '#FFFFFF', 15, 700);
    c.restore();
  }

  /** Top HUD bar and footer (controls hint, contextual tip, retry prompt). Composition space, drawn last. */
  drawHud(game: Game, input: Input, muted: boolean, reducedMotion: boolean): void {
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
      const pulse = critical && !reducedMotion ? 0.72 + 0.28 * Math.sin(this.clock.time * 10) : 1;
      const label = critical ? 'CRITICAL' : 'STRAINED';
      c.save(); c.globalAlpha = pulse;
      c.fillStyle = critical ? 'rgba(255, 70, 50, 0.24)' : 'rgba(255, 165, 70, 0.16)';
      c.strokeStyle = critical ? '#FF6B4A' : PALETTE.warning;
      c.lineWidth = 1;
      c.beginPath(); c.roundRect(264, 17, 74, 17, 3); c.fill(); c.stroke();
      c.textAlign = 'center';
      text(c, label, 301, 29.5, critical ? '#FFF0D6' : PALETTE.warning, 11, 700);
      c.restore();
    }

    c.textAlign = 'center';
    this.accentedText(`ROUND ${pad2(game.round)}`, 480, 29, Math.pow(this.roundAccent / CONFIG.feedback.roundAccent, 3), PALETTE.text, 15, 700);
    if (this.best > 0) text(c, `BEST ${pad2(Math.max(this.best, game.round))}`, 480, 42, PALETTE.textMuted, 10, 600);

    this.drawBoostGauge(game);

    c.textAlign = 'right'; text(c, 'LIVES', 844, 31, PALETTE.textMuted, 14, 600); c.textAlign = 'left';
    for (let i = 0; i < CONFIG.lives.maximum; i++) {
      const earned = game.lives > 0 && i === this.earnedLife && this.lifeGain > 0;
      const lost = game.lives > 0 && i === this.lostLife && this.lifeLoss > 0;
      c.save(); c.translate(944 - (CONFIG.lives.maximum - 1 - i) * 18 - 6, 26); c.rotate(-Math.PI / 2);
      if (earned && !reducedMotion) {
        const scale = 1 + CONFIG.feedback.lifeScale * Math.sin(Math.PI * this.lifeGain / CONFIG.feedback.lifeGain);
        c.scale(scale, scale);
      }
      c.beginPath(); c.moveTo(6, 0); c.lineTo(-6, -4.5); c.lineTo(-3, 0); c.lineTo(-6, 4.5); c.closePath();
      c.globalAlpha = i < game.lives ? 1 : 0.3 + (lost ? 0.7 * this.lifeLoss / CONFIG.feedback.lifeLoss : 0);
      stroke(c, earned ? PALETTE.playerAccent : lost ? PALETTE.hostile : i < game.lives ? PALETTE.player : PALETTE.textMuted, CONFIG.feedback.secondaryStroke, false); c.restore();
    }

    // Footer.
    const over = game.state === 'game-over' || (game.lives === 0 && !game.playable);
    if (over) { this.drawRetryFooter(muted, reducedMotion); return; }
    if (this.hintOpacity > 0) {
      c.save(); c.globalAlpha = this.hintOpacity;
      this.hintGroup(16, ['left', 'right'], 'Turn', input, game.playable, reducedMotion, 0);
      this.hintGroup(154, ['thrust'], 'Thrust', input, game.playable, reducedMotion, 1);
      this.hintGroup(276, ['brake'], 'Brake', input, game.playable, reducedMotion, 2);
      this.hintGroup(390, ['boost'], 'Boost', input, game.playable, reducedMotion, 3);
      this.hintGroup(504, ['fire'], 'Fire', input, game.playable, reducedMotion, 4);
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
    c.textAlign = 'left';
  }

  /** V BOOST readiness gauge; an explicit OFFLINE/STANDBY state when the ship cannot act. */
  private drawBoostGauge(game: Game): void {
    const c = this.ctx;
    const bx = 648; const by = 19; const bw = 78; const bh = 12;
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
      c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = INK; c.font = font(9, 700);
      const status = destroyed ? 'OFFLINE' : 'STANDBY';
      c.strokeText(status, bx + bw / 2 + 0.75, by + 9.5);
      text(c, status, bx + bw / 2 + 0.75, by + 9.5, destroyed ? '#FF9A82' : '#9FEFFF', 9, 700);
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

  private hintGroup(x: number, actions: Action[], label: string, input: Input, playable: boolean, reducedMotion: boolean, group: number): void {
    const c = this.ctx;
    const demoTime = this.hintAge - group * CONFIG.feedback.demoInterval;
    const demo = playable && actions.some((action) => !this.keys.get(action)?.actual && this.demoActive(action, reducedMotion));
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
    const labelX = x + actions.length * 32 + 6;
    text(c, label, labelX, 797, PALETTE.text, 14);
    // The little ship glyph only appears while this group's demo is animating.
    if (!demo) return;
    c.save(); c.translate(labelX + label.length * 8.4 + 18, 792);
    c.rotate(-Math.PI / 2 + (group === 0 ? Math.sin(demoTime * 8) * 0.8 : 0));
    c.beginPath(); c.moveTo(8, 0); c.lineTo(-4, -4.5); c.lineTo(-2, 0); c.lineTo(-4, 4.5); c.closePath();
    stroke(c, PALETTE.playerAccent, CONFIG.feedback.secondaryStroke, false);
    if (group === 1) {
      c.beginPath(); c.moveTo(-4, -2); c.lineTo(-10, 0); c.lineTo(-4, 2); stroke(c, PALETTE.playerAccent, CONFIG.feedback.secondaryStroke, false);
    }
    if (group === 2) {
      c.beginPath(); c.moveTo(1, -4); c.lineTo(7, -8); c.moveTo(1, 4); c.lineTo(7, 8); stroke(c, PALETTE.text, CONFIG.feedback.secondaryStroke, false);
    }
    if (group === 3) {
      c.beginPath(); c.moveTo(-4, -3); c.lineTo(-14, 0); c.lineTo(-4, 3); stroke(c, PALETTE.playerAccent, CONFIG.feedback.silhouetteStroke, false);
    }
    if (group === 4) {
      const distance = 11 + (demoTime * 20) % 9;
      c.beginPath(); c.moveTo(distance, 0); c.lineTo(distance + 3, 0); stroke(c, PALETTE.playerShot, CONFIG.feedback.secondaryStroke, false);
    }
    c.restore();
  }
}
