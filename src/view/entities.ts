// Everything that physically exists in the arena: the castle (shield rings,
// segments, energy bands, reactor core, cannon body and recoil), sparks, cannon
// orbs, phase blobs, player shots and ricochets, the player ship with its
// thrust plume, and the ship's ribbon trail. Telegraph cues attached to these
// entities are drawn through EntityOverlays slots (see common.ts).
import { CONFIG, PALETTE, TAU } from '../config';
import { angleDelta, wrap, wrappedDelta, WRAP_STEPS } from '../math';
import { blobAt, sparkAt } from '../threats';
import { reactorPhase, thrustAuthority } from '../game';
import type { Game, GameEvent, Ring, Ship } from '../game';
import { ringBounds, ringAngle, SECTOR_ANGLE } from '../geometry';
import { GRID_CYAN, RING_COLORS, SIDES, stroke, text, traceWarble } from './common';
import type { EntityOverlays, GridImpulse, ViewClock } from './common';

const SPARK_POINTS: readonly (readonly [number, number])[] = [
  [9, 0], [6, -2], [5, -6], [1, -6], [-3, -7], [-5, -4],
  [-9, -1], [-6, 2], [-5, 6], [-1, 6], [3, 7], [5, 4],
];
// Player bolt pellet in shot space (nose at +x): a compact diamond head and a
// short, faint tail, so a held-fire stream (~87 units between bolts) reads as
// separate countable pellets with dark gaps, never one continuous lance.
const BOLT_NOSE = 11;
const BOLT_BACK = 6.5;
const BOLT_HALF = 3.6;
const BOLT_TAIL = 16;
// Ricochet shard: a tumbling scalene triangle (~15 units) with a short warm trail.
const SHARD: readonly (readonly [number, number])[] = [[9, 1], [-5.5, -5.8], [-3, 6.2]];
const SHARD_TAIL = 24;
const SHARD_SPIN = 15;
// Presentation scales of a hunting spark and of a docked one (collision is
// unchanged): docked sparks are drawn larger so each is countable on the rings.
const SPARK_SCALE = 1.22;
const DOCK_SCALE = 1.3;
// Boost ribbon layers: half-width at full taper (arena units), rgb, peak opacity.
// Trail samples (newest first) that leave a boost afterimage of the hull.
const BOOST_GHOSTS = [6, 11, 16] as const;
const BOOST_RIBBON: readonly (readonly [number, string, number])[] = [
  [16, '0, 160, 255', 0.32], [7.5, '50, 215, 255', 0.82], [2.6, '226, 250, 255', 0.95],
];
const ORB_WAKE = 46;
// Presentation scale of a cannon orb (collision radius is unchanged): the
// committed shot reads heavier than the lock lane that announced it.
const ORB_SCALE = 1.3;
// Player bolts within this distance of the ship are drawn after the ship, so
// the hull and its dark pocket never swallow a freshly fired bolt.
const BOLT_SHIP_CLEAR = 34;
// Presentation-only scale of the ship drawing (collision is unchanged).
const SHIP_SCALE = 1.12;
// Opacity of the dark backing under shield segments, per reactor phase.
const RING_BACKING = [0.3, 0.45, 0.68] as const;
// Phase-blob palette: a hot magenta membrane around a dark nucleus (no white).
const BLOB_RIM = '#FF4FD8';
const BLOB_FLASH = '#FF8AEA';
const BLOB_INNER = '#FF9BEA';
const BLOB_COLLAR = '#10031A';
const BLOB_NUCLEUS = '#14021C';
const BLOB_FLINCH = 0.2;
// Presentation scale of a full-health blob (collision radius is unchanged).
const BLOB_SCALE = 1.18;

function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16); const pb = parseInt(b.slice(1), 16);
  const channel = (shift: number): number => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}
// Shield ring stroke and fill colours per reactor phase: each ring keeps its
// own hue but runs warmer as the reactor strains and hot when it is critical.
const RING_TINT: readonly (readonly string[])[] = [
  RING_COLORS,
  RING_COLORS.map((color) => mixHex(color, '#FFA25A', 0.1)),
  RING_COLORS.map((color) => mixHex(color, '#FF6A40', 0.18)),
];
const RING_FILL: readonly (readonly string[])[] = [
  RING_COLORS,
  RING_COLORS.map((color) => mixHex(color, '#FF8A4A', 0.25)),
  RING_COLORS.map((color) => mixHex(color, '#FF4A2A', 0.42)),
];
const HOT_STREAK = '#FFB070';

/** Is the shield segment under world angle `theta` alive? `angle` is the ring's interpolated rotation. */
function segmentAliveAt(ring: Ring, angle: number, theta: number): boolean {
  const sector = Math.floor(wrap(theta - angle, TAU) / SECTOR_ANGLE) % CONFIG.castle.sectors;
  return (ring.segments[sector]?.hp ?? 0) > 0;
}

interface ProjectilePaint {
  boltTail: CanvasGradient; boltGlow: CanvasGradient; boltHead: CanvasGradient;
  shardTrail: CanvasGradient; shardGlow: CanvasGradient; shardBody: CanvasGradient;
  orbWake: CanvasGradient; orbWakeCore: CanvasGradient; orbCore: CanvasGradient;
  sparkHot: CanvasGradient; sparkPocket: CanvasGradient; dockGlow: CanvasGradient; dockBody: CanvasGradient;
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
  private trail: { x: number; y: number; angle: number; boost: boolean }[] = [];
  // Latest reducedMotion preference (drawShots and drawShipTrail are not passed it).
  private reducedMotion = false;
  // Reused per-frame scratch for the boost ribbon's edge samples.
  private readonly ribbonEdge: number[] = [];
  // Latest phase-blob hit: the struck membrane dents toward it and flashes.
  private blobHit = 0;
  private blobHitX = 0;
  private blobHitY = 0;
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
        this.trail.length = 0; this.coreSquash = 0; this.phaseAccent = 0; this.blobHit = 0;
        break;
      case 'blob-hit': this.blobHit = BLOB_FLINCH; this.blobHitX = event.x; this.blobHitY = event.y; break;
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
    this.reducedMotion = reducedMotion;
    this.coreAccent = Math.max(0, this.coreAccent - dt);
    this.weapon = Math.max(0, this.weapon - dt);
    this.cannonRecoil = Math.max(0, this.cannonRecoil - dt);
    this.coreSquash = Math.max(0, this.coreSquash - dt / 0.22);
    this.blobHit = Math.max(0, this.blobHit - dt);
    // Ship ribbon trail sampled in presentation time; broken on wrap jumps.
    if (game.playable && !this.shipDestroyed) {
      const last = this.trail[this.trail.length - 1];
      if (last && Math.hypot(game.ship.x - last.x, game.ship.y - last.y) > 120) this.trail.length = 0;
      const boosting = game.ship.boostTimer > 0;
      // At capacity the evicted point object is recycled, so steady state allocates nothing.
      const point = this.trail.length >= CONFIG.feedback.trail ? this.trail.shift()! : { x: 0, y: 0, angle: 0, boost: false };
      point.x = game.ship.x; point.y = game.ship.y; point.angle = game.ship.angle; point.boost = boosting;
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
    if (!reconstructing) this.ringEnergy(game, alpha, reducedMotion, overlays);
    this.drawCore(game, alpha, reconstructing, visibility, reducedMotion, overlays);
    c.restore();
  }

  private drawRingSegments(game: Game, alpha: number, reconstructing: boolean, visibility: number): void {
    const c = this.ctx;
    const phase = reconstructing ? 0 : reactorPhase(game.coreHealth);
    // Solid dark backing under live segments: the shields read as physical
    // bands even over the reactor glow, which grows with the reactor phase.
    const backing = (RING_BACKING[phase] ?? 0) * visibility;
    const tints = RING_TINT[phase] ?? RING_COLORS;
    const fills = RING_FILL[phase] ?? RING_COLORS;
    // Later fortresses are better armoured: round 2 adds a rim and rivets,
    // round 3+ a second rim and notched plating.
    const armour = Math.min(3, game.round);
    game.rings.forEach((ring, index) => {
      const angle = reconstructing ? (CONFIG.castle.offsets[index] ?? 0) : ringAngle(ring, alpha);
      const { inner, outer } = ringBounds(ring.radius);
      const color = tints[index] ?? PALETTE.shieldOuter;
      const fillColor = fills[index] ?? color;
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
        c.fillStyle = fillColor; c.globalAlpha = (segment.hp === 1 && !reconstructing ? 0.1 : phase === 2 ? 0.27 : 0.22) * visibility; c.fill();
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
      if (armour >= 2) this.ringArmour(ring, angle, inner, outer, color, armour, phase, reconstructing, visibility);
    });
  }

  /** Round 2+: a thin outer rim and rivets per plate; round 3+ adds an inner rim and notches. Castle space. */
  private ringArmour(ring: Ring, angle: number, inner: number, outer: number, color: string, level: number, phase: number, reconstructing: boolean, visibility: number): void {
    const c = this.ctx;
    const rim = outer + 3.4; const innerRim = inner - 3.4;
    c.beginPath();
    for (let sector = 0; sector < CONFIG.castle.sectors; sector++) {
      if (!reconstructing && (ring.segments[sector]?.hp ?? 0) === 0) continue;
      const a = angle + sector * SECTOR_ANGLE + 0.04; const b = a + SECTOR_ANGLE - 0.08;
      c.moveTo(Math.cos(a) * rim, Math.sin(a) * rim); c.arc(0, 0, rim, a, b);
      if (level >= 3) {
        c.moveTo(Math.cos(a) * innerRim, Math.sin(a) * innerRim); c.arc(0, 0, innerRim, a, b);
        for (let notch = 1; notch <= 2; notch++) {
          const theta = angle + (sector + notch / 3) * SECTOR_ANGLE;
          const ct = Math.cos(theta); const st = Math.sin(theta);
          c.moveTo(ct * (outer + 0.5), st * (outer + 0.5)); c.lineTo(ct * (rim + 2.6), st * (rim + 2.6));
        }
      }
    }
    c.globalAlpha = visibility * 0.62; c.strokeStyle = color; c.lineWidth = 1.2; c.stroke();
    c.beginPath();
    for (let sector = 0; sector < CONFIG.castle.sectors; sector++) {
      if (!reconstructing && (ring.segments[sector]?.hp ?? 0) === 0) continue;
      for (let end = 0; end < 2; end++) {
        const theta = angle + (sector + (end === 0 ? 0.15 : 0.85)) * SECTOR_ANGLE;
        const x = Math.cos(theta) * ring.radius; const y = Math.sin(theta) * ring.radius;
        c.moveTo(x + 1.25, y); c.arc(x, y, 1.25, 0, TAU);
      }
    }
    c.globalAlpha = visibility * 0.85; c.fillStyle = phase === 2 ? HOT_STREAK : PALETTE.text; c.fill();
    c.globalAlpha = visibility;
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
    const critical = phase === 2 && !reconstructing;
    const heart = c.createRadialGradient(0, 0, 0, 0, 0, CONFIG.castle.coreRadius + (critical ? 6 : 0));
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

    if (phase === 1 && !reconstructing) {
      // Strained: rotating plasma vents + amber rim flare arcs.
      c.save(); c.rotate((reducedMotion ? 0 : time) * 1.7);
      c.globalAlpha = visibility * (0.48 + 0.42 * beat) * 0.78;
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = i * TAU / 4;
        c.moveTo(Math.cos(a) * (CONFIG.castle.coreRadius + 3), Math.sin(a) * (CONFIG.castle.coreRadius + 3));
        c.lineTo(Math.cos(a + 0.2) * (CONFIG.castle.coreRadius + 12), Math.sin(a + 0.2) * (CONFIG.castle.coreRadius + 12));
      }
      stroke(c, PALETTE.warning, CONFIG.feedback.silhouetteStroke);
      c.globalAlpha = visibility * (0.55 + 0.35 * beat);
      for (let i = 0; i < 3; i++) {
        const startA = i * TAU / 3;
        c.beginPath();
        c.arc(0, 0, CONFIG.castle.coreRadius + 4.5, startA, startA + 0.65);
        stroke(c, PALETTE.warning, 1.8, true);
      }
      c.restore(); c.globalAlpha = visibility;
    }
    // Critical: the armour cage cracks open around an exposed, spiked core.
    if (critical) this.drawArmourCage(beat, visibility, reducedMotion);

    if (this.phaseAccent > 0) {
      c.globalAlpha = visibility * Math.pow(this.phaseAccent / CONFIG.feedback.phase, 2);
      c.beginPath(); c.arc(0, 0, CONFIG.castle.coreRadius + 7, 0, TAU); stroke(c, PALETTE.hostile, CONFIG.feedback.emphasisStroke);
      c.globalAlpha = visibility;
    }
    if (critical) {
      this.drawSpikedCore(heart, beat, visibility, reducedMotion);
    } else {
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
    }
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
      c.fillStyle = locked ? '#FFC48A' : PALETTE.warning;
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
    stroke(c, locked ? '#FFB27A' : PALETTE.warning, 1.2, false);
    c.restore();
  }

  /** Critical reactor: six heavy armour plates rotating around the core, forced apart, hot light at their inner edges. Core space. */
  private drawArmourCage(beat: number, visibility: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const R = CONFIG.castle.coreRadius;
    const push = reducedMotion ? 0.6 : 1.4 * beat;
    const r0 = R + 8 + push; const r1 = R + 14 + push;
    const spin = reducedMotion ? 0.3 : -this.clock.time * 1.25;
    const plates = 6; const span = TAU / plates * 0.6;
    c.beginPath();
    for (let i = 0; i < plates; i++) {
      const a = spin + i * TAU / plates; const b = a + span;
      c.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); c.arc(0, 0, r1, a, b); c.arc(0, 0, r0, b, a, true); c.closePath();
    }
    c.globalAlpha = visibility * 0.95; c.fillStyle = '#1E0A0C'; c.fill();
    c.globalAlpha = visibility; c.lineJoin = 'round'; stroke(c, '#FF6A3C', 1.6, false);
    c.save(); c.globalCompositeOperation = 'lighter';
    c.beginPath();
    for (let i = 0; i < plates; i++) {
      const a = spin + i * TAU / plates;
      c.moveTo(Math.cos(a + 0.06) * r0, Math.sin(a + 0.06) * r0); c.arc(0, 0, r0, a + 0.06, a + span - 0.06);
    }
    c.globalAlpha = visibility * (0.5 + 0.4 * beat); c.strokeStyle = '#FFB060'; c.lineWidth = 2; c.stroke();
    c.restore();
    c.beginPath();
    for (let i = 0; i < plates; i++) {
      const mid = spin + i * TAU / plates + span / 2; const r = (r0 + r1) / 2;
      const x = Math.cos(mid) * r; const y = Math.sin(mid) * r;
      c.moveTo(x + 1.4, y); c.arc(x, y, 1.4, 0, TAU);
    }
    c.globalAlpha = visibility * 0.9; c.fillStyle = HOT_STREAK; c.fill();
    c.globalAlpha = visibility;
  }

  /** Critical reactor: an eight-spiked, fractured core with glowing seams. Core space. */
  private drawSpikedCore(heart: CanvasGradient, beat: number, visibility: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const R = CONFIG.castle.coreRadius;
    const spin = reducedMotion ? 0 : this.clock.time * 0.9;
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = spin + i * TAU / 16;
      const r = i % 2 === 0 ? R + 5 + beat * 1.5 : R - 3.5;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fillStyle = heart; c.fill();
    c.lineJoin = 'miter';
    stroke(c, '#FF5A3C', CONFIG.feedback.emphasisStroke);
    // Fracture seams: dark cracks with a molten thread inside.
    c.save(); c.rotate(spin + 0.2);
    c.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = k * TAU / 4 + (k % 2) * 0.35;
      const ca = Math.cos(a); const sa = Math.sin(a);
      for (let s = 0; s <= 3; s++) {
        const r = 6 + (R - 7) * s / 3;
        const perp = s === 0 ? 0 : (s % 2 === 0 ? -2.2 : 2.2) * (k % 2 === 0 ? 1 : -1);
        const px = ca * r - sa * perp; const py = sa * r + ca * perp;
        if (s === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
    }
    c.globalAlpha = visibility * 0.85; c.strokeStyle = '#3A0A06'; c.lineWidth = 2.4; c.stroke();
    c.globalAlpha = visibility * (0.55 + 0.4 * beat); c.strokeStyle = '#FFD27A'; c.lineWidth = 0.9; c.stroke();
    c.restore();
    c.globalAlpha = visibility;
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

  // Energy bands travel along each ring in its spin direction; a straining
  // reactor adds bands and spins them faster, and a critical one makes the
  // ring edges glow hot, shed embers and arc plasma between the rings.
  // Reversal chevrons are drawn by the ring overlay right after each ring's bands.
  private ringEnergy(game: Game, alpha: number, reducedMotion: boolean, overlays: EntityOverlays): void {
    const c = this.ctx;
    const phase = reactorPhase(game.coreHealth);
    const tints = RING_TINT[phase] ?? RING_COLORS;
    const bands = phase + 2;
    const steps = phase === 0 ? 10 : phase === 1 ? 12 : 13;
    const stepArc = phase === 0 ? 0.05 : phase === 1 ? 0.07 : 0.072;
    const halfArc = Math.max(0.03, stepArc * 0.55);
    const rate = phase === 2 ? 2.5 : phase === 1 ? 1.75 : 1;
    const peak = phase === 2 ? 0.75 : phase === 1 ? 0.62 : 0.5;
    c.save(); c.globalCompositeOperation = 'lighter';
    if (phase === 2) this.plasmaBridges(game, alpha, reducedMotion);
    game.rings.forEach((ring, index) => {
      const color = tints[index] ?? PALETTE.shieldOuter;
      const base = ringAngle(ring, alpha);
      const direction = Math.sign(ring.speed || 1);
      if (phase > 0) this.ringHeat(ring, base, index, phase, direction, reducedMotion);
      const head = this.clock.time * direction * (1.1 + index * 0.25) * rate + index * 2.1;
      c.lineWidth = CONFIG.feedback.emphasisStroke;
      for (let step = 0; step < steps; step++) {
        c.beginPath();
        for (let band = 0; band < bands; band++) {
          const theta = head + band * TAU / bands - direction * step * stepArc;
          if (!segmentAliveAt(ring, base, theta)) continue;
          c.moveTo(Math.cos(theta - halfArc) * ring.radius, Math.sin(theta - halfArc) * ring.radius);
          c.arc(0, 0, ring.radius, theta - halfArc, theta + halfArc);
        }
        c.globalAlpha = peak * (1 - step / steps);
        c.strokeStyle = phase > 0 && step < 3 ? HOT_STREAK : color; c.stroke();
      }
      overlays.drawRingOverlay(game, ring, base, index);
    });
    c.restore();
  }

  /** Strained/critical ring heat: glowing outer edges and, when critical, hot inner edges and shed embers. Additive, castle space. */
  private ringHeat(ring: Ring, angle: number, index: number, phase: number, direction: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const { inner, outer } = ringBounds(ring.radius);
    const time = this.clock.time;
    c.beginPath();
    for (let sector = 0; sector < CONFIG.castle.sectors; sector++) {
      if ((ring.segments[sector]?.hp ?? 0) === 0) continue;
      const a = angle + sector * SECTOR_ANGLE; const b = a + SECTOR_ANGLE;
      c.moveTo(Math.cos(a) * outer, Math.sin(a) * outer); c.arc(0, 0, outer, a, b);
    }
    if (phase === 1) {
      // Strained: a soft warm glow and a crisp amber outer edge over the ring's own hue.
      c.globalAlpha = 0.18; c.strokeStyle = '#FF7A30'; c.lineWidth = 5; c.stroke();
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 0.75; c.strokeStyle = '#FF9A4A'; c.lineWidth = 1.5; c.stroke();
      c.globalCompositeOperation = 'lighter';
      return;
    }
    const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 7 + index * 1.9);
    c.globalAlpha = 0.42 + 0.25 * pulse; c.strokeStyle = '#FF4A28'; c.lineWidth = 4.2; c.stroke();
    c.globalAlpha = 0.72; c.strokeStyle = '#FFBE84'; c.lineWidth = 1.2; c.stroke();
    c.beginPath();
    for (let sector = 0; sector < CONFIG.castle.sectors; sector++) {
      if ((ring.segments[sector]?.hp ?? 0) === 0) continue;
      const a = angle + sector * SECTOR_ANGLE; const b = a + SECTOR_ANGLE;
      c.moveTo(Math.cos(a) * inner, Math.sin(a) * inner); c.arc(0, 0, inner, a, b);
    }
    c.globalAlpha = 0.38 + 0.15 * pulse; c.strokeStyle = '#FF6A3C'; c.lineWidth = 2; c.stroke();
    // Embers peel off the outer edge and lag behind the spin; near ones bright, far ones dim.
    c.lineWidth = 1.8; c.strokeStyle = '#FF9A48';
    for (let pass = 0; pass < 2; pass++) {
      c.beginPath();
      for (let k = 0; k < 8; k++) {
        const seed = k * 2.39996 + index * 1.3;
        const u = reducedMotion ? 0.2 + 0.5 * ((k * 0.37) % 1) : (time * (0.65 + (k % 3) * 0.2) + k * 0.37 + index * 0.21) % 1;
        if ((u < 0.5) !== (pass === 0)) continue;
        if (!segmentAliveAt(ring, angle, angle + seed)) continue;
        const theta = angle + seed - direction * u * 0.22;
        const r0 = outer + 1.5 + u * 19; const r1 = r0 + 1.5 + 3.5 * (1 - u);
        c.moveTo(Math.cos(theta) * r0, Math.sin(theta) * r0);
        c.lineTo(Math.cos(theta + direction * 0.015) * r1, Math.sin(theta + direction * 0.015) * r1);
      }
      c.globalAlpha = pass === 0 ? 0.9 : 0.42; c.stroke();
    }
  }

  /** Critical reactor: flickering plasma arcs jumping the gaps between adjacent live rings. Additive, castle space. */
  private plasmaBridges(game: Game, alpha: number, reducedMotion: boolean): void {
    const c = this.ctx;
    const time = this.clock.time;
    const seed = reducedMotion ? 3 : Math.floor(time * 16);
    c.beginPath();
    for (let gap = 0; gap + 1 < game.rings.length; gap++) {
      const outerRing = game.rings[gap]; const innerRing = game.rings[gap + 1];
      if (!outerRing || !innerRing) continue;
      const outerAngle = ringAngle(outerRing, alpha); const innerAngle = ringAngle(innerRing, alpha);
      const from = ringBounds(innerRing.radius).outer + 0.5;
      const to = ringBounds(outerRing.radius).inner - 0.5;
      for (let j = 0; j < 3; j++) {
        const flick = 0.5 + 0.5 * Math.sin(seed * 12.9898 + j * 78.233 + gap * 37.7);
        if (!reducedMotion && flick < 0.22) continue;
        const theta = j * TAU / 3 + gap * 1.05 + (reducedMotion ? 0 : time * 0.5 * (gap === 0 ? 1 : -1)) + (flick - 0.5) * 0.3;
        if (!segmentAliveAt(innerRing, innerAngle, theta) || !segmentAliveAt(outerRing, outerAngle, theta)) continue;
        const ca = Math.cos(theta); const sa = Math.sin(theta);
        for (let s = 0; s <= 4; s++) {
          const r = from + (to - from) * s / 4;
          const perp = s === 0 || s === 4 ? 0 : Math.sin(seed * 4.7 + j * 7.1 + s * 4.3 + gap * 2.7) * 4.5;
          const px = ca * r - sa * perp; const py = sa * r + ca * perp;
          if (s === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
      }
    }
    c.lineJoin = 'miter';
    c.globalAlpha = 0.5; c.strokeStyle = '#FF5A3C'; c.lineWidth = 3.2; c.stroke();
    c.globalAlpha = 0.9; c.strokeStyle = '#FFE2B8'; c.lineWidth = 1.1; c.stroke();
  }

  /** Cannon orbs, then sparks (each wrapped spark copy followed by its spark overlay). */
  drawThreats(game: Game, alpha: number, reducedMotion: boolean, overlays: EntityOverlays): void {
    if (!game.castleAlive) return;
    const c = this.ctx;
    const R = CONFIG.cannon.orbRadius;
    const paint = this.projectilePaint();
    for (const orb of game.threats.orbs) {
      const x = orb.previous.x + (orb.x - orb.previous.x) * alpha;
      const y = orb.previous.y + (orb.y - orb.previous.y) * alpha;
      const heading = orb.vx !== 0 || orb.vy !== 0 ? Math.atan2(orb.vy, orb.vx) : orb.angle;
      c.save(); c.translate(x, y); c.rotate(heading); c.scale(ORB_SCALE, ORB_SCALE);
      // Heavy hostile plasma slug: broad red wake, dark shell, thick hot outline,
      // white-hot heart (the only white-hot thing in a cannon exchange).
      const wake = reducedMotion ? 1 : 1 + 0.12 * Math.sin(this.clock.time * 36 + orb.id);
      c.globalCompositeOperation = 'lighter';
      c.save(); c.scale(wake, 1);
      c.beginPath(); c.moveTo(0, -R * 1.3); c.lineTo(-ORB_WAKE, 0); c.lineTo(0, R * 1.3); c.closePath();
      c.fillStyle = paint.orbWake; c.fill();
      c.beginPath(); c.moveTo(0, -4.2); c.lineTo(-ORB_WAKE * 0.75, 0); c.lineTo(0, 4.2); c.closePath();
      c.fillStyle = paint.orbWakeCore; c.fill();
      c.restore();
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#17060A'; c.globalAlpha = 0.95;
      c.beginPath(); c.arc(0, 0, R + 5, 0, TAU); c.fill();
      c.globalAlpha = 1;
      c.beginPath(); c.arc(0, 0, R + 3, 0, TAU);
      stroke(c, '#FF4A2E', 2.8);
      c.fillStyle = paint.orbCore;
      c.beginPath(); c.arc(0, 0, R + 0.5, 0, TAU); c.fill();
      c.fillStyle = '#FFFFFF';
      c.beginPath(); c.arc(1.2, 0, 3, 0, TAU); c.fill();
      // Four barbs on the shell make the slug read as a hostile round, not a light.
      const spin = reducedMotion ? 0 : this.clock.time * 7 + orb.id;
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = spin + i * Math.PI / 2;
        c.moveTo(Math.cos(a) * (R + 4.5), Math.sin(a) * (R + 4.5)); c.lineTo(Math.cos(a) * (R + 8), Math.sin(a) * (R + 8));
      }
      c.lineCap = 'round';
      stroke(c, '#FF9A6A', 2.2, false);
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
          // Docked: larger than the hunting form, a clear gold glow over a dark
          // silhouette backing (so it stays countable on hot, reddened rings),
          // a gold plate with a pale heart, and a mount bar on the ring.
          const heat = warningProgress;
          c.globalAlpha = 0.85; c.beginPath();
          c.moveTo(-CONFIG.spark.attachmentOffset, -3.5); c.lineTo(-CONFIG.spark.attachmentOffset, 3.5);
          c.moveTo(-CONFIG.spark.attachmentOffset, 0); c.lineTo(-6, 0);
          c.strokeStyle = '#05060A'; c.lineWidth = 4; c.lineCap = 'round'; c.stroke();
          c.strokeStyle = PALETTE.warning; c.lineWidth = CONFIG.feedback.secondaryStroke; c.stroke();
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = 0.7 + 0.3 * heat; c.fillStyle = paint.dockGlow;
          c.beginPath(); c.arc(0, 0, 20, 0, TAU); c.fill();
          c.globalCompositeOperation = 'source-over';
          c.save(); c.scale(DOCK_SCALE, DOCK_SCALE);
          this.traceSpark(0, 0, scale, true);
          c.lineJoin = 'round';
          c.globalAlpha = 0.9; c.strokeStyle = '#05060A'; c.lineWidth = 4; c.stroke();
          c.fillStyle = '#0A0705'; c.fill();
          c.globalAlpha = 0.62 + 0.3 * heat; c.fillStyle = paint.dockBody; c.fill();
          c.globalAlpha = 1; c.strokeStyle = heat > 0.5 ? '#FFB060' : '#FFD27A'; c.lineWidth = 1.5 + 0.4 * heat; c.stroke();
          this.traceSpark(0, 0, 0.5);
          c.globalAlpha = 0.5; c.strokeStyle = '#6A3A0A'; c.lineWidth = 0.9; c.stroke();
          c.globalAlpha = 1; c.fillStyle = '#FFFBEA';
          c.beginPath(); c.arc(0, 0, 1.9 + 0.6 * heat, 0, TAU); c.fill();
          c.restore();
          c.globalAlpha = 1;
        } else {
          // Hunting: a dark pocket that carves it out of warm washes, hot red
          // afterimages along the flight path and a curved wake, then a dark
          // silhouette ring under a white-hot, red-orange body.
          c.fillStyle = paint.sparkPocket;
          c.beginPath(); c.arc(0, 0, 19, 0, TAU); c.fill();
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
          c.save(); c.scale(SPARK_SCALE, SPARK_SCALE);
          this.traceSpark(0, 0, scale, true);
          c.lineJoin = 'round';
          c.globalAlpha = 0.92; c.strokeStyle = '#06030A'; c.lineWidth = 6; c.stroke();
          c.globalAlpha = 1; c.fillStyle = paint.sparkHot; c.fill();
          c.strokeStyle = '#FF4A26'; c.lineWidth = 1.6; c.stroke();
          this.traceSpark(0, 0, 0.5);
          c.globalAlpha = 0.55; c.strokeStyle = '#7A1A0C'; c.lineWidth = 0.9; c.stroke();
          c.globalAlpha = 1; c.fillStyle = '#FFFFFF';
          c.beginPath(); c.arc(0, 0, 2.6, 0, TAU); c.fill();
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

  /**
   * Phase blobs: a wobbling hot-magenta membrane with a dark nucleus, a dark
   * collar and a six-pip integrity ring. Damage shrinks and dims the blob and
   * cracks its membrane; each hit dents it toward the impact for a moment.
   */
  drawPhaseBlobs(game: Game, alpha: number, reducedMotion: boolean): void {
    if (!game.castleAlive || game.threats.blobs.length === 0) return;
    const c = this.ctx;
    const R = CONFIG.phaseBlob.radius;
    const time = this.clock.time;
    const t = reducedMotion ? 0 : time;
    let halo = this.blobHalo;
    if (!halo) {
      halo = this.blobHalo = c.createRadialGradient(0, 0, R * 0.5, 0, 0, R + 16);
      halo.addColorStop(0, 'rgba(255, 79, 216, 0.7)');
      halo.addColorStop(0.55, 'rgba(217, 107, 255, 0.28)');
      halo.addColorStop(1, 'rgba(217, 107, 255, 0)');
    }
    let body = this.blobFill;
    if (!body) {
      body = this.blobFill = c.createRadialGradient(0, 0, 1, 0, 0, R + 3);
      body.addColorStop(0, '#4A0E5C');
      body.addColorStop(0.5, '#8E1FA2');
      body.addColorStop(0.82, '#DA3ACB');
      body.addColorStop(1, '#FF62DE');
    }
    for (const blob of game.threats.blobs) {
      const pose = blobAt(blob, alpha);
      const remaining = Math.max(0, CONFIG.phaseBlob.lifetime - blob.age);
      const fade = remaining < 0.8 ? Math.max(0.2, remaining / 0.8) : 1;
      const hpRatio = Math.max(0, Math.min(1, blob.hp / CONFIG.phaseBlob.hp));
      const damage = 1 - hpRatio;
      const speed = Math.hypot(blob.vx, blob.vy);
      const speedRatio = Math.min(1.2, speed / CONFIG.phaseBlob.speed);
      let flinch = 0; let dentAngle = 0;
      if (this.blobHit > 0) {
        const dx = this.blobHitX - pose.x; const dy = this.blobHitY - pose.y;
        if (dx * dx + dy * dy < (R + 26) * (R + 26)) { flinch = this.blobHit / BLOB_FLINCH; dentAngle = Math.atan2(dy, dx); }
      }
      const pulse = reducedMotion ? 0 : Math.sin(time * (7 + damage * 6) + blob.id);
      const scale = BLOB_SCALE * (remaining < 0.8 ? 0.65 + 0.35 * fade : 1) * (0.76 + 0.24 * hpRatio) * (1 + 0.05 * pulse) * (1 - 0.1 * flinch);
      c.save(); c.translate(pose.x - Math.cos(dentAngle) * flinch * 2, pose.y - Math.sin(dentAngle) * flinch * 2); c.scale(scale, scale);

      // Wake: fading membrane echoes behind it, spaced by its current speed.
      if (speed > 20) {
        const backX = -blob.vx / speed; const backY = -blob.vy / speed;
        c.strokeStyle = BLOB_RIM; c.lineWidth = 1.6;
        for (let i = 1; i <= 2; i++) {
          const lag = i * (6 + 9 * speedRatio);
          c.globalAlpha = (0.36 / i) * fade * Math.min(1, speedRatio + 0.2);
          c.beginPath(); c.arc(backX * lag, backY * lag, R + 1 - i * 2.5, 0, TAU); c.stroke();
        }
      }
      // Magenta halo (dims as it weakens), then a dark collar that cuts it out of lanes, grid and flashes.
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = (0.22 + 0.28 * hpRatio) * fade;
      c.fillStyle = halo; c.beginPath(); c.arc(0, 0, R + 16, 0, TAU); c.fill();
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 0.85 * fade; c.fillStyle = BLOB_COLLAR;
      c.beginPath(); c.arc(0, 0, R + 5.5, 0, TAU); c.fill();

      // Integrity pips: one per hit point, lost ones dark.
      const pips = CONFIG.phaseBlob.hp; const pipSpan = TAU / pips;
      c.lineCap = 'butt';
      for (let pass = 0; pass < 2; pass++) {
        c.beginPath();
        for (let i = 0; i < pips; i++) {
          if ((i < blob.hp) !== (pass === 0)) continue;
          const a = -Math.PI / 2 + i * pipSpan + 0.13;
          c.moveTo(Math.cos(a) * (R + 9), Math.sin(a) * (R + 9)); c.arc(0, 0, R + 9, a, a + pipSpan - 0.26);
        }
        if (pass === 0) { c.globalAlpha = fade; c.strokeStyle = hpRatio <= 0.34 ? '#FF4F8A' : '#FF7AE6'; c.lineWidth = 2.4; }
        else { c.globalAlpha = 0.7 * fade; c.strokeStyle = '#4A1E58'; c.lineWidth = 1.6; }
        c.stroke();
      }

      // Membrane: wobbles harder as it is chipped down, dents toward a fresh hit.
      this.traceMembrane(R, blob.id * 2.1, t * (1 + damage * 0.5), reducedMotion ? 1 : 2 + damage * 1.6, dentAngle, flinch * 5);
      c.globalAlpha = (0.5 + 0.5 * hpRatio) * fade; c.fillStyle = body; c.fill();
      c.lineJoin = 'round';
      c.globalAlpha = 0.32 * fade; c.strokeStyle = BLOB_RIM; c.lineWidth = 5.5; c.stroke();
      c.globalAlpha = fade; c.strokeStyle = flinch > 0.35 ? BLOB_FLASH : BLOB_RIM; c.lineWidth = 2.5; c.stroke();
      traceWarble(c, R * 0.6, blob.id * 3.7 + 4, -t * 1.2, reducedMotion ? 0.5 : 1.4);
      c.globalAlpha = 0.6 * fade; c.strokeStyle = BLOB_INNER; c.lineWidth = 1.2; c.stroke();

      // Cracks: one dark fissure per lost hit point, from the nucleus out to the membrane.
      const cracks = Math.min(5, CONFIG.phaseBlob.hp - Math.max(0, blob.hp));
      if (cracks > 0) {
        c.beginPath();
        for (let k = 0; k < cracks; k++) {
          const a = blob.id * 0.9 + k * TAU / 5 + 0.4;
          const ca = Math.cos(a); const sa = Math.sin(a);
          for (let s = 0; s <= 3; s++) {
            const r = 5 + (R - 4.5) * s / 3;
            const perp = s === 0 ? 0 : (s % 2 === 0 ? -1.8 : 1.8);
            if (s === 0) c.moveTo(ca * r - sa * perp, sa * r + ca * perp); else c.lineTo(ca * r - sa * perp, sa * r + ca * perp);
          }
        }
        c.lineJoin = 'miter';
        c.globalAlpha = 0.9 * fade; c.strokeStyle = BLOB_COLLAR; c.lineWidth = 2.1; c.stroke();
        c.globalAlpha = 0.65 * fade; c.strokeStyle = BLOB_FLASH; c.lineWidth = 0.7; c.stroke();
      }

      // Dark nucleus leaning toward its hunt bearing, kicked back by a hit.
      const nx = Math.cos(pose.angle) * 2.5 - Math.cos(dentAngle) * flinch * 2;
      const ny = Math.sin(pose.angle) * 2.5 - Math.sin(dentAngle) * flinch * 2;
      c.globalAlpha = fade; c.fillStyle = BLOB_NUCLEUS;
      c.beginPath(); c.arc(nx, ny, 5.2 - damage * 0.8, 0, TAU); c.fill();
      c.strokeStyle = '#FF7AF0'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = BLOB_FLASH; c.globalAlpha = 0.9 * fade;
      c.beginPath(); c.arc(nx - 1.6, ny - 1.6, 1.1, 0, TAU); c.fill();
      c.restore();
    }
  }

  /** Closed wobbling membrane contour; `dent` pushes it in around `dentAngle`. */
  private traceMembrane(radius: number, seed: number, time: number, amp: number, dentAngle: number, dent: number): void {
    const c = this.ctx;
    const steps = 28;
    c.beginPath();
    for (let i = 0; i <= steps; i++) {
      const theta = (i / steps) * TAU;
      let r = radius + amp * (Math.sin(theta * 3 + time * 8 + seed) * 0.65 + Math.cos(theta * 5 - time * 11 + seed * 1.7) * 0.35);
      if (dent > 0) {
        const facing = Math.cos(theta - dentAngle);
        if (facing > 0) r -= dent * facing * facing * facing;
      }
      if (i === 0) c.moveTo(Math.cos(theta) * r, Math.sin(theta) * r); else c.lineTo(Math.cos(theta) * r, Math.sin(theta) * r);
    }
    c.closePath();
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
    const radial = (x: number, r: number, stops: readonly (readonly [number, string])[]): CanvasGradient => {
      const g = c.createRadialGradient(x, 0, 0, 0, 0, r);
      for (const [at, color] of stops) g.addColorStop(at, color);
      return g;
    };
    this.projectiles = {
      // Bolt: a short faint tail (origin at the head's back) and a tight halo around the head.
      boltTail: linear(0, -BOLT_TAIL, [[0, 'rgba(30, 210, 255, 0.7)'], [0.35, 'rgba(0, 175, 255, 0.3)'], [1, 'rgba(0, 140, 255, 0)']]),
      boltGlow: radial(2, 15, [[0, 'rgba(40, 215, 255, 0.95)'], [0.4, 'rgba(0, 195, 255, 0.4)'], [1, 'rgba(0, 160, 255, 0)']]),
      boltHead: linear(BOLT_NOSE, -BOLT_BACK, [[0, '#D8FBFF'], [0.3, '#38E0FF'], [1, '#00A8F0']]),
      // Ricochet shard: warm amber-gold trail, halo and a white-hot heart.
      shardTrail: linear(1, -SHARD_TAIL, [[0, 'rgba(255, 190, 70, 0.85)'], [0.4, 'rgba(255, 140, 30, 0.4)'], [1, 'rgba(255, 100, 10, 0)']]),
      shardGlow: radial(0, 15, [[0, 'rgba(255, 170, 50, 0.6)'], [0.45, 'rgba(255, 130, 30, 0.22)'], [1, 'rgba(255, 110, 10, 0)']]),
      shardBody: radial(0.4, 9, [[0, '#FFF4C8'], [0.16, '#FFD860'], [0.5, '#FFAA22'], [1, '#E87A0E']]),
      orbWake: linear(-CONFIG.cannon.orbRadius, -ORB_WAKE, [[0, 'rgba(255, 92, 54, 1)'], [0.45, 'rgba(255, 64, 40, 0.55)'], [1, 'rgba(255, 50, 35, 0)']]),
      orbWakeCore: linear(-CONFIG.cannon.orbRadius, -ORB_WAKE * 0.75, [[0, 'rgba(255, 220, 170, 1)'], [0.5, 'rgba(255, 150, 80, 0.6)'], [1, 'rgba(255, 120, 60, 0)']]),
      orbCore: radial(1.2, CONFIG.cannon.orbRadius, [[0, '#FFFFFF'], [0.3, '#FFD9A0'], [0.55, '#FF8A4E'], [0.8, '#FF4A2E'], [1, '#C01E16']]),
      // Pursuing spark: white-hot heart through yellow to red-orange spikes.
      sparkHot: radial(0, 9.5, [[0, '#FFFFFF'], [0.24, '#FFF0B0'], [0.5, '#FF9A40'], [0.8, '#FF5A28'], [1, '#E8381C']]),
      sparkPocket: radial(0, 19, [[0, 'rgba(5, 3, 9, 0.88)'], [0.55, 'rgba(5, 3, 9, 0.55)'], [1, 'rgba(5, 3, 9, 0)']]),
      // Docked spark: a clear gold glow and a gold plate with a pale heart.
      dockGlow: radial(0, 20, [[0, 'rgba(255, 214, 120, 0.7)'], [0.4, 'rgba(255, 180, 70, 0.3)'], [1, 'rgba(255, 160, 50, 0)']]),
      dockBody: radial(0, 9.5, [[0, '#FFF6D6'], [0.35, '#FFD27A'], [0.75, '#E6A23A'], [1, '#B8741E']]),
    };
    return this.projectiles;
  }

  /**
   * Player shots and ricochets. Each primary bolt is a compact, saturated-cyan
   * diamond pellet with a white-cyan heart, a thin dark rim and a short faint
   * tail that stops well short of the next bolt, so a held-fire stream reads
   * as separate pellets. Ricochets are their own class: tumbling amber-gold
   * triangular shards with a warm trail. Bolts close to the ship are left to
   * drawShip, which draws them over the hull.
   */
  drawShots(game: Game, alpha: number): void {
    if (game.shots.length === 0) return;
    this.drawShotLayer(game, alpha, false);
  }

  /** One layered pass over the shots: `nearShip` selects the bolts drawShip owns (ricochets always go in the main pass). */
  private drawShotLayer(game: Game, alpha: number, nearShip: boolean): void {
    const c = this.ctx;
    const paint = this.projectilePaint();
    const shipShown = !this.shipDestroyed;
    const shipAlpha = game.playable ? alpha : 1;
    const shipX = game.ship.previous.x + wrappedDelta(game.ship.previous.x, game.ship.x, CONFIG.arena.width) * shipAlpha;
    const shipY = game.ship.previous.y + wrappedDelta(game.ship.previous.y, game.ship.y, CONFIG.arena.height) * shipAlpha;
    // Bolt tail length factor for this pass, or 0 when the shot is not in it.
    const tailOf = (shot: Game['shots'][number]): number => {
      if (shot.ricochet) return nearShip ? 0 : 1;
      const stretch = this.boltStretch(shot.vx, shot.vy);
      if (!shipShown) return nearShip ? 0 : stretch;
      const distance = Math.hypot(shot.x - shipX, shot.y - shipY);
      if ((distance < BOLT_SHIP_CLEAR) !== nearShip) return 0;
      // Near the ship the tail stops short of the hull, so the pellet leaves the nose.
      return nearShip ? Math.min(stretch, Math.max(0.05, (distance - 18) / BOLT_TAIL)) : stretch;
    };
    c.save();
    const world = c.getTransform();
    // Pass 1 (additive): shard trails and halos, bolt halos and tails.
    c.globalCompositeOperation = 'lighter';
    for (const shot of game.shots) {
      const tail = tailOf(shot); if (tail === 0) continue;
      c.setTransform(world); this.shotSpace(shot, alpha);
      if (shot.ricochet) {
        const life = this.shardLife(shot);
        c.globalAlpha = 0.45 + 0.55 * life;
        c.beginPath(); c.moveTo(1, -3.2); c.lineTo(-SHARD_TAIL * (0.5 + 0.5 * life), 0); c.lineTo(1, 3.2); c.closePath();
        c.fillStyle = paint.shardTrail; c.fill();
        c.beginPath(); c.arc(0, 0, 15, 0, TAU);
        c.fillStyle = paint.shardGlow; c.fill();
        continue;
      }
      c.globalAlpha = 1;
      c.save(); c.scale(1.4, 1);
      c.beginPath(); c.arc(0, 0, 15, 0, TAU);
      c.fillStyle = paint.boltGlow; c.fill();
      c.restore();
      c.save(); c.translate(-BOLT_BACK + 1.5, 0); c.scale(tail, 1);
      c.beginPath(); c.moveTo(0, -1.6); c.lineTo(-BOLT_TAIL, 0); c.lineTo(0, 1.6); c.closePath();
      c.fillStyle = paint.boltTail; c.fill();
      c.restore();
    }
    // Pass 2 (source-over): a thin dark rim around every head and shard.
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = '#02060C'; c.lineJoin = 'round';
    for (const shot of game.shots) {
      const tail = tailOf(shot); if (tail === 0) continue;
      c.setTransform(world); this.shotSpace(shot, alpha);
      if (shot.ricochet) {
        const life = this.shardLife(shot);
        this.shardSpace(shot, life);
        this.traceShard();
        c.globalAlpha = 0.92 * (0.55 + 0.45 * life); c.lineWidth = 3.6; c.stroke();
        continue;
      }
      this.traceBolt(BOLT_NOSE, BOLT_BACK, BOLT_HALF);
      c.globalAlpha = 0.92; c.lineWidth = 3; c.stroke();
    }
    // Pass 3 (source-over): solid shard bodies, then the bolt heads on top.
    for (let pass = 0; pass < 2; pass++) {
      for (const shot of game.shots) {
        if (shot.ricochet !== (pass === 0)) continue;
        const tail = tailOf(shot); if (tail === 0) continue;
        c.setTransform(world); this.shotSpace(shot, alpha);
        if (shot.ricochet) {
          const life = this.shardLife(shot);
          this.shardSpace(shot, life);
          this.traceShard();
          c.globalAlpha = 0.55 + 0.45 * life;
          c.fillStyle = paint.shardBody; c.fill();
          c.strokeStyle = '#FFD870'; c.lineWidth = 1.1; c.stroke();
          continue;
        }
        c.globalAlpha = 1;
        this.traceBolt(BOLT_NOSE, BOLT_BACK, BOLT_HALF);
        c.fillStyle = paint.boltHead; c.fill();
        this.traceBolt(BOLT_NOSE - 2.6, BOLT_BACK - 2.8, BOLT_HALF * 0.42);
        c.fillStyle = '#F2FEFF'; c.fill();
      }
    }
    c.restore();
  }

  /** Remaining ricochet life, 1 when spawned and 0 when it expires. */
  private shardLife(shot: Game['shots'][number]): number {
    return Math.max(0, Math.min(1, shot.life / CONFIG.ricochet.lifetime));
  }

  /** From shot space into the shard's tumbling space: spin plus a flip squash, shrinking slightly as it expires. */
  private shardSpace(shot: Game['shots'][number], life: number): void {
    const c = this.ctx;
    const flip = shot.id % 2 === 0 ? 1 : -1;
    const seed = shot.id * 2.39996;
    const time = this.reducedMotion ? 0 : this.clock.time;
    c.rotate(seed + time * SHARD_SPIN * flip);
    const size = 0.9 + 0.1 * life;
    c.scale(size, size * (this.reducedMotion ? 0.85 : 0.7 + 0.3 * Math.abs(Math.cos(time * 11 + seed))));
  }

  /** Diamond bolt head path in shot space: nose at +nose, back point at -back. */
  private traceBolt(nose: number, back: number, half: number): void {
    const c = this.ctx;
    c.beginPath(); c.moveTo(nose, 0); c.lineTo(0.5, -half); c.lineTo(-back, 0); c.lineTo(0.5, half); c.closePath();
  }

  /** Ricochet shard triangle in shard space. */
  private traceShard(): void {
    const c = this.ctx;
    c.beginPath();
    for (let i = 0; i < SHARD.length; i++) {
      const point = SHARD[i]!;
      if (i === 0) c.moveTo(point[0], point[1]); else c.lineTo(point[0], point[1]);
    }
    c.closePath();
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

  /**
   * Additive ribbon behind the ship: a subtle tapering hairline normally, and
   * along boosted samples (while boosting and until they age out) a bold,
   * bright cyan ribbon that tapers toward its tail.
   */
  drawShipTrail(): void {
    const trail = this.trail; if (trail.length < 2) return;
    const c = this.ctx;
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    c.strokeStyle = PALETTE.playerAccent;
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1]!; const b = trail[i]!;
      if (a.boost && b.boost) continue;
      const t = i / trail.length;
      c.globalAlpha = 0.38 * t * t; c.lineWidth = 1.2 + 3.2 * t;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    }
    let from = -1;
    for (let i = 0; i <= trail.length; i++) {
      const boosted = i < trail.length && trail[i]!.boost;
      if (boosted && from < 0) from = i;
      else if (!boosted && from >= 0) { if (i - from >= 2) this.boostRibbon(from, i - 1); from = -1; }
    }
    // Boost afterimages: fading hull outlines left along the boosted path.
    c.lineJoin = 'round'; c.strokeStyle = PALETTE.playerAccent; c.lineWidth = 1.6;
    for (const lag of BOOST_GHOSTS) {
      const point = trail[trail.length - 1 - lag];
      if (!point) break;
      if (!point.boost) continue;
      c.save(); c.translate(point.x, point.y); c.rotate(point.angle); c.scale(SHIP_SCALE, SHIP_SCALE);
      c.beginPath(); c.moveTo(-10.5, -11.2); c.lineTo(21, 0); c.lineTo(-10.5, 11.2); c.lineTo(-7.5, 0); c.closePath();
      c.globalAlpha = 0.42 * (1 - lag / 20); c.stroke();
      c.restore();
    }
    c.restore();
  }

  /** One contiguous run of boosted trail samples as layered, tapered ribbon polygons. Additive, arena space. */
  private boostRibbon(from: number, to: number): void {
    const c = this.ctx; const trail = this.trail;
    const last = trail.length - 1;
    const tail = trail[from]!; const head = trail[to]!;
    if (Math.hypot(head.x - tail.x, head.y - tail.y) < 4) return;
    // Per sample: x, y, unit normal, taper (0..1). Tapers to a point at the
    // old end, and briefly at the new end once the boost has ended.
    const edge = this.ribbonEdge; edge.length = 0;
    let nx = 0; let ny = 0;
    for (let i = from; i <= to; i++) {
      const prev = trail[Math.max(from, i - 1)]!; const next = trail[Math.min(to, i + 1)]!;
      const dx = next.x - prev.x; const dy = next.y - prev.y; const length = Math.hypot(dx, dy);
      if (length > 1e-3) { nx = -dy / length; ny = dx / length; }
      let taper = Math.pow(i / last, 0.45) * Math.min(1, (i - from) / 3);
      if (to < last) taper *= Math.min(1, (to - i) / 2 + 0.25);
      const point = trail[i]!;
      edge.push(point.x, point.y, nx, ny, taper);
    }
    const fadeFrom = 0.2 + 0.8 * from / last; const fadeTo = 0.2 + 0.8 * to / last;
    for (const [width, rgb, peak] of BOOST_RIBBON) {
      const paint = c.createLinearGradient(tail.x, tail.y, head.x, head.y);
      paint.addColorStop(0, `rgba(${rgb}, ${(peak * fadeFrom).toFixed(3)})`);
      paint.addColorStop(1, `rgba(${rgb}, ${(peak * fadeTo).toFixed(3)})`);
      c.beginPath();
      for (let k = 0; k < edge.length; k += 5) {
        const w = width * edge[k + 4]!;
        const px = edge[k]! + edge[k + 2]! * w; const py = edge[k + 1]! + edge[k + 3]! * w;
        if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      for (let k = edge.length - 5; k >= 0; k -= 5) {
        const w = width * edge[k + 4]!;
        c.lineTo(edge[k]! - edge[k + 2]! * w, edge[k + 1]! - edge[k + 3]! * w);
      }
      c.closePath();
      c.globalAlpha = 1; c.fillStyle = paint; c.fill();
    }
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
        this.drawShipCopy(wx, wy, ship, game.playable, game.state === 'castle-destroyed', reducedMotion);
        overlays.drawShipOverlay(wx, wy, game, reducedMotion);
      }
    }
    // Fresh bolts at the nose go over the hull instead of under it.
    if (game.shots.length > 0) this.drawShotLayer(game, alpha, true);
  }

  private drawShipCopy(x: number, y: number, ship: Ship, playable: boolean, exposed: boolean, reducedMotion: boolean): void {
    const c = this.ctx;
    const time = this.clock.time;
    c.save(); c.translate(x, y); c.rotate(ship.angle);
    // Drawn slightly larger than the collision hull so the player is the first
    // thing the eye finds; the collision triangle stays inside the visible hull.
    c.scale(SHIP_SCALE, SHIP_SCALE);
    // Figure-ground: a dark pocket carves the ship out of grid, lanes, bloom
    // and debris; it widens during the castle-kill climax.
    let pocket = this.shipPocket;
    if (!pocket) {
      pocket = this.shipPocket = c.createRadialGradient(2, 0, 4, 2, 0, 27);
      pocket.addColorStop(0, 'rgba(3, 6, 12, 0.93)'); pocket.addColorStop(0.55, 'rgba(3, 6, 12, 0.66)');
      pocket.addColorStop(1, 'rgba(3, 6, 12, 0)');
    }
    c.fillStyle = pocket;
    if (exposed) { c.save(); c.scale(1.4, 1.4); c.beginPath(); c.arc(2, 0, 27, 0, TAU); c.fill(); c.restore(); }
    c.beginPath(); c.arc(2, 0, 27, 0, TAU); c.fill();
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
    // Outer contrast rim: an electric-cyan echo of the hull over a dark keyline,
    // so it stays crisp over white-hot flashes and debris (presentation only;
    // collision still uses the 85% triangle inside the visible hull below).
    c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-10.5, -11.2); c.lineTo(21, 0); c.lineTo(-10.5, 11.2);
    c.lineTo(-7.5, 0); c.closePath();
    c.save(); c.globalCompositeOperation = 'lighter';
    c.strokeStyle = PALETTE.playerAccent; c.globalAlpha = exposed ? 0.45 : 0.3; c.lineWidth = 7; c.stroke();
    c.restore();
    c.strokeStyle = '#02070D'; c.globalAlpha = 0.9; c.lineWidth = 3.6; c.stroke();
    c.strokeStyle = PALETTE.playerAccent; c.globalAlpha = 1; c.lineWidth = exposed ? 2.3 : 2; c.stroke();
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
