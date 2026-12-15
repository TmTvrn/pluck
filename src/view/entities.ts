// Everything that physically exists in the arena: the castle (shield rings,
// segments, energy bands, reactor core, cannon body and recoil), sparks, cannon
// orbs, phase blobs, player shots and ricochets, the player ship with its
// thrust plume, and the ship's ribbon trail. Telegraph cues attached to these
// entities are drawn through EntityOverlays slots (see common.ts).
import { CONFIG, PALETTE, TAU } from '../config';
import { angleDelta, wrappedDelta, WRAP_STEPS } from '../math';
import { blobAt, sparkAt } from '../threats';
import { reactorPhase, thrustAuthority } from '../game';
import type { Game, GameEvent, Ship } from '../game';
import { ringBounds, ringAngle, SECTOR_ANGLE } from '../geometry';
import { GRID_CYAN, RING_COLORS, SIDES, stroke, text, traceWarble } from './common';
import type { EntityOverlays, GridImpulse, ViewClock } from './common';

const SPARK_POINTS: readonly (readonly [number, number])[] = [
  [9, 0], [6, -2], [5, -6], [1, -6], [-3, -7], [-5, -4],
  [-9, -1], [-6, 2], [-5, 6], [-1, 6], [3, 7], [5, 4],
];
// Nominal streak lengths (arena units) for the cached projectile gradients.
const BOLT_LENGTH = 22;
const SPLINTER_TRAIL = 13;
const ORB_WAKE = 36;
// Presentation-only scale of the ship drawing (collision is unchanged).
const SHIP_SCALE = 1.12;
// Opacity of the dark backing under shield segments, per reactor phase.
const RING_BACKING = [0.3, 0.45, 0.68] as const;

interface ProjectilePaint {
  boltSheath: CanvasGradient; boltBody: CanvasGradient; boltCore: CanvasGradient;
  splinterTrail: CanvasGradient; orbWake: CanvasGradient; orbWakeCore: CanvasGradient; orbCore: CanvasGradient;
}

export class EntitiesView {
  private thrustAge = 0;
  private plume = 0;
  private weapon = 0;
  private cannonRecoil = 0;
  private shipDestroyed = false;
  // Core hit flash on the castle (HudView keeps its own copy for the HUD counter).
  private coreAccent = 0;
  private coreSquash = 0;
  private phaseAccent = 0;
  private trail: { x: number; y: number; boost: boolean }[] = [];
  // Gradients whose geometry and stops never change, built on first use.
  // CanvasGradients live in user space, so one object serves every frame.
  private blobHalo: CanvasGradient | undefined;
  private blobFill: CanvasGradient | undefined;
  private shipHull: CanvasGradient | undefined;
  private shipPocket: CanvasGradient | undefined;
  private eyeIris: CanvasGradient | undefined;
  // Where the ship last died (the game-over core turns its eye toward it).
  private wreckX: number = CONFIG.ship.spawnX;
  private wreckY: number = CONFIG.ship.spawnY;
  private projectiles: ProjectilePaint | undefined;

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly clock: ViewClock,
    private readonly ripples: GridImpulse,
  ) {}

  suspend(): void {
    this.plume = 0; this.thrustAge = 0; this.weapon = 0;
  }

  onEvent(event: GameEvent): void {
    switch (event.type) {
      case 'reset':
        this.plume = 0; this.thrustAge = 0; this.coreAccent = 0; this.cannonRecoil = 0;
        this.weapon = 0; this.shipDestroyed = false;
        this.trail.length = 0; this.coreSquash = 0; this.phaseAccent = 0;
        break;
      case 'fire': this.weapon = CONFIG.feedback.weaponRecovery; break;
      case 'zap': this.plume = 0; this.thrustAge = 0; break;
      case 'core-hit': this.coreAccent = CONFIG.feedback.coreHit; this.coreSquash = 1; break;
      case 'phase': this.phaseAccent = CONFIG.feedback.phase; break;
      case 'cannon-fire':
      case 'cannon-blocked': this.cannonRecoil = CONFIG.feedback.cannonRelease; break;
      case 'death':
        this.shipDestroyed = true; this.weapon = 0; this.trail.length = 0;
        this.wreckX = event.x; this.wreckY = event.y;
        this.plume = 0; this.cannonRecoil = 0;
        break;
      case 'castle-kill': this.weapon = 0; this.plume = 0; this.cannonRecoil = 0; break;
      case 'round-start': this.coreAccent = 0; this.phaseAccent = 0; break;
      case 'spawn': this.weapon = 0; this.shipDestroyed = false; this.plume = 0; this.thrustAge = 0; break;
      default: break;
    }
  }

  /** Runs after WorldView.update: the ship wake impulse lands after this frame's grid step. */
  update(dt: number, game: Game, reducedMotion: boolean): void {
    this.coreAccent = Math.max(0, this.coreAccent - dt);
    this.weapon = Math.max(0, this.weapon - dt);
    this.cannonRecoil = Math.max(0, this.cannonRecoil - dt);
    this.coreSquash = Math.max(0, this.coreSquash - dt / 0.22);
    // Ship ribbon trail sampled in presentation time; broken on wrap jumps.
    if (game.playable && !this.shipDestroyed) {
      const last = this.trail[this.trail.length - 1];
      if (last && Math.hypot(game.ship.x - last.x, game.ship.y - last.y) > 120) this.trail.length = 0;
      const boosting = game.ship.boostTimer > 0;
      // At capacity the evicted point object is recycled, so steady state allocates nothing.
      const point = this.trail.length >= CONFIG.feedback.trail ? this.trail.shift()! : { x: 0, y: 0, boost: false };
      point.x = game.ship.x; point.y = game.ship.y; point.boost = boosting;
      this.trail.push(point);
      const speed = Math.hypot(game.ship.vx, game.ship.vy);
      if (speed > 120 && !reducedMotion) {
        this.ripples.impulse(game.ship.x, game.ship.y, speed * (boosting ? 0.06 : 0.025), boosting ? 80 : 55, GRID_CYAN);
      }
    } else if (this.trail.length > 0) this.trail.shift();
    this.phaseAccent = Math.max(0, this.phaseAccent - dt);
    if (game.playable && game.ship.thrusting) {
      this.thrustAge += dt;
      const { thrustAttack, thrustSettle, plumePeak, plumeRest } = CONFIG.feedback;
      this.plume = this.thrustAge < thrustAttack
        ? plumePeak * this.thrustAge / thrustAttack
        : plumeRest + (plumePeak - plumeRest) * Math.pow(1 - Math.min(1, (this.thrustAge - thrustAttack) / thrustSettle), 3);
    } else {
      this.thrustAge = 0;
      this.plume = Math.max(0, this.plume - CONFIG.feedback.plumePeak * dt / CONFIG.feedback.thrustRelease);
    }
  }

  /** Shield rings, ring energy bands (with ring overlays), reactor core (with core overlay) and cannon body. */
  drawCastle(game: Game, alpha: number, reducedMotion: boolean, overlays: EntityOverlays): void {
    const c = this.ctx;
    const reconstructing = !game.castleAlive && game.lives > 0 && game.transition <= CONFIG.transitions.reconstruction;
    if (!game.castleAlive && !reconstructing) return;
    c.save(); c.translate(CONFIG.castle.x, CONFIG.castle.y);
    const visibility = reconstructing ? 1 - game.transition / CONFIG.transitions.reconstruction : 1;
    this.drawRingSegments(game, alpha, reconstructing, visibility);
    if (!reconstructing) this.ringEnergy(game, alpha, overlays);
    this.drawCore(game, alpha, reconstructing, visibility, reducedMotion, overlays);
    c.restore();
  }

  private drawRingSegments(game: Game, alpha: number, reconstructing: boolean, visibility: number): void {
    const c = this.ctx;
    // Solid dark backing under live segments: the shields read as physical
    // bands even over the reactor glow, which grows with the reactor phase.
    const backing = (RING_BACKING[reconstructing ? 0 : reactorPhase(game.coreHealth)] ?? 0) * visibility;
    game.rings.forEach((ring, index) => {
      const angle = reconstructing ? (CONFIG.castle.offsets[index] ?? 0) : ringAngle(ring, alpha);
      const { inner, outer } = ringBounds(ring.radius);
      const color = RING_COLORS[index] ?? PALETTE.shieldOuter;
      if (backing > 0) {
        c.beginPath();
        for (let sector = 0; sector < CONFIG.castle.sectors; sector++) {
          const segment = ring.segments[sector];
          if (!segment || (!reconstructing && segment.hp === 0)) continue;
          const a = angle + sector * SECTOR_ANGLE; const b = a + SECTOR_ANGLE;
          c.moveTo(Math.cos(a) * (outer + 1), Math.sin(a) * (outer + 1));
          c.arc(0, 0, outer + 1, a, b); c.arc(0, 0, inner - 1, b, a, true); c.closePath();
        }
        c.fillStyle = PALETTE.background; c.globalAlpha = backing; c.fill();
      }
      for (let sector = 0; sector < CONFIG.castle.sectors; sector++) {
        const segment = ring.segments[sector];
        if (!segment || (!reconstructing && segment.hp === 0)) continue;
        const a = angle + sector * SECTOR_ANGLE; const b = a + SECTOR_ANGLE;
        c.beginPath(); c.arc(0, 0, outer, a, b); c.arc(0, 0, inner, b, a, true); c.closePath();
        c.fillStyle = color; c.globalAlpha = (segment.hp === 1 && !reconstructing ? 0.1 : 0.22) * visibility; c.fill();
        c.globalAlpha = visibility;
        c.beginPath(); c.arc(0, 0, outer, a, b);
        c.moveTo(Math.cos(a) * inner, Math.sin(a) * inner); c.arc(0, 0, inner, a, b);
        stroke(c, color, CONFIG.feedback.secondaryStroke);
        const previousAlive = reconstructing || (ring.segments[(sector + CONFIG.castle.sectors - 1) % CONFIG.castle.sectors]?.hp ?? 0) > 0;
        c.globalAlpha = visibility * (previousAlive ? 0.55 : 1);
        c.beginPath(); c.moveTo(Math.cos(a) * inner, Math.sin(a) * inner); c.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        stroke(c, color, CONFIG.feedback.secondaryStroke, false);
        if (!reconstructing && (ring.segments[(sector + 1) % CONFIG.castle.sectors]?.hp ?? 0) === 0) {
          c.globalAlpha = visibility; c.beginPath(); c.moveTo(Math.cos(b) * inner, Math.sin(b) * inner); c.lineTo(Math.cos(b) * outer, Math.sin(b) * outer);
          stroke(c, color, CONFIG.feedback.secondaryStroke, false);
        }
        if (!reconstructing && segment.hp === 1) {
          c.globalAlpha = 1; c.beginPath();
          for (let mark = 0; mark < 5; mark++) {
            const theta = a + SECTOR_ANGLE * (0.28 + mark * 0.11);
            const radius = ring.radius + (mark % 2 === 0 ? -2 : 2);
            if (mark === 0) c.moveTo(Math.cos(theta) * radius, Math.sin(theta) * radius);
            else c.lineTo(Math.cos(theta) * radius, Math.sin(theta) * radius);
          }
          stroke(c, PALETTE.text, CONFIG.feedback.secondaryStroke, false);
        }
      }
    });
  }

  private drawCore(game: Game, alpha: number, reconstructing: boolean, visibility: number, reducedMotion: boolean, overlays: EntityOverlays): void {
    const c = this.ctx;
    const time = this.clock.time;
    c.globalAlpha = visibility;
    const phase = reconstructing ? 0 : reactorPhase(game.coreHealth);
    const gloating = game.state === 'game-over' && !reconstructing;
    // After a game over the core slows to a heavy, menacing breath.
    const beat = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * (gloating ? 1.9 : 3 + phase * 4.5));
    const squash = this.coreSquash > 0 ? 1 + 0.22 * Math.sin(this.coreSquash * Math.PI * 2.5) * this.coreSquash : 1;
    const jitterX = phase === 2 && !reducedMotion ? Math.sin(time * 73) * 1.1 : 0;
    const jitterY = phase === 2 && !reducedMotion ? Math.cos(time * 89) * 1.1 : 0;

    // CRITICAL (phase === 2): intense red-gold radial danger glow + crackling plasma arcs to inner shield.
    if (phase === 2 && !reconstructing) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const innerShieldR = CONFIG.castle.ringRadii[2] ?? 80;
      // A tight, hot corona that stays well inside the inner shield so the
      // teal ring, breaches and lock-line origins remain readable.
      const glowR = CONFIG.castle.coreRadius + 24 + beat * 4;
      const dangerGlow = c.createRadialGradient(0, 0, 4, 0, 0, glowR);
      dangerGlow.addColorStop(0, `rgba(255, 236, 196, ${0.36 + beat * 0.18})`);
      dangerGlow.addColorStop(0.4, `rgba(255, 88, 52, ${0.26 + beat * 0.12})`);
      dangerGlow.addColorStop(0.75, `rgba(255, 50, 35, ${0.08 + beat * 0.05})`);
      dangerGlow.addColorStop(1, 'rgba(255, 50, 35, 0)');
      c.fillStyle = dangerGlow;
      c.beginPath(); c.arc(0, 0, glowR, 0, TAU); c.fill();

      // 5 crackling jagged electric plasma arcs jumping from the core to the inner shield radius.
      const stepSeed = reducedMotion ? 1 : Math.floor(time * 22);
      const arcCount = 5;
      for (let i = 0; i < arcCount; i++) {
        const baseA = (i / arcCount) * TAU + (reducedMotion ? 0 : time * 1.4) + Math.sin(stepSeed * 1.7 + i * 3.1) * 0.22;
        const startR = CONFIG.castle.coreRadius + 2;
        // Arcs lash out toward the inner shield but stop short of its band.
        const endR = innerShieldR - 13 - 5 * Math.abs(Math.sin(stepSeed * 2.3 + i * 1.9));
        const segs = 5;
        const ca = Math.cos(baseA); const sa = Math.sin(baseA);
        c.beginPath();
        for (let s = 0; s <= segs; s++) {
          const frac = s / segs;
          const r = startR + (endR - startR) * frac;
          const perp = s === 0 || s === segs ? 0 : Math.sin(stepSeed * 13.7 + i * 7.3 + s * 5.9) * (6 + frac * 4);
          const px = ca * r - sa * perp; const py = sa * r + ca * perp;
          if (s === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.strokeStyle = '#FF5A3C'; c.globalAlpha = visibility * (0.35 + 0.3 * beat); c.lineWidth = 3; c.stroke();
        c.strokeStyle = '#FFF5D6'; c.globalAlpha = visibility * (0.7 + 0.25 * beat); c.lineWidth = 1.3; c.stroke();
      }
      c.restore();
      c.globalAlpha = visibility;
    }

    c.save(); c.translate(jitterX, jitterY); c.scale(squash, 2 - squash);
    const heart = c.createRadialGradient(0, 0, 0, 0, 0, CONFIG.castle.coreRadius);
    if (phase === 2) {
      heart.addColorStop(0, '#FFFFFF');
      heart.addColorStop(0.28 + beat * 0.14, '#FFAE52');
      heart.addColorStop(0.68, 'rgba(255, 52, 38, 0.92)');
      heart.addColorStop(1, 'rgba(42, 12, 18, 0.98)');
    } else if (phase === 1) {
      heart.addColorStop(0, '#FFF1CC');
      heart.addColorStop(0.36 + beat * 0.14, 'rgba(255, 148, 62, 0.85)');
      heart.addColorStop(0.75, 'rgba(255, 92, 54, 0.55)');
      heart.addColorStop(1, 'rgba(22, 24, 38, 0.95)');
    } else {
      heart.addColorStop(0, '#FFD9A8');
      heart.addColorStop(0.35 + beat * 0.15, 'rgba(255, 120, 79, 0.55)');
      heart.addColorStop(1, 'rgba(17, 27, 41, 0.95)');
    }

    if (phase > 0 && !reconstructing) {
      // Rotating plasma vents + amber/crimson rim flare arcs.
      c.save(); c.rotate((reducedMotion ? 0 : time) * (phase === 2 ? 3.4 : 1.7));
      c.globalAlpha = visibility * (0.48 + 0.42 * beat) * (phase === 2 ? 1 : 0.78);
      c.beginPath();
      const vents = phase === 2 ? 6 : 4;
      for (let i = 0; i < vents; i++) {
        const a = i * TAU / vents;
        c.moveTo(Math.cos(a) * (CONFIG.castle.coreRadius + 3), Math.sin(a) * (CONFIG.castle.coreRadius + 3));
        c.lineTo(Math.cos(a + 0.2) * (CONFIG.castle.coreRadius + (phase === 2 ? 16 : 12)), Math.sin(a + 0.2) * (CONFIG.castle.coreRadius + (phase === 2 ? 16 : 12)));
      }
      stroke(c, phase === 2 ? '#FF5538' : PALETTE.warning, CONFIG.feedback.silhouetteStroke);

      // Rotating hot rim flare arcs around the core housing.
      c.globalAlpha = visibility * (0.55 + 0.35 * beat);
      for (let i = 0; i < 3; i++) {
        const startA = i * TAU / 3;
        c.beginPath();
        c.arc(0, 0, CONFIG.castle.coreRadius + 4.5, startA, startA + (phase === 2 ? 0.9 : 0.65));
        stroke(c, phase === 2 ? '#FFF0C8' : PALETTE.warning, phase === 2 ? 2.4 : 1.8, true);
      }
      c.restore(); c.globalAlpha = visibility;
    }

    if (this.phaseAccent > 0) {
      c.globalAlpha = visibility * Math.pow(this.phaseAccent / CONFIG.feedback.phase, 2);
      c.beginPath(); c.arc(0, 0, CONFIG.castle.coreRadius + 7, 0, TAU); stroke(c, PALETTE.hostile, CONFIG.feedback.emphasisStroke);
      c.globalAlpha = visibility;
    }
    c.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = i * TAU / 8 + Math.PI / 8;
      const x = Math.cos(a) * CONFIG.castle.coreRadius;
      const y = Math.sin(a) * CONFIG.castle.coreRadius;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.fillStyle = heart; c.fill();
    stroke(c, phase === 2 ? '#FF5A3C' : phase === 1 ? '#FF9B4E' : PALETTE.hostile, phase === 2 ? CONFIG.feedback.emphasisStroke : CONFIG.feedback.silhouetteStroke);
    c.beginPath(); c.arc(0, 0, CONFIG.castle.coreRadius, 0, TAU);
    stroke(c, phase === 2 ? PALETTE.warning : PALETTE.hostile, CONFIG.feedback.secondaryStroke, false);
    c.beginPath(); c.arc(0, 0, 8, 0, TAU);
    stroke(c, phase === 2 ? '#FFFFFF' : PALETTE.warning, CONFIG.feedback.secondaryStroke, false);
    const health = reconstructing ? CONFIG.castle.coreHealth : game.coreHealth;
    for (let cell = 0; cell < CONFIG.castle.coreHealth; cell++) {
      const a = -Math.PI / 2 + cell * TAU / CONFIG.castle.coreHealth;
      c.globalAlpha = visibility * (cell < health ? 1 : 0.18);
      c.beginPath(); c.arc(0, 0, 13, a + 0.12, a + TAU / CONFIG.castle.coreHealth - 0.12);
      stroke(c, phase === 2 && cell < health ? '#FFFFFF' : PALETTE.warning, CONFIG.feedback.silhouetteStroke, false);
    }
    if (!reconstructing && this.coreAccent > 0) {
      c.globalAlpha = Math.pow(this.coreAccent / CONFIG.feedback.coreHit, 3);
      c.beginPath(); c.arc(0, 0, CONFIG.castle.coreRadius, 0, TAU); stroke(c, PALETTE.player, CONFIG.feedback.silhouetteStroke, false);
    }
    if (gloating) this.drawGloatingEye(beat);
    if (!reconstructing) overlays.drawCoreOverlay(game);
    c.restore();
    c.globalAlpha = visibility;
    const cannon = game.threats.cannon;
    const cannonAngle = cannon.mode === 'locked' ? cannon.angle : cannon.previousAngle + angleDelta(cannon.previousAngle, cannon.angle) * alpha;
    c.save(); c.rotate(cannonAngle);
    const recoil = CONFIG.feedback.cannonRecoil * Math.pow(this.cannonRecoil / CONFIG.feedback.cannonRelease, 3);
    const muzzle = CONFIG.castle.barrelLength + 2 - recoil;
    const charging = cannon.mode === 'charging' || cannon.mode === 'locked';
    const locked = cannon.mode === 'locked';
    const lockAt = CONFIG.cannon.charge - CONFIG.cannon.lockedDuration;
    // Shotgun pump-action fore-end: racks BACK during charging, SLAMS FORWARD on lock.
    let pumpX = 25;
    if (cannon.mode === 'charging') {
      const rack = Math.min(1, cannon.elapsed / Math.max(0.01, lockAt));
      pumpX = 25 - 8 * (1 - Math.pow(1 - rack, 2));
    } else if (cannon.mode === 'locked') {
      const slam = Math.min(1, (cannon.elapsed - lockAt) / 0.06);
      pumpX = 17 + 10.5 * (1 - Math.pow(1 - slam, 3));
    } else if (cannon.mode === 'recovery') {
      const ease = Math.min(1, cannon.remaining / CONFIG.cannon.recovery);
      pumpX = 25 + 2.5 * ease;
    }
    pumpX -= recoil;

    // Long sniper barrel tube + flared muzzle brake.
    c.beginPath();
    c.moveTo(15, -3.5); c.lineTo(muzzle - 3, -3.5); c.lineTo(muzzle, -5);
    c.lineTo(muzzle, 5); c.lineTo(muzzle - 3, 3.5); c.lineTo(15, 3.5); c.closePath();
    c.fillStyle = charging ? `rgba(255, 197, 106, ${0.22 + 0.58 * cannon.elapsed / CONFIG.cannon.charge})` : PALETTE.keyFill;
    c.fill();
    stroke(c, locked ? PALETTE.warning : PALETTE.hostile, CONFIG.feedback.silhouetteStroke);

    // Twin pump-action linkage rails connecting core breech to the sliding collar.
    c.beginPath();
    c.moveTo(15, -6.2); c.lineTo(pumpX + 3, -6.2);
    c.moveTo(15, 6.2); c.lineTo(pumpX + 3, 6.2);
    stroke(c, locked ? PALETTE.warning : PALETTE.textMuted, 1.4, false);

    // Exposed glowing breech energy while the pump is racked back.
    if (charging) {
      c.globalAlpha = visibility * (locked ? 0.95 : 0.4 + 0.5 * cannon.elapsed / CONFIG.cannon.charge);
      c.fillStyle = locked ? '#FFF2D2' : PALETTE.warning;
      c.fillRect(17 - recoil, -2, Math.max(2, muzzle - 20), 4);
      c.globalAlpha = visibility;
    }

    // Sliding shotgun pump fore-end with 3 mechanical grip ribs.
    c.beginPath();
    c.roundRect(pumpX - 4.5, -7.2, 9, 14.4, 2);
    c.fillStyle = locked ? '#3A1D18' : PALETTE.keyFill; c.fill();
    stroke(c, locked ? PALETTE.warning : PALETTE.hostile, CONFIG.feedback.secondaryStroke, locked);
    c.beginPath();
    for (const rx of [-2, 0, 2]) {
      c.moveTo(pumpX + rx, -5.2); c.lineTo(pumpX + rx, 5.2);
    }
    stroke(c, locked ? '#FFF2D2' : PALETTE.warning, 1.2, false);
    c.restore();
  }

  /** Game over: a slit-pupilled eye in the core turns toward the wreck under a slow, swelling halo. Core space. */
  private drawGloatingEye(beat: number): void {
    const c = this.ctx;
    const look = Math.atan2(this.wreckY - CONFIG.castle.y, this.wreckX - CONFIG.castle.x);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.25 + 0.45 * beat;
    c.beginPath(); c.arc(0, 0, CONFIG.castle.coreRadius + 6 + beat * 6, 0, TAU);
    stroke(c, '#FF4A2E', 2.2);
    c.globalAlpha = 0.15 + 0.25 * beat;
    c.beginPath(); c.arc(0, 0, CONFIG.castle.coreRadius + 15 + beat * 9, 0, TAU);
    stroke(c, '#FF4A2E', 1.4, false);
    c.globalCompositeOperation = 'source-over';
    c.rotate(look);
    let iris = this.eyeIris;
    if (!iris) {
      iris = this.eyeIris = c.createRadialGradient(2.5, 0, 0, 0, 0, 10);
      iris.addColorStop(0, '#FFF6D8'); iris.addColorStop(0.45, '#FFB347'); iris.addColorStop(1, '#E2321E');
    }
    c.globalAlpha = 1; c.fillStyle = '#1A0506';
    c.beginPath(); c.arc(0, 0, 12, 0, TAU); c.fill();
    c.fillStyle = iris;
    c.beginPath(); c.arc(0, 0, 10, 0, TAU); c.fill();
    c.fillStyle = '#140405';
    c.beginPath(); c.ellipse(3.2, 0, 1.7 + beat * 0.6, 8, 0, 0, TAU); c.fill();
    c.fillStyle = '#FFFFFF'; c.globalAlpha = 0.85;
    c.beginPath(); c.arc(-3, -3.5, 1.3, 0, TAU); c.fill();
    c.restore();
  }

  // Energy bands travel along each ring in its spin direction. Reversal
  // chevrons are drawn by the ring overlay right after each ring's bands.
  private ringEnergy(game: Game, alpha: number, overlays: EntityOverlays): void {
    const c = this.ctx;
    c.save(); c.globalCompositeOperation = 'lighter';
    game.rings.forEach((ring, index) => {
      const color = RING_COLORS[index] ?? PALETTE.shieldOuter;
      const base = ringAngle(ring, alpha);
      const head = this.clock.time * Math.sign(ring.speed || 1) * (1.1 + index * 0.25) + index * 2.1;
      for (let band = 0; band < 2; band++) {
        const start = head + band * Math.PI;
        for (let step = 0; step < 10; step++) {
          const theta = start - Math.sign(ring.speed || 1) * step * 0.05;
          const sector = Math.floor(((theta - base) % TAU + TAU) % TAU / SECTOR_ANGLE);
          if ((ring.segments[sector]?.hp ?? 0) === 0) continue;
          c.globalAlpha = 0.5 * (1 - step / 10);
          c.beginPath(); c.arc(0, 0, ring.radius, theta - 0.03, theta + 0.03);
          c.strokeStyle = color; c.lineWidth = CONFIG.feedback.emphasisStroke; c.stroke();
        }
      }
      overlays.drawRingOverlay(game, ring, base, index);
    });
    c.restore();
  }

  /** Cannon orbs, then sparks (each wrapped spark copy followed by its spark overlay). */
  drawThreats(game: Game, alpha: number, reducedMotion: boolean, overlays: EntityOverlays): void {
    if (!game.castleAlive) return;
    const c = this.ctx;
    const R = CONFIG.cannon.orbRadius;
    for (const orb of game.threats.orbs) {
      const paint = this.projectilePaint();
      const x = orb.previous.x + (orb.x - orb.previous.x) * alpha;
      const y = orb.previous.y + (orb.y - orb.previous.y) * alpha;
      const heading = orb.vx !== 0 || orb.vy !== 0 ? Math.atan2(orb.vy, orb.vx) : orb.angle;
      c.save(); c.translate(x, y); c.rotate(heading);
      // Hostile plasma slug: red wake, bright red outline, dark rim, solid red-orange core.
      const wake = reducedMotion ? 1 : 1 + 0.12 * Math.sin(this.clock.time * 36 + orb.id);
      c.globalCompositeOperation = 'lighter';
      c.save(); c.scale(wake, 1);
      c.beginPath(); c.moveTo(0, -R * 1.1); c.lineTo(-ORB_WAKE, 0); c.lineTo(0, R * 1.1); c.closePath();
      c.fillStyle = paint.orbWake; c.fill();
      c.beginPath(); c.moveTo(0, -3.6); c.lineTo(-ORB_WAKE * 0.75, 0); c.lineTo(0, 3.6); c.closePath();
      c.fillStyle = paint.orbWakeCore; c.fill();
      c.restore();
      c.beginPath(); c.arc(0, 0, R + 3.2, 0, TAU);
      stroke(c, '#FF5A3C', 2.2);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#17060A'; c.globalAlpha = 0.95;
      c.beginPath(); c.arc(0, 0, R + 2, 0, TAU); c.fill();
      c.globalAlpha = 1; c.fillStyle = paint.orbCore;
      c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
      // Four short barbs on the outline make the slug read as a hostile round, not a light.
      const spin = reducedMotion ? 0 : this.clock.time * 7 + orb.id;
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = spin + i * Math.PI / 2;
        c.moveTo(Math.cos(a) * (R + 4.2), Math.sin(a) * (R + 4.2)); c.lineTo(Math.cos(a) * (R + 7.2), Math.sin(a) * (R + 7.2));
      }
      stroke(c, '#FFB08A', 1.6, false);
      c.restore();
    }
    for (const spark of game.threats.sparks) {
      const pose = sparkAt(spark, alpha);
      const warningProgress = spark.warning ? Math.max(0, 1 - spark.remaining / CONFIG.spark.warning) : 0;
      let scale = 1;
      if (!reducedMotion) {
        if (spark.warning) scale -= CONFIG.feedback.sparkContraction * warningProgress;
        else if (spark.detachedAge < CONFIG.feedback.sparkRelease) scale -= CONFIG.feedback.sparkContraction * Math.pow(1 - spark.detachedAge / CONFIG.feedback.sparkRelease, 3);
      }
      const pursuing = spark.mode !== 'attached';
      // Spark-local unit vector pointing back along the flight path (afterimages trail it).
      const speed = Math.hypot(spark.vx, spark.vy);
      const turn = Math.atan2(spark.vy, spark.vx) - pose.angle;
      const backX = -Math.cos(turn); const backY = -Math.sin(turn);
      for (const sx of WRAP_STEPS) for (const sy of WRAP_STEPS) {
        const x = pose.x + sx * CONFIG.arena.width; const y = pose.y + sy * CONFIG.arena.height;
        if (x < -40 || x > CONFIG.arena.width + 40 || y < -40 || y > CONFIG.arena.height + 40) continue;
        c.save(); c.translate(x, y); c.rotate(pose.angle);
        if (!pursuing) {
          // Calm, mounted: dim gold outline, faint fill, tether to the ring.
          const heat = warningProgress;
          c.globalAlpha = 0.5 + 0.3 * heat; c.beginPath();
          c.moveTo(-CONFIG.spark.attachmentOffset, -3); c.lineTo(-CONFIG.spark.attachmentOffset, 3);
          c.moveTo(-CONFIG.spark.attachmentOffset, 0); c.lineTo(-6, 0);
          stroke(c, PALETTE.warning, CONFIG.feedback.secondaryStroke, false);
          c.fillStyle = PALETTE.warning; c.globalAlpha = 0.1 + 0.15 * heat;
          c.beginPath(); c.arc(0, 0, CONFIG.spark.radius, 0, TAU); c.fill();
          this.traceSpark(0, 0, scale, true);
          c.globalAlpha = 0.78 + 0.22 * heat;
          stroke(c, heat > 0.5 ? '#FFB060' : PALETTE.warning, CONFIG.feedback.secondaryStroke + 0.5 * heat);
          c.globalAlpha = 1;
        } else {
          // Hunting: hot red afterimages along the flight path, curved wake, dark body, hot outline, white core.
          c.globalCompositeOperation = 'lighter';
          if (speed > 5) {
            const ghosts = reducedMotion ? 2 : 3;
            for (let k = ghosts; k >= 1; k--) {
              const lag = k * 8.5;
              this.traceSpark(backX * lag, backY * lag, 1 - k * 0.15);
              c.globalAlpha = 0.72 / (k + 0.5);
              stroke(c, '#FF5A3C', 1.7, false);
            }
            c.globalAlpha = 0.7; c.beginPath(); c.moveTo(backX * 5, backY * 5);
            const tail = CONFIG.feedback.sparkTail * 2.1;
            c.quadraticCurveTo(backX * tail * 0.55 + (reducedMotion ? 0 : -backY * spark.turnVelocity * 1.5), backY * tail * 0.55 + (reducedMotion ? 0 : backX * spark.turnVelocity * 1.5), backX * tail, backY * tail);
            stroke(c, '#FF8A50', 1.6, false);
          }
          c.globalCompositeOperation = 'source-over';
          c.save(); c.scale(1.1, 1.1);
          this.traceSpark(0, 0, scale, true);
          c.fillStyle = '#2A0907'; c.globalAlpha = 0.85; c.fill();
          c.globalAlpha = 1;
          stroke(c, '#FF6A40', 2.4);
          this.traceSpark(0, 0, 0.55);
          stroke(c, '#FFE08A', 1.4, false);
          c.fillStyle = '#FFF8E8';
          c.beginPath(); c.arc(0, 0, 2.4, 0, TAU); c.fill();
          c.restore();
          c.globalAlpha = 1;
        }
        overlays.drawSparkOverlay(spark, reducedMotion);
        c.restore();
      }
    }
  }

  /**
   * Trace the spark's star outline at (ox, oy). The body (`contract`) only
   * pulls its spikes in toward the spark radius as `scale` drops below 1;
   * afterimages and the inner star scale uniformly.
   */
  private traceSpark(ox: number, oy: number, scale: number, contract = false): void {
    const c = this.ctx;
    c.beginPath();
    for (let index = 0; index < SPARK_POINTS.length; index++) {
      const pt = SPARK_POINTS[index]!;
      const px = pt[0]; const py = pt[1];
      const radius = Math.hypot(px, py);
      const factor = !contract ? scale : radius > CONFIG.spark.radius ? Math.max(CONFIG.spark.radius, radius * scale) / radius : 1;
      if (index === 0) c.moveTo(ox + px * factor, oy + py * factor); else c.lineTo(ox + px * factor, oy + py * factor);
    }
    c.closePath();
  }

  /** Render space-warping, barrier-piercing homing energy blobs. */
  drawPhaseBlobs(game: Game, alpha: number, reducedMotion: boolean): void {
    if (!game.castleAlive || game.threats.blobs.length === 0) return;
    const c = this.ctx;
    const R = CONFIG.phaseBlob.radius;
    const t = reducedMotion ? 0 : this.clock.time;
    for (const blob of game.threats.blobs) {
      const pose = blobAt(blob, alpha);
      const remaining = Math.max(0, CONFIG.phaseBlob.lifetime - blob.age);
      const fade = remaining < 0.8 ? Math.max(0.2, remaining / 0.8) : 1;
      const hpRatio = Math.max(0, Math.min(1, blob.hp / CONFIG.phaseBlob.hp));
      const damage = 1 - hpRatio;
      const speedRatio = Math.min(1.2, Math.hypot(blob.vx, blob.vy) / CONFIG.phaseBlob.speed);
      const scale = (remaining < 0.8 ? 0.65 + 0.35 * fade : 1) * (0.86 + 0.14 * hpRatio);
      c.save(); c.translate(pose.x, pose.y); c.scale(scale, scale);

      // Trailing space-warp wake rings scale with current velocity so knockback and drag are visible.
      const speed = Math.hypot(blob.vx, blob.vy);
      if (speed > 20) {
        const backX = -blob.vx / speed; const backY = -blob.vy / speed;
        for (let i = 1; i <= 2; i++) {
          const lag = i * (5 + 8 * speedRatio);
          c.globalAlpha = (0.28 / i) * fade * Math.min(1, speedRatio + 0.2);
          c.beginPath(); c.arc(backX * lag, backY * lag, R + 3 + i * 3, 0, TAU);
          stroke(c, PALETTE.phase, 1.5, false);
        }
      }

      // Outer distortion halo.
      c.globalAlpha = (0.22 + damage * 0.1) * fade;
      let halo = this.blobHalo;
      if (!halo) {
        halo = this.blobHalo = c.createRadialGradient(0, 0, R * 0.4, 0, 0, R + 14);
        halo.addColorStop(0, 'rgba(217, 107, 255, 0.75)');
        halo.addColorStop(0.55, 'rgba(255, 120, 79, 0.3)');
        halo.addColorStop(1, 'rgba(217, 107, 255, 0)');
      }
      c.fillStyle = halo; c.beginPath(); c.arc(0, 0, R + 14, 0, TAU); c.fill();
      // Dark collar: separates the membrane from lanes, grid and hit flashes.
      c.globalAlpha = 0.7 * fade; c.fillStyle = '#12061C';
      c.beginPath(); c.arc(0, 0, R + 4.5, 0, TAU); c.fill();

      // Main warbly energy membrane (destabilizes more as shots chip it down).
      c.globalAlpha = fade;
      traceWarble(c, R, blob.id * 2.1, t * (1 + damage * 0.45), reducedMotion ? 1.0 : 2.6 + damage * 1.4);
      let fill = this.blobFill;
      if (!fill) {
        fill = this.blobFill = c.createRadialGradient(0, 0, 1, 0, 0, R + 2);
        fill.addColorStop(0, '#FFF2D2');
        fill.addColorStop(0.42, PALETTE.hostile);
        fill.addColorStop(0.85, PALETTE.phase);
        fill.addColorStop(1, 'rgba(217, 107, 255, 0.3)');
      }
      c.fillStyle = fill; c.fill();
      stroke(c, damage > 0.5 ? PALETTE.warning : PALETTE.phase, CONFIG.feedback.silhouetteStroke);

      // Counter-phase inner wobble ring + forward-leaning bright nucleus showing hunt bearing.
      traceWarble(c, R * 0.56, blob.id * 3.7 + 4, -t * 1.2, reducedMotion ? 0.5 : 1.5);
      stroke(c, PALETTE.warning, CONFIG.feedback.secondaryStroke, false);
      c.fillStyle = '#FFF7E0';
      c.beginPath(); c.arc(Math.cos(pose.angle) * 2.5, Math.sin(pose.angle) * 2.5, 3.5, 0, TAU); c.fill();

      // Once damaged by gunfire, show a crisp remaining-integrity arc around the blob.
      if (blob.hp < CONFIG.phaseBlob.hp && blob.hp > 0) {
        c.globalAlpha = 0.85 * fade;
        c.beginPath(); c.arc(0, 0, R + 6, -Math.PI / 2, -Math.PI / 2 + TAU * hpRatio);
        stroke(c, hpRatio <= 0.35 ? PALETTE.warning : '#FFF2D2', 1.8, false);
      }
      c.restore();
    }
  }

  /**
   * Projectile-local gradients (head at the origin, tail toward -x), built once
   * at nominal lengths; shorter or slower streaks scale the x axis instead.
   */
  private projectilePaint(): ProjectilePaint {
    if (this.projectiles) return this.projectiles;
    const c = this.ctx;
    const linear = (from: number, to: number, stops: readonly (readonly [number, string])[]): CanvasGradient => {
      const g = c.createLinearGradient(from, 0, to, 0);
      for (const [at, color] of stops) g.addColorStop(at, color);
      return g;
    };
    const orbCore = c.createRadialGradient(1.2, 0, 0, 0, 0, CONFIG.cannon.orbRadius);
    orbCore.addColorStop(0, '#FFF1D6'); orbCore.addColorStop(0.28, '#FFAA62');
    orbCore.addColorStop(0.72, '#FF4A2E'); orbCore.addColorStop(1, '#C01E16');
    this.projectiles = {
      boltSheath: linear(6, -BOLT_LENGTH, [[0, 'rgba(120, 232, 255, 0.6)'], [0.5, 'rgba(102, 227, 255, 0.3)'], [1, 'rgba(102, 227, 255, 0)']]),
      boltBody: linear(5, -BOLT_LENGTH * 0.95, [[0, 'rgba(220, 252, 255, 1)'], [0.5, 'rgba(102, 227, 255, 0.9)'], [1, 'rgba(102, 227, 255, 0)']]),
      boltCore: linear(4.5, -BOLT_LENGTH * 0.72, [[0, 'rgba(255, 255, 255, 1)'], [0.6, 'rgba(255, 255, 255, 0.9)'], [1, 'rgba(255, 255, 255, 0)']]),
      splinterTrail: linear(0, -SPLINTER_TRAIL, [[0, 'rgba(255, 176, 70, 0.9)'], [0.5, 'rgba(255, 128, 40, 0.4)'], [1, 'rgba(255, 96, 30, 0)']]),
      orbWake: linear(-CONFIG.cannon.orbRadius, -ORB_WAKE, [[0, 'rgba(255, 92, 54, 1)'], [0.45, 'rgba(255, 64, 40, 0.55)'], [1, 'rgba(255, 50, 35, 0)']]),
      orbWakeCore: linear(-CONFIG.cannon.orbRadius, -ORB_WAKE * 0.75, [[0, 'rgba(255, 220, 170, 1)'], [0.5, 'rgba(255, 150, 80, 0.6)'], [1, 'rgba(255, 120, 60, 0)']]),
      orbCore,
    };
    return this.projectiles;
  }

  /**
   * Player shots and ricochets. Primary bolts are long cyan-white streaks with a
   * white-hot core over a dark sleeve (so each one stays countable over bloom
   * and aim lanes); ricochet splinters are thin, shorter amber-gold needles.
   */
  drawShots(game: Game, alpha: number): void {
    const c = this.ctx;
    if (game.shots.length === 0) return;
    const paint = this.projectilePaint();
    c.save();
    const world = c.getTransform();
    // Pass 1 (source-over): a dark sleeve under each primary bolt.
    c.fillStyle = PALETTE.background;
    for (const shot of game.shots) {
      if (shot.ricochet) continue;
      const stretch = this.boltStretch(shot.vx, shot.vy);
      c.setTransform(world); this.shotSpace(shot, alpha);
      c.globalAlpha = 0.78;
      c.beginPath(); c.ellipse(-BOLT_LENGTH * stretch * 0.38, 0, BOLT_LENGTH * stretch * 0.6 + 4.5, 4.3, 0, 0, TAU); c.fill();
    }
    // Pass 2 (additive): the light itself.
    c.globalCompositeOperation = 'lighter';
    for (const shot of game.shots) {
      c.setTransform(world); this.shotSpace(shot, alpha);
      if (shot.ricochet) {
        const life = Math.max(0, Math.min(1, shot.life / CONFIG.ricochet.lifetime));
        const fade = 0.3 + 0.7 * life;
        // Short tapered amber trail.
        c.globalAlpha = fade;
        c.save(); c.scale(0.55 + 0.45 * life, 1);
        c.beginPath(); c.moveTo(-3, -1.1); c.lineTo(-3 - SPLINTER_TRAIL, 0); c.lineTo(-3, 1.1); c.closePath();
        c.fillStyle = paint.splinterTrail; c.fill();
        c.restore();
        // Faint warm glow sleeve, then the needle and its white-gold tip.
        c.globalAlpha = 0.3 * fade; c.fillStyle = '#FF9A3C';
        c.beginPath(); c.ellipse(0.5, 0, 9, 2.6, 0, 0, TAU); c.fill();
        c.globalAlpha = fade; c.fillStyle = '#FFBE52';
        c.beginPath(); c.moveTo(8, 0); c.lineTo(0, -1.45); c.lineTo(-6, 0); c.lineTo(0, 1.45); c.closePath(); c.fill();
        c.fillStyle = '#FFF6DA';
        c.beginPath(); c.moveTo(8, 0); c.lineTo(2, -0.7); c.lineTo(-1.5, 0); c.lineTo(2, 0.7); c.closePath(); c.fill();
        continue;
      }
      const stretch = this.boltStretch(shot.vx, shot.vy);
      c.globalAlpha = 1;
      // Tapered streak layers in a stretched frame (fills only, so no stroke distortion).
      c.save(); c.scale(stretch, 1);
      c.beginPath(); c.moveTo(6.5, 0); c.lineTo(1.5, -3.3); c.lineTo(-BOLT_LENGTH, -0.9); c.lineTo(-BOLT_LENGTH, 0.9); c.lineTo(1.5, 3.3); c.closePath();
      c.fillStyle = paint.boltSheath; c.fill();
      c.beginPath(); c.moveTo(5.5, 0); c.lineTo(2, -2.1); c.lineTo(-BOLT_LENGTH * 0.95, -0.5); c.lineTo(-BOLT_LENGTH * 0.95, 0.5); c.lineTo(2, 2.1); c.closePath();
      c.fillStyle = paint.boltBody; c.fill();
      c.beginPath(); c.moveTo(5, 0); c.lineTo(2, -1.2); c.lineTo(-BOLT_LENGTH * 0.72, -0.35); c.lineTo(-BOLT_LENGTH * 0.72, 0.35); c.lineTo(2, 1.2); c.closePath();
      c.fillStyle = paint.boltCore; c.fill();
      c.restore();
      // White-hot elongated head.
      c.fillStyle = '#FFFFFF'; c.globalAlpha = 1;
      c.beginPath(); c.ellipse(2, 0, 4, 1.7, 0, 0, TAU); c.fill();
    }
    c.restore();
  }

  /** Translate and rotate into a shot's interpolated, velocity-aligned local space. */
  private shotSpace(shot: Game['shots'][number], alpha: number): void {
    const c = this.ctx;
    c.translate(shot.previousX + (shot.x - shot.previousX) * alpha, shot.previousY + (shot.y - shot.previousY) * alpha);
    c.rotate(shot.vx !== 0 || shot.vy !== 0 ? Math.atan2(shot.vy, shot.vx) : shot.angle);
  }

  /** Streak length factor: full length at bullet speed, shorter when a stunned ship fires slow shots. */
  private boltStretch(vx: number, vy: number): number {
    return Math.max(0.55, Math.min(1.1, Math.hypot(vx, vy) / CONFIG.bullet.speed));
  }

  /** Additive ribbon behind the ship. */
  drawShipTrail(): void {
    const trail = this.trail; if (trail.length < 2) return;
    const c = this.ctx;
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1]!; const b = trail[i]!;
      const t = i / trail.length;
      if (b.boost) {
        c.globalAlpha = 0.55 * t * t; c.lineWidth = 3 + 7 * t;
        c.strokeStyle = PALETTE.playerAccent;
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        c.globalAlpha = 0.85 * t * t; c.lineWidth = 1.2 + 2.2 * t;
        c.strokeStyle = '#ECFCFF';
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      } else {
        c.globalAlpha = 0.38 * t * t; c.lineWidth = 1.2 + 3.2 * t;
        c.strokeStyle = PALETTE.playerAccent;
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      }
    }
    c.restore();
  }

  /**
   * The ship, unless destroyed. Nine clipped wrap copies keep position
   * interpolation, protection and attached overlays continuous at edges; each
   * visible copy is followed by its ship overlay.
   */
  drawShip(game: Game, alpha: number, reducedMotion: boolean, overlays: EntityOverlays): void {
    if (this.shipDestroyed) return;
    const ship = game.ship;
    const shipAlpha = game.playable ? alpha : 1;
    const x = ship.previous.x + wrappedDelta(ship.previous.x, ship.x, CONFIG.arena.width) * shipAlpha;
    const y = ship.previous.y + wrappedDelta(ship.previous.y, ship.y, CONFIG.arena.height) * shipAlpha;
    // Local heading reads the latest authoritative tick to avoid extra steering latency.
    for (const sx of WRAP_STEPS) {
      for (const sy of WRAP_STEPS) {
        const wx = x + sx * CONFIG.arena.width; const wy = y + sy * CONFIG.arena.height;
        if (wx < -44 || wx > CONFIG.arena.width + 44 || wy < -44 || wy > CONFIG.arena.height + 44) continue;
        this.drawShipCopy(wx, wy, ship, game.playable, reducedMotion);
        overlays.drawShipOverlay(wx, wy, game, reducedMotion);
      }
    }
  }

  private drawShipCopy(x: number, y: number, ship: Ship, playable: boolean, reducedMotion: boolean): void {
    const c = this.ctx;
    const time = this.clock.time;
    c.save(); c.translate(x, y); c.rotate(ship.angle);
    // Drawn slightly larger than the collision hull so the player is the first
    // thing the eye finds; the collision triangle stays inside the visible hull.
    c.scale(SHIP_SCALE, SHIP_SCALE);
    // Figure-ground: a soft dark pocket carves the ship out of grid, lanes and bloom.
    let pocket = this.shipPocket;
    if (!pocket) {
      pocket = this.shipPocket = c.createRadialGradient(2, 0, 4, 2, 0, 26);
      pocket.addColorStop(0, 'rgba(3, 6, 12, 0.88)'); pocket.addColorStop(0.6, 'rgba(3, 6, 12, 0.55)');
      pocket.addColorStop(1, 'rgba(3, 6, 12, 0)');
    }
    c.fillStyle = pocket; c.beginPath(); c.arc(2, 0, 26, 0, TAU); c.fill();
    const authority = thrustAuthority(ship.stun);
    const boostFrac = playable && ship.boostTimer > 0 ? ship.boostTimer / CONFIG.boost.decay : 0;
    const boostPlume = boostFrac > 0 ? CONFIG.feedback.boostPlume * 1.45 * boostFrac : 0;
    const plume = Math.max(authority > 0 ? this.plume : 0, boostPlume);
    if (plume > 0) {
      const boosting = boostPlume > 0;
      const sputter = authority < 1 && !boosting && !reducedMotion ? (Math.sin(time * 41) > 0 ? 1 : 0.35) : 1;
      const flicker = (reducedMotion ? 1 : 0.84 + 0.16 * Math.sin(time * 72)) * sputter * (boosting ? 1 : 0.5 + 0.5 * authority);
      const length = plume * flicker;
      const halfW = boosting ? 6.4 : 4.6;
      const alphaPlume = Math.min(1, plume / CONFIG.feedback.plumeRest);
      c.save();
      c.globalCompositeOperation = 'lighter';
      // Outer superheated plasma cone (cyan, gold-cyan on boost, amber when stunned).
      const outerGrad = c.createLinearGradient(-7, 0, -10 - length, 0);
      outerGrad.addColorStop(0, boosting ? '#FFF8DC' : '#D4FAFF');
      outerGrad.addColorStop(0.32, authority < 1 && !boosting ? PALETTE.warning : PALETTE.playerAccent);
      outerGrad.addColorStop(0.75, boosting ? 'rgba(102, 227, 255, 0.55)' : 'rgba(102, 227, 255, 0.25)');
      outerGrad.addColorStop(1, 'rgba(102, 227, 255, 0)');
      c.globalAlpha = alphaPlume * (boosting ? 0.95 : 0.85);
      c.beginPath();
      c.moveTo(-7, -halfW);
      c.quadraticCurveTo(-9 - length * 0.52, -halfW * 0.65, -10 - length, 0);
      c.quadraticCurveTo(-9 - length * 0.52, halfW * 0.65, -7, halfW);
      c.closePath();
      c.fillStyle = outerGrad; c.fill();
      // Inner blazing white-hot plasma jet core.
      const innerLen = length * (boosting ? 0.72 : 0.56);
      const innerW = boosting ? 3.2 : 2.1;
      const innerGrad = c.createLinearGradient(-7, 0, -8 - innerLen, 0);
      innerGrad.addColorStop(0, '#FFFFFF');
      innerGrad.addColorStop(0.55, boosting ? '#FFF4C8' : '#C8FAFF');
      innerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      c.globalAlpha = alphaPlume;
      c.beginPath();
      c.moveTo(-7, -innerW);
      c.quadraticCurveTo(-8 - innerLen * 0.5, -innerW * 0.5, -8 - innerLen, 0);
      c.quadraticCurveTo(-8 - innerLen * 0.5, innerW * 0.5, -7, innerW);
      c.closePath();
      c.fillStyle = innerGrad; c.fill();
      if (boosting) {
        c.fillStyle = '#FFFFFF'; c.globalAlpha = 0.75 * boostFrac;
        c.beginPath(); c.arc(-8, 0, 5.5, 0, TAU); c.fill();
      }
      c.restore();
      c.globalAlpha = 1;
    } else if (playable && authority > 0) {
      // Idle pilot flame: the engine always reads, even when coasting.
      const flicker = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time * 47);
      c.save(); c.globalCompositeOperation = 'lighter';
      c.fillStyle = PALETTE.playerAccent; c.globalAlpha = 0.55 * flicker;
      c.beginPath(); c.moveTo(-7, -3.2); c.quadraticCurveTo(-11, -1.6, -13.5 * flicker, 0); c.quadraticCurveTo(-11, 1.6, -7, 3.2); c.closePath(); c.fill();
      c.fillStyle = '#FFFFFF'; c.globalAlpha = 0.85;
      c.beginPath(); c.ellipse(-8, 0, 2.2, 1.3, 0, 0, TAU); c.fill();
      c.restore();
    }
    if (playable && ship.braking && authority > 0) {
      const flicker = reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(time * 53);
      const length = CONFIG.feedback.brakePlume * flicker * (0.5 + 0.5 * authority);
      c.globalAlpha = 0.9;
      for (const side of SIDES) {
        c.beginPath(); c.moveTo(2, side * 5); c.lineTo(2 + length, side * (5 + length * 0.55));
        stroke(c, PALETTE.text, CONFIG.feedback.secondaryStroke);
      }
      c.globalAlpha = 1;
    }
    // Outer contrast rim: an electric-cyan echo of the hull, presentation only
    // (collision still uses the 85% triangle inside the visible hull below).
    c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-10.5, -11.2); c.lineTo(21, 0); c.lineTo(-10.5, 11.2);
    c.lineTo(-7.5, 0); c.closePath();
    c.save(); c.globalCompositeOperation = 'lighter';
    c.strokeStyle = PALETTE.playerAccent; c.globalAlpha = 0.3; c.lineWidth = 5; c.stroke();
    c.globalAlpha = 1; c.lineWidth = 1.6; c.stroke();
    c.restore();
    // Keep the 85% triangle strictly within the visible hull. The hull is
    // opaque so lanes and bloom behind it never show through the silhouette.
    c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, -8); c.lineTo(-8, 8); c.closePath();
    let hull = this.shipHull;
    if (!hull) {
      hull = this.shipHull = c.createLinearGradient(16, 0, -8, 0);
      hull.addColorStop(0, 'rgb(70, 160, 190)'); hull.addColorStop(0.5, 'rgb(22, 52, 72)'); hull.addColorStop(1, 'rgb(10, 18, 30)');
    }
    c.fillStyle = hull; c.fill();
    stroke(c, PALETTE.player, 2.4);
    c.beginPath(); c.moveTo(-8, -6); c.lineTo(-4, 0); c.lineTo(-8, 6); stroke(c, PALETTE.playerAccent, CONFIG.feedback.secondaryStroke, false);
    c.save();
    if (!reducedMotion && this.plume > 0) c.scale(1 + CONFIG.feedback.engineStretch * Math.min(1, this.plume / 18), 1);
    c.beginPath(); c.moveTo(-3, -3); c.lineTo(3, 0); c.lineTo(-3, 3);
    stroke(c, PALETTE.playerAccent, CONFIG.feedback.secondaryStroke, false); c.restore();
    if (this.weapon > 0) {
      const recovery = Math.pow(this.weapon / CONFIG.feedback.weaponRecovery, 3);
      const offset = reducedMotion ? 0 : CONFIG.feedback.weaponOffset * recovery;
      c.globalAlpha = recovery; c.beginPath();
      c.moveTo(6 - offset, -2); c.lineTo(10 - offset, 0); c.lineTo(6 - offset, 2);
      stroke(c, PALETTE.playerAccent, CONFIG.feedback.secondaryStroke, false); c.globalAlpha = 1;
    }
    if (ship.protection > 0) {
      const length = 5 * Math.min(1, ship.protection / 0.3);
      c.beginPath();
      for (const sy of SIDES) for (const sx of SIDES) {
        const px = sx > 0 ? 22 : -14; const py = sy * 14;
        c.moveTo(px, py - sy * length); c.lineTo(px, py); c.lineTo(px - sx * length, py);
      }
      stroke(c, PALETTE.playerAccent, CONFIG.feedback.secondaryStroke, false);
    }
    if (ship.stun > 0) {
      const phase = reducedMotion ? 0 : (CONFIG.zap.duration - ship.stun) * TAU * 2;
      const hard = authority === 0;
      c.globalAlpha = reducedMotion ? 0.85 : (hard ? 0.85 : 0.55) + Math.sin(phase) * 0.15;
      c.beginPath();
      const jitter = reducedMotion ? 0 : Math.floor(time * 14);
      for (const side of SIDES) {
        const j = (k: number): number => reducedMotion ? 0 : (((jitter * 31 + k * 17 + side * 7) % 5) - 2) * 0.8;
        c.moveTo(-12, side * (11 + j(1))); c.lineTo(-5, side * (13 + j(2)));
        c.lineTo(-2, side * (9 + j(3))); c.lineTo(5, side * (12 + j(4)));
        c.lineTo(8, side * (8 + j(5))); c.lineTo(18, side * (6 + j(6)));
      }
      stroke(c, PALETTE.warning, hard ? CONFIG.feedback.silhouetteStroke : CONFIG.feedback.secondaryStroke, false);
      c.globalAlpha = 0.7; c.beginPath();
      c.arc(0, 0, CONFIG.feedback.zapRadius, -Math.PI / 2, -Math.PI / 2 + TAU * ship.stun / CONFIG.zap.duration);
      stroke(c, PALETTE.warning, CONFIG.feedback.secondaryStroke, false);
    }
    c.restore();
    // Stun status tag below the ship. It shares the tag slot with the
    // telegraphs' 'LOCK' tag, which yields to it while the ship is stunned.
    if (playable && ship.stun > 0) {
      c.save(); c.textAlign = 'center';
      text(c, authority === 0 ? 'SHORTED' : 'SPUTTERING', x, y + 36, PALETTE.warning, 11, 700);
      c.restore();
    }
  }
}
