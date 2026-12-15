// Text and status chrome: the top HUD (core pips with chip-damage lag, reactor
// state badge, round and best round, boost gauge, lives with gain/loss
// accents), the footer controls hint (keycaps, demo animation, hint fade) and
// status line with the mute accent, round/phase/game-over banners, floating
// damage labels, and the persisted best-round record.
import { ACTIONS, BINDINGS, CONFIG, PALETTE } from '../config';
import type { Action } from '../config';
import { reactorPhase, thrustAuthority } from '../game';
import type { Game, GameEvent } from '../game';
import type { Input } from '../input';
import { font, SIDES, stroke, text } from './common';
import type { ViewClock } from './common';

interface KeyFeedback { level: number; actual: boolean; pressed?: boolean; }
interface Banner { title: string; subtitle: string; color: string; age: number; lifetime: number; }
interface FloatText { text: string; x: number; y: number; color: string; age: number; lifetime: number; }

const PHASE_NAMES = ['', 'REACTOR STRAINED', 'REACTOR CRITICAL'];
const BEST_KEY = 'star-castle-best-round';
// Floating labels are hard-capped; at the cap the oldest one is replaced.
const MAX_FLOATS = 24;

function loadBest(): number {
  try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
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
  private bannerScrim: CanvasGradient | undefined;
  private shownHealth: number = CONFIG.castle.coreHealth;
  private chipDelay = 0;

  constructor(private readonly ctx: CanvasRenderingContext2D, private readonly clock: ViewClock) {}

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
  private showBanner(title: string, subtitle: string, color: string, lifetime: number = CONFIG.feedback.banner): void {
    this.banner = { title, subtitle, color, age: 0, lifetime };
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
      this.showBanner('ROUND 01', this.best > 1 ? `BEST ${String(this.best).padStart(2, '0')}` : 'BREAK A PATH TO THE CORE', PALETTE.text);
    } else if (event.type === 'fire') {
      this.triedFire = true;
      // Accelerate dismissal of the Round 1 intro banner once the player engages combat.
      if (this.banner && this.banner.title === 'ROUND 01') {
        this.banner.age = Math.max(this.banner.age, this.banner.lifetime - 0.35);
      }
    } else if (event.type === 'core-hit') {
      this.coreAccent = CONFIG.feedback.coreHit;
      this.chipDelay = 0.35;
      this.floatText({ text: `-${event.damage}`, x: event.x + (Math.random() - 0.5) * 16, y: event.y - 8, color: event.counter ? PALETTE.warning : PALETTE.player, age: 0, lifetime: 0.6 });
      if (event.counter) {
        this.floatText({ text: `COUNTER ×${event.damage}`, x: CONFIG.castle.x, y: CONFIG.castle.y + CONFIG.castle.ringRadii[0] + 44, color: PALETTE.warning, age: 0, lifetime: CONFIG.feedback.counter });
      }
    } else if (event.type === 'phase') {
      this.showBanner(PHASE_NAMES[event.phase] ?? '', event.phase === 2 ? 'SHIELDS AT FULL SPIN' : 'SHIELDS ACCELERATING', PALETTE.hostile, 1.3);
    } else if (event.type === 'game-over') {
      const record = event.round > this.best;
      this.recordBest(event.round);
      const roundStr = String(event.round).padStart(2, '0');
      this.showBanner('GAME OVER', record ? `NEW BEST · PRESS R TO RETRY` : `PRESS R TO RETRY · ROUND ${roundStr}`, PALETTE.hostile, CONFIG.transitions.gameOver);
    } else if (event.type === 'death') {
      this.lostLife = event.lifeIndex; this.lifeLoss = CONFIG.feedback.lifeLoss;
    } else if (event.type === 'castle-kill') {
      this.shownHealth = 0; this.chipDelay = 0;
      // Do not overwrite the Game Over banner on a posthumous core kill.
      if (!game || game.lives > 0) this.showBanner('CASTLE DESTROYED', 'NEXT FORTRESS INBOUND', PALETTE.warning, CONFIG.transitions.castle);
    } else if (event.type === 'life-gain') {
      this.earnedLife = event.index; this.lifeGain = CONFIG.feedback.lifeGain;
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
      this.showBanner(`ROUND ${String(event.round).padStart(2, '0')}`, subtitle, PALETTE.text);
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
      if (this.banner.title === 'GAME OVER' && !game.playable && game.lives === 0) {
        this.banner.age = Math.min(this.banner.age, Math.max(0.25, this.banner.lifetime - 0.5));
      } else if (this.banner.age >= this.banner.lifetime) {
        this.banner = undefined;
      }
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const float = this.floats[i]!; float.age += dt; float.y -= dt * 22;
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

  /** Floating damage/counter labels. Camera space, last thing drawn under the camera. */
  drawFloats(): void {
    const c = this.ctx;
    c.save(); c.textAlign = 'center';
    for (const float of this.floats) {
      const t = float.age / float.lifetime;
      c.globalAlpha = t < 0.15 ? t / 0.15 : Math.pow(1 - (t - 0.15) / 0.85, 2);
      const size = 22 + 8 * Math.max(0, 1 - t * 4);
      c.font = font(size, 700); c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = PALETTE.background;
      c.strokeText(float.text, float.x, float.y);
      text(c, float.text, float.x, float.y, float.color, size, 700);
    }
    c.restore();
  }

  /** Round/phase/castle/game-over banner. Composition space, after the frame rules. */
  drawBanner(reducedMotion: boolean): void {
    const banner = this.banner; if (!banner) return;
    const c = this.ctx;
    const fadeIn = Math.min(1, banner.age / 0.07); const fadeOut = Math.min(1, (banner.lifetime - banner.age) / 0.35);
    const alpha = Math.min(fadeIn, fadeOut);
    const y = CONFIG.arena.hud + 150;
    const halfW = 300;
    c.save(); c.textAlign = 'center';
    const spread = reducedMotion ? 0 : (1 - fadeIn) * 6;

    // Sleek dark translucent backing scrim pill behind the banner text.
    let scrim = this.bannerScrim;
    if (!scrim) {
      scrim = this.bannerScrim = c.createLinearGradient(480 - halfW, y, 480 + halfW, y);
      scrim.addColorStop(0, 'rgba(8, 11, 18, 0)');
      scrim.addColorStop(0.18, 'rgba(8, 11, 18, 0.82)');
      scrim.addColorStop(0.82, 'rgba(8, 11, 18, 0.82)');
      scrim.addColorStop(1, 'rgba(8, 11, 18, 0)');
    }
    c.globalAlpha = alpha;
    c.fillStyle = scrim;
    c.fillRect(480 - halfW, y - 46, halfW * 2, 80);

    // Sharp top & bottom luminous neon rules with diamond endcaps.
    const ruleW = 200 * fadeIn;
    const accentColor = banner.color === PALETTE.hostile ? '#FF8A75' : banner.color === PALETTE.warning ? '#FFC56A' : '#66E3FF';
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = accentColor;
    c.globalAlpha = alpha * 0.4; c.lineWidth = 4;
    c.beginPath();
    c.moveTo(480 - ruleW, y - 44); c.lineTo(480 + ruleW, y - 44);
    c.moveTo(480 - ruleW, y + 32); c.lineTo(480 + ruleW, y + 32);
    c.stroke();
    c.globalAlpha = alpha; c.lineWidth = 1.5;
    c.stroke();
    // Crisp endcap diamonds on the top and bottom rules.
    c.fillStyle = accentColor;
    for (const side of SIDES) {
      const ex = 480 + side * ruleW;
      for (const ry of [y - 44, y + 32]) {
        c.beginPath();
        c.moveTo(ex, ry - 3.5); c.lineTo(ex + 3.5, ry); c.lineTo(ex, ry + 3.5); c.lineTo(ex - 3.5, ry); c.closePath();
        c.fill();
      }
    }
    c.restore();

    // High-contrast full-opacity title & bright subtitle text.
    c.globalAlpha = alpha;
    c.letterSpacing = `${6 + spread}px`;
    c.font = font(32, 700);
    c.lineWidth = 4.5; c.lineJoin = 'round'; c.strokeStyle = 'rgba(8, 11, 18, 0.92)';
    c.strokeText(banner.title, 480, y - 2);
    const titleColor = banner.color === PALETTE.text ? '#E8F4FF' : banner.color === PALETTE.hostile ? '#FF8A75' : '#FFC56A';
    text(c, banner.title, 480, y - 2, titleColor, 32, 700);

    c.letterSpacing = '2.8px';
    c.font = font(12, 600);
    c.lineWidth = 3.5; c.strokeStyle = 'rgba(8, 11, 18, 0.9)';
    c.strokeText(banner.subtitle, 480, y + 21);
    const subtitleColor = banner.color === PALETTE.warning ? '#FFE6B0' : banner.color === PALETTE.hostile ? '#FFD2C8' : '#E8F4FF';
    text(c, banner.subtitle, 480, y + 21, subtitleColor, 12, 600);
    c.letterSpacing = '0px';
    c.restore();
  }

  /** Top HUD bar and footer (controls hint or status line). Composition space, drawn last. */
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
    this.accentedText(`ROUND ${String(game.round).padStart(2, '0')}`, 480, 29, Math.pow(this.roundAccent / CONFIG.feedback.roundAccent, 3), PALETTE.text, 15, 700);
    if (this.best > 0) text(c, `BEST ${String(Math.max(this.best, game.round)).padStart(2, '0')}`, 480, 42, PALETTE.textMuted, 10, 600);

    // Always-readable V BOOST readiness gauge in the top HUD bar (visible even when keycap hints are active).
    {
      const alive = game.lives > 0;
      const stunned = alive && game.playable && game.ship.stun > 0;
      const ready = alive && game.ship.boostCooldown <= 0 && !stunned;
      const charge = alive ? Math.max(0, Math.min(1, 1 - game.ship.boostCooldown / CONFIG.boost.cooldown)) : 0;
      c.textAlign = 'left';
      text(c, `${BINDINGS.boost.label} BOOST`, 584, 30, ready ? PALETTE.playerAccent : stunned ? PALETTE.warning : PALETTE.textMuted, 11, 700);
      const bx = 648; const by = 19; const bw = 78; const bh = 12;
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
    }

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
    if (this.hintOpacity > 0) {
      c.save(); c.globalAlpha = this.hintOpacity;
      this.hintGroup(16, ['left', 'right'], 'Turn', input, game.playable, reducedMotion, 0);
      this.hintGroup(154, ['thrust'], 'Thrust', input, game.playable, reducedMotion, 1);
      this.hintGroup(276, ['brake'], 'Brake', input, game.playable, reducedMotion, 2);
      this.hintGroup(390, ['boost'], 'Boost', input, game.playable, reducedMotion, 3);
      this.hintGroup(504, ['fire'], 'Fire', input, game.playable, reducedMotion, 4);
      text(c, 'Keep moving · dodge phase blobs', 622, 788, PALETTE.textMuted, 13);
      text(c, 'Hit charging core: ×2 damage', 622, 804, PALETTE.warning, 13);
      c.restore();
    } else {
      text(c, `${BINDINGS.hint.label} controls · ${BINDINGS.restart.label} restart`, 16, 799, PALETTE.textMuted);
      if (game.playable && game.ship.stun > 0) {
        c.textAlign = 'center';
        text(c, thrustAuthority(game.ship.stun) === 0 ? 'THRUSTERS SHORTED · SHOTS ½ SPEED' : 'THRUSTERS SPUTTERING · SHOTS ½ SPEED', 480, 799, PALETTE.warning, 12);
      } else if (game.castleAlive && game.threats.phase.mode !== 'idle') {
        c.textAlign = 'center';
        text(c, 'PHASE BLOB CHARGING · PIERCES SHIELDS', 480, 799, PALETTE.phase, 12, 700);
      } else {
        c.textAlign = 'center';
        const ready = game.lives > 0 && game.ship.boostCooldown <= 0 && (!game.playable || game.ship.stun <= 0);
        text(c, ready ? `${BINDINGS.boost.label} BOOST READY · HIT CHARGING CORE FOR ×2` : 'BOOST RECHARGING · KEEP MOVING', 480, 799, ready ? PALETTE.playerAccent : PALETTE.textMuted, 12, 600);
      }
      c.textAlign = 'right'; this.accentedText(`${BINDINGS.mute.label} sound ${muted ? 'off' : 'on'}`, 944, 799, Math.pow(this.muteAccent / CONFIG.feedback.statusAccent, 3), PALETTE.textMuted); c.textAlign = 'left';
    }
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
    c.save(); c.translate(labelX + label.length * 8.4 + 18, 792);
    c.rotate(-Math.PI / 2 + (demo && group === 0 ? Math.sin(demoTime * 8) * 0.8 : 0));
    c.beginPath(); c.moveTo(8, 0); c.lineTo(-4, -4.5); c.lineTo(-2, 0); c.lineTo(-4, 4.5); c.closePath();
    stroke(c, PALETTE.playerAccent, CONFIG.feedback.secondaryStroke, false);
    if (demo && group === 1) {
      c.beginPath(); c.moveTo(-4, -2); c.lineTo(-10, 0); c.lineTo(-4, 2); stroke(c, PALETTE.playerAccent, CONFIG.feedback.secondaryStroke, false);
    }
    if (demo && group === 2) {
      c.beginPath(); c.moveTo(1, -4); c.lineTo(7, -8); c.moveTo(1, 4); c.lineTo(7, 8); stroke(c, PALETTE.text, CONFIG.feedback.secondaryStroke, false);
    }
    if (demo && group === 3) {
      c.beginPath(); c.moveTo(-4, -3); c.lineTo(-14, 0); c.lineTo(-4, 3); stroke(c, PALETTE.playerAccent, CONFIG.feedback.silhouetteStroke, false);
    }
    if (demo && group === 4) {
      const distance = 11 + (demoTime * 20) % 9;
      c.beginPath(); c.moveTo(distance, 0); c.lineTo(distance + 3, 0); stroke(c, PALETTE.playerShot, CONFIG.feedback.secondaryStroke, false);
    }
    c.restore();
  }
}
