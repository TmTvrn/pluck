// "Harm is coming" cues. Every committed attack paints a danger lane as wide
// as what it fires, from the muzzle to the arena edge, plus a countdown that
// closes on the moment of release. Each threat keeps its own colour family:
//  - Core cannon (hostile orange): converging dashed rails while it charges;
//    once locked, a solid orb-wide corridor (three for a spread) whose hot
//    fill and beam sweep outward from the muzzle, outward chevrons, and a
//    "closing jaws" dial around the muzzle.
//  - Phase blob (violet): a blob-wide lane, dashed and wavering while it
//    tracks the ship; once locked, solid edges, a fill sweeping outward and
//    pulsing chevrons. A closing countdown ring circles the core, and the
//    ship wears target brackets and a LOCK badge.
//  - Ring reversal (warning gold): arc-arrows running along each ring in the
//    new spin direction and a REVERSING countdown badge beside the castle.
// Plus ring rebuild/discharge warnings, spark pre-detach chevrons and the
// screen-edge danger vignette.
//
// Lanes (fills, beams, rails, edges, chevrons) draw under the entities
// (drawUnderEntities), so the ship, its bolts and projectiles stay crisp on
// top of them; only sweep fronts (gapped around the ship), dials, countdown
// rings and badges draw above (drawWorld). Cues attached to an entity are
// drawn through the EntityOverlays slots that EntitiesView calls.
import { CONFIG, PALETTE, TAU } from '../config';
import { angleDelta } from '../math';
import type { Game, GameEvent, Ring } from '../game';
import type { Cannon, PhaseLauncher, Spark } from '../threats';
import { ringBounds, SECTOR_ANGLE } from '../geometry';
import { font, NO_DASH, RING_COLORS, SIDES, stroke, traceWarble } from './common';
import type { EntityOverlays, ViewClock } from './common';

const RAIL_DASH = [8, 6];
const LANE_DASH = [11, 7];
const REBUILD_DASH = [5, 5];
// Hot accents of the two hostile families, kept warm (cannon) or violet
// (phase) so nothing reads as the player's cool-white fire.
const HOSTILE_HOT = '#FFD9B0';
const HOSTILE_FRONT = '#FFEAD2';
const HOSTILE_FILL = '#FF9A5C';
const PHASE_HOT = '#F7CCFF';
const PHASE_INK = '#F2C6FF';
const WARNING_INK = '#FFE6B0';
const BADGE_PLATE = 'rgba(12, 8, 20, 0.88)';
const BADGE_DARK = '#16061E';
// Lanes run past the arena edge so camera shake and zoom never show their end.
const EDGE_MARGIN = 28;
// Spread corridors open out only once the prongs have separated.
const SNIPER_TAPER = 26;
const SPREAD_TAPER = 58;
const SINGLE_PRONG = [0] as const;
const SPREAD_PRONGS = [0, -CONFIG.cannon.spreadAngle, CONFIG.cannon.spreadAngle] as const;
const CANNON_LOCK_AT = CONFIG.cannon.charge - CONFIG.cannon.lockedDuration;
const PHASE_LOCK_AT = CONFIG.phaseBlob.warning - CONFIG.phaseBlob.lockedDuration;
// Reversal arc-arrows sit in the gap just outside each ring's band.
const REVERSE_ARROWS = 3;
const REVERSE_GAP = CONFIG.castle.thickness / 2 + 7;
// Markers drawn above the entities keep this clear radius around the ship.
const SHIP_CLEAR = 22;

function clamp01(value: number): number { return value < 0 ? 0 : value > 1 ? 1 : value; }

/** Distance from the core to the arena edge along `angle`, in arena units. */
function edgeDistance(angle: number): number {
  const dx = Math.cos(angle); const dy = Math.sin(angle);
  const cx = CONFIG.castle.x; const cy = CONFIG.castle.y;
  const xd = dx > 1e-6 ? (CONFIG.arena.width - cx) / dx : dx < -1e-6 ? -cx / dx : Infinity;
  const yd = dy > 1e-6 ? (CONFIG.arena.height - cy) / dy : dy < -1e-6 ? -cy / dy : Infinity;
  return Math.min(xd, yd) + EDGE_MARGIN;
}

function cannonAngle(cannon: Cannon, alpha: number): number {
  return cannon.mode === 'locked' ? cannon.angle : cannon.previousAngle + angleDelta(cannon.previousAngle, cannon.angle) * alpha;
}

function phaseAngle(phase: PhaseLauncher, alpha: number): number {
  return phase.mode === 'locked' ? phase.angle : phase.previousAngle + angleDelta(phase.previousAngle, phase.angle) * alpha;
}

/** Trace a lane along +x from `start` to `end`, `half` wide, opening from a point over `taper` units. */
function traceLane(c: CanvasRenderingContext2D, start: number, end: number, half: number, taper: number): void {
  c.beginPath();
  if (end <= start) return;
  const open = Math.min(end, start + taper);
  const width = taper > 0 ? half * (open - start) / taper : half;
  c.moveTo(start, 0); c.lineTo(open, -width);
  if (end > open) { c.lineTo(end, -half); c.lineTo(end, half); }
  c.lineTo(open, width); c.closePath();
}

/** True when the point `distance` along `heading` from the core lies within `clear` units of the ship. */
function nearShip(game: Game, heading: number, distance: number, clear: number): boolean {
  const dx = CONFIG.castle.x + Math.cos(heading) * distance - game.ship.x;
  const dy = CONFIG.castle.y + Math.sin(heading) * distance - game.ship.y;
  return dx * dx + dy * dy < clear * clear;
}

function ringAlive(ring: Ring): boolean {
  for (const segment of ring.segments) if (segment.hp > 0) return true;
  return false;
}

export class TelegraphsView implements EntityOverlays {
  private rebuildAccents = CONFIG.castle.ringRadii.map(() => 0);
  private dischargeAccents = CONFIG.castle.ringRadii.map(() => 0);
  // Fixed-geometry vignette gradients, built on first use.
  private dangerRed: CanvasGradient | undefined;
  private dangerViolet: CanvasGradient | undefined;
  private dangerGold: CanvasGradient | undefined;
  // drawRingOverlay has no reducedMotion argument: drawUnderEntities runs
  // right before the castle every frame and records it here.
  private reducedMotion = false;

  constructor(private readonly ctx: CanvasRenderingContext2D, private readonly clock: ViewClock) {}

  onEvent(event: GameEvent): void {
    if (event.type === 'reset') {
      this.rebuildAccents.fill(0); this.dischargeAccents.fill(0);
    } else if (event.type === 'discharge') {
      this.dischargeAccents[event.ring] = CONFIG.feedback.discharge;
    } else if (event.type === 'castle-kill') {
      this.rebuildAccents.fill(0);
    } else if (event.type === 'rebuilt') {
      this.rebuildAccents[event.ring] = CONFIG.feedback.rebuildAccent;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.rebuildAccents.length; i++) this.rebuildAccents[i] = Math.max(0, (this.rebuildAccents[i] ?? 0) - dt);
    for (let i = 0; i < this.dischargeAccents.length; i++) this.dischargeAccents[i] = Math.max(0, (this.dischargeAccents[i] ?? 0) - dt);
  }

  /** Arena space under the camera, after the gravity field and before the castle: the cannon and phase lanes. */
  drawUnderEntities(game: Game, alpha: number, reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion;
    if (!game.castleAlive) return;
    this.cannonZone(game, alpha, reducedMotion);
    this.phaseZone(game, alpha, reducedMotion);
  }

  // ---- EntityOverlays ---------------------------------------------------

  /**
   * Pre-reversal arc-arrows (warning gold) gliding along just outside each
   * ring in its incoming spin direction; they grow as the flip nears and dim
   * where they would cross an active cannon or phase lane.
   */
  drawRingOverlay(game: Game, ring: Ring, angle: number, index: number): void {
    if (!(game.castleAlive && game.playable && game.reverseWarned)) return;
    const c = this.ctx;
    const reducedMotion = this.reducedMotion;
    const near = clamp01(1 - game.reverseTimer / CONFIG.castle.reverseWarning);
    const direction = -Math.sign(ring.speed || 1);
    const radius = ring.radius + REVERSE_GAP;
    const span = 0.34 + 0.2 * near;
    const glide = reducedMotion ? 0 : this.clock.time * 1.8 * direction;
    const blink = reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(this.clock.time * 18);
    const cannon = game.threats.cannon;
    const cannonLive = cannon.mode === 'charging' || cannon.mode === 'locked';
    const cannonReach = cannon.pattern === 2 ? 0.5 + CONFIG.cannon.spreadAngle : 0.42;
    const phase = game.threats.phase;
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    for (let i = 0; i < REVERSE_ARROWS; i++) {
      const mid = angle + index * 0.9 + i * TAU / REVERSE_ARROWS + glide;
      let fade = 1;
      if (cannonLive && Math.abs(angleDelta(mid, cannon.angle)) < cannonReach) fade = 0.22;
      if (phase.mode !== 'idle' && Math.abs(angleDelta(mid, phase.angle)) < 0.4) fade = 0.22;
      const head = mid + direction * span / 2;
      const tail = mid - direction * span / 2;
      // Comet-style arc body: brightest at the head.
      for (let piece = 0; piece < 3; piece++) {
        const from = tail + (head - tail) * piece / 3;
        const to = tail + (head - tail) * (piece + 1) / 3;
        c.beginPath(); c.arc(0, 0, radius, Math.min(from, to), Math.max(from, to));
        c.globalAlpha = fade * blink * (0.35 + 0.3 * piece);
        c.strokeStyle = PALETTE.warning; c.lineWidth = 5.5; c.globalAlpha *= 0.4; c.stroke();
        c.globalAlpha = fade * blink * (0.35 + 0.3 * piece);
        c.strokeStyle = WARNING_INK; c.lineWidth = 2.25; c.stroke();
      }
      // Arrowhead pointing along the new direction of travel.
      const ca = Math.cos(head); const sa = Math.sin(head);
      const hx = ca * radius; const hy = sa * radius;
      const tx = -sa * direction; const ty = ca * direction;
      c.beginPath();
      c.moveTo(hx - tx * 4 + ca * 5.5, hy - ty * 4 + sa * 5.5);
      c.lineTo(hx + tx * 4, hy + ty * 4);
      c.lineTo(hx - tx * 4 - ca * 5.5, hy - ty * 4 - sa * 5.5);
      c.globalAlpha = fade * blink * 0.45; c.strokeStyle = PALETTE.warning; c.lineWidth = 6; c.stroke();
      c.globalAlpha = fade * blink; c.strokeStyle = WARNING_INK; c.lineWidth = 2.5; c.stroke();
    }
    c.restore();
  }

  /** Phase charge building around the core while the ship camps (the launch itself has its own countdown ring). */
  drawCoreOverlay(game: Game): void {
    const phase = game.threats.phase;
    if (phase.mode !== 'idle' || phase.charge <= 0.15) return;
    const c = this.ctx;
    c.globalAlpha = 0.3 + phase.charge * 0.65;
    c.beginPath(); c.arc(0, 0, CONFIG.castle.coreRadius + 4, -Math.PI / 2, -Math.PI / 2 + TAU * phase.charge);
    stroke(c, PALETTE.phase, CONFIG.feedback.silhouetteStroke, false);
  }

  /** Inward chevrons above and below a spark that is about to detach. */
  drawSparkOverlay(spark: Spark, reducedMotion: boolean): void {
    if (!spark.warning) return;
    const c = this.ctx;
    const warningProgress = Math.max(0, 1 - spark.remaining / CONFIG.spark.warning);
    const offset = 13 - (reducedMotion ? 0 : warningProgress * 2);
    c.beginPath();
    for (const side of SIDES) {
      c.moveTo(-4, side * offset); c.lineTo(0, side * (offset - 3)); c.lineTo(4, side * offset);
    }
    stroke(c, PALETTE.warning, CONFIG.feedback.silhouetteStroke, false);
  }

  /**
   * Phase targeting on the ship: brackets that close in while camping builds
   * the charge, then tight target brackets and a LOCK badge (with a countdown
   * bar) for the whole launch wind-up. The badge turns solid once the lane locks.
   */
  drawShipOverlay(x: number, y: number, game: Game, reducedMotion: boolean): void {
    if (!game.playable || !game.castleAlive) return;
    const phase = game.threats.phase;
    if (phase.mode === 'idle' && phase.charge <= 0.35) return;
    const c = this.ctx;
    c.save(); c.globalCompositeOperation = 'source-over'; c.lineCap = 'round'; c.lineJoin = 'round';
    const badgeY = y < 52 ? y + 54 : y - 34;
    if (phase.mode !== 'idle') {
      const locked = phase.mode === 'locked';
      const remaining = 1 - clamp01(phase.elapsed / CONFIG.phaseBlob.warning);
      const breathe = locked || reducedMotion ? 0 : 1.5 * Math.sin(this.clock.time * 26);
      this.brackets(x, y, 19 + breathe, locked ? PHASE_HOT : PALETTE.phase, 2.25, 1, 0);
      this.badge(x, badgeY, 'LOCK', PALETTE.phase, locked, remaining, PHASE_INK, 11);
    } else {
      const k = (phase.charge - 0.35) / 0.65;
      this.brackets(x, y, 19 + (1 - k) * 16, PALETTE.phase, k > 0.6 ? 2 : 1.5, 0.3 + 0.65 * k, reducedMotion ? 0 : (1 - k) * Math.PI / 4);
      if (phase.charge > 0.75) this.badge(x, badgeY, 'LOCK', PALETTE.phase, false, k, PHASE_INK, 11);
    }
    c.restore();
  }

  private brackets(x: number, y: number, radius: number, color: string, width: number, alpha: number, rotation: number): void {
    const c = this.ctx;
    const arm = 6;
    c.save(); c.translate(x, y); if (rotation !== 0) c.rotate(rotation);
    c.globalAlpha = alpha;
    c.beginPath();
    for (const sx of SIDES) {
      for (const sy of SIDES) {
        c.moveTo(sx * radius, sy * (radius - arm)); c.lineTo(sx * radius, sy * radius); c.lineTo(sx * (radius - arm), sy * radius);
      }
    }
    stroke(c, color, width, true);
    c.restore();
  }

  /**
   * A crisp status pill: dark plate (or solid `frame` colour when `solid`), a
   * bold label and, if `bar` >= 0, a countdown bar under it. Leaves font,
   * alignment and fill style modified: callers wrap it in save/restore.
   */
  private badge(x: number, y: number, label: string, frame: string, solid: boolean, bar: number, ink: string, size: number): void {
    const c = this.ctx;
    c.font = font(size, 800);
    const w = Math.ceil(c.measureText(label).width) + 14;
    const h = size + 7;
    const left = Math.round(x - w / 2); const top = Math.round(y - h / 2);
    c.globalAlpha = 1;
    c.beginPath(); c.roundRect(left, top, w, h, 4);
    c.fillStyle = solid ? frame : BADGE_PLATE; c.fill();
    c.strokeStyle = solid ? ink : frame; c.lineWidth = 1.5; c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = solid ? BADGE_DARK : ink;
    c.fillText(label, left + w / 2, top + h / 2 + 0.5);
    if (bar >= 0) {
      c.fillStyle = BADGE_PLATE; c.fillRect(left, top + h + 2, w, 3);
      c.fillStyle = solid ? ink : frame; c.fillRect(left, top + h + 2, w * clamp01(bar), 3);
    }
  }

  // ---- World-space telegraphs ------------------------------------------

  /** Arena space under the camera, after the ship: rebuild warnings, sweep fronts, dials and countdowns, reversal badge. */
  drawWorld(game: Game, alpha: number, reducedMotion: boolean): void {
    this.rebuildWarnings(game);
    this.cannonTelegraph(game, alpha, reducedMotion);
    this.drawPhaseTelegraph(game, alpha, reducedMotion);
    this.reversalBadge(game, alpha);
  }

  private rebuildWarnings(game: Game): void {
    if (!game.castleAlive) return;
    const c = this.ctx;
    c.save(); c.translate(CONFIG.castle.x, CONFIG.castle.y);
    game.rings.forEach((ring, index) => {
      const color = RING_COLORS[index] ?? PALETTE.shieldOuter;
      const { inner, outer } = ringBounds(ring.radius);
      if (ring.rebuild === 'solid') {
        const accent = this.rebuildAccents[index] ?? 0;
        if (accent <= 0) return;
        c.globalAlpha = 0.35 * Math.pow(accent / CONFIG.feedback.rebuildAccent, 3);
        ring.segments.forEach((segment, sector) => {
          if (segment.hp === 0) return;
          const start = ring.angle + sector * SECTOR_ANGLE;
          c.beginPath(); c.arc(0, 0, ring.radius, start, start + SECTOR_ANGLE); stroke(c, color, CONFIG.feedback.silhouetteStroke, false);
        });
        return;
      }
      const offset = 6 * (ring.rebuild === 'pending' ? 1 : ring.warning / CONFIG.castle.rebuildWarning);
      const charge = ring.rebuild === 'pending' ? Math.min(1, ring.pendingTime / CONFIG.castle.pendingLimit) : 0;
      c.globalAlpha = 0.85; c.setLineDash(REBUILD_DASH); c.lineDashOffset = -this.clock.time * (6 + charge * 40);
      c.beginPath(); c.arc(0, 0, outer + offset, 0, TAU); c.moveTo(inner - offset, 0); c.arc(0, 0, inner - offset, 0, TAU);
      stroke(c, charge > 0.35 ? PALETTE.warning : color, CONFIG.feedback.secondaryStroke + charge * 1.5, charge > 0.35); c.setLineDash(NO_DASH); c.lineDashOffset = 0;
      const discharge = this.dischargeAccents[index] ?? 0;
      if (discharge > 0) {
        c.globalAlpha = Math.pow(discharge / CONFIG.feedback.discharge, 2);
        c.beginPath(); c.arc(0, 0, ring.radius, 0, TAU); stroke(c, PALETTE.warning, 4);
      }
    });
    c.restore();
  }

  /**
   * Under the entities: the cannon's danger corridors. While charging, dashed
   * rails close from wide to orb-width as the pump racks back; once locked,
   * solid edges, a hot fill and beam sweeping outward from the muzzle that
   * thicken as the shot nears, and outward chevrons that part around the ship.
   */
  private cannonZone(game: Game, alpha: number, reducedMotion: boolean): void {
    const cannon = game.threats.cannon;
    if (cannon.mode !== 'charging' && cannon.mode !== 'locked') return;
    const c = this.ctx;
    const time = this.clock.time;
    const locked = cannon.mode === 'locked';
    const rack = clamp01(cannon.elapsed / Math.max(0.01, CANNON_LOCK_AT));
    const lock = locked ? clamp01((cannon.elapsed - CANNON_LOCK_AT) / CONFIG.cannon.lockedDuration) : 0;
    const pulse = reducedMotion ? 1 : 0.82 + 0.18 * Math.sin(time * 48);
    const angle = cannonAngle(cannon, alpha);
    const start = CONFIG.castle.barrelLength + 2;
    const half = CONFIG.cannon.orbRadius;
    const spread = cannon.pattern === 2;
    const taper = spread ? SPREAD_TAPER : SNIPER_TAPER;
    const sx = game.ship.x - CONFIG.castle.x; const sy = game.ship.y - CONFIG.castle.y;
    c.save(); c.translate(CONFIG.castle.x, CONFIG.castle.y); c.rotate(angle);
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
    for (const prong of spread ? SPREAD_PRONGS : SINGLE_PRONG) {
      const heading = angle + prong;
      const end = edgeDistance(heading);
      c.save(); c.rotate(prong);
      if (!locked) {
        const offset = half + (1 - rack) * 12;
        c.setLineDash(RAIL_DASH); c.lineDashOffset = reducedMotion ? 0 : -time * 90;
        c.globalAlpha = 0.4 + 0.5 * rack;
        c.beginPath();
        for (const side of SIDES) { c.moveTo(start + taper, side * offset); c.lineTo(end, side * offset); }
        stroke(c, PALETTE.hostile, 2, false);
        c.setLineDash(NO_DASH); c.lineDashOffset = 0;
        c.globalAlpha = 0.25 + 0.35 * rack;
        c.beginPath(); c.moveTo(start + 4, 0); c.lineTo(end, 0);
        stroke(c, PALETTE.hostile, 1.25, false);
        c.restore();
        continue;
      }
      const front = start + (end - start) * lock;
      c.fillStyle = PALETTE.hostile; c.globalAlpha = 0.1;
      traceLane(c, start, end, half, taper); c.fill();
      c.fillStyle = HOSTILE_FILL; c.globalAlpha = 0.16 + 0.16 * lock;
      traceLane(c, start, front, half, taper); c.fill();
      // Beam behind the sweep front, thickening as the shot nears (the spread's
      // halo starts where its prongs have separated, keeping the origin clean).
      const haloFrom = spread ? start + taper * 0.7 : start;
      if (front > haloFrom) {
        c.globalAlpha = (0.24 + 0.24 * lock) * pulse; c.strokeStyle = PALETTE.hostile; c.lineWidth = 3 + 4 * lock;
        c.beginPath(); c.moveTo(haloFrom, 0); c.lineTo(front, 0); c.stroke();
      }
      c.globalAlpha = 0.95; c.strokeStyle = HOSTILE_HOT; c.lineWidth = 1.5 + 1.5 * lock;
      c.beginPath(); c.moveTo(start, 0); c.lineTo(front, 0); c.stroke();
      c.globalAlpha = 0.7; c.strokeStyle = PALETTE.hostile; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(front, 0); c.lineTo(end, 0); c.stroke();
      // Solid orb-width edges (the sniper's open from the muzzle point).
      c.globalAlpha = 0.75 + 0.25 * pulse;
      c.beginPath();
      for (const side of SIDES) {
        if (spread) c.moveTo(start + taper, side * half);
        else { c.moveTo(start + 2, 0); c.lineTo(start + taper, side * half); }
        c.lineTo(end, side * half);
      }
      stroke(c, PALETTE.hostile, 2.5, true);
      // Thin hot inner line keeps the edges crisp over the critical phase's red world.
      c.globalAlpha = 0.7; c.strokeStyle = HOSTILE_HOT; c.lineWidth = 1; c.stroke();
      // Outward chevrons, clear of the shared origin and parting around the ship.
      const ca = Math.cos(heading); const sa = Math.sin(heading);
      const along = sx * ca + sy * sa;
      const shipInLane = Math.abs(-sx * sa + sy * ca) < half + 14;
      const spacing = 56;
      const march = reducedMotion ? 0 : (time * 260) % spacing;
      c.globalAlpha = 0.9 * pulse;
      c.beginPath();
      for (let d = start + (spread ? 84 : 52) + march; d < end; d += spacing) {
        if (shipInLane && Math.abs(d - along) < 20) continue;
        c.moveTo(d - 5, -4.5); c.lineTo(d + 2, 0); c.lineTo(d - 5, 4.5);
      }
      stroke(c, HOSTILE_HOT, 2, false);
      c.restore();
    }
    c.restore();
  }

  /** Above the entities: the cannon's sweep fronts, muzzle countdown dial, burst marker and release glint. */
  private cannonTelegraph(game: Game, alpha: number, reducedMotion: boolean): void {
    const cannon = game.threats.cannon;
    if (!game.castleAlive || (cannon.mode !== 'charging' && cannon.mode !== 'locked')) return;
    const c = this.ctx;
    const time = this.clock.time;
    const locked = cannon.mode === 'locked';
    const progress = clamp01(cannon.elapsed / CONFIG.cannon.charge);
    const lock = locked ? clamp01((cannon.elapsed - CANNON_LOCK_AT) / CONFIG.cannon.lockedDuration) : 0;
    const angle = cannonAngle(cannon, alpha);
    const muzzle = CONFIG.castle.barrelLength + 2;
    const half = CONFIG.cannon.orbRadius;
    const spread = cannon.pattern === 2;
    const taper = spread ? SPREAD_TAPER : SNIPER_TAPER;
    c.save(); c.translate(CONFIG.castle.x, CONFIG.castle.y); c.rotate(angle);
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (locked) {
      // Sweep fronts: hot bars racing out to the edge as the shot nears. They
      // draw above the entities, so they blink out while crossing the ship.
      c.globalAlpha = 1;
      c.beginPath();
      for (const prong of spread ? SPREAD_PRONGS : SINGLE_PRONG) {
        const front = muzzle + (edgeDistance(angle + prong) - muzzle) * lock;
        if (nearShip(game, angle + prong, front, SHIP_CLEAR)) continue;
        const reach = (front < muzzle + taper ? half * (front - muzzle) / taper : half) + 4;
        const ca = Math.cos(prong); const sa = Math.sin(prong);
        c.moveTo(ca * front + sa * reach, sa * front - ca * reach);
        c.lineTo(ca * front - sa * reach, sa * front + ca * reach);
      }
      stroke(c, HOSTILE_FRONT, 2.75, true);
    }
    // Countdown dial: two arcs close from behind the muzzle onto its front at the moment of fire.
    const dialX = muzzle + 4; const dialR = 10;
    c.globalAlpha = 0.3;
    c.beginPath(); c.arc(dialX, 0, dialR, 0, TAU); stroke(c, PALETTE.hostile, 1.25, false);
    const sweep = Math.PI * progress;
    c.globalAlpha = 1;
    c.beginPath(); c.arc(dialX, 0, dialR, Math.PI - sweep, Math.PI + sweep);
    stroke(c, locked ? HOSTILE_FRONT : PALETTE.hostile, 2.5, true);
    if (cannon.pattern === 1) {
      // Two-shot burst: a double chevron just ahead of the dial.
      c.beginPath();
      for (const off of SIDES) {
        const x = dialX + dialR + 7 + off * 3;
        c.moveTo(x - 3, -4); c.lineTo(x + 1, 0); c.lineTo(x - 3, 4);
      }
      stroke(c, locked ? HOSTILE_FRONT : PALETTE.hostile, 2, false);
    }
    c.globalAlpha = 0.25 + progress * 0.7; c.fillStyle = locked ? HOSTILE_FRONT : PALETTE.hostile;
    c.beginPath(); c.arc(muzzle, 0, 3 + progress * 3, 0, TAU); c.fill();
    if (locked && lock > 0.45) {
      // Crisp 4-point glint at the muzzle in the last instants before release.
      const glint = (reducedMotion ? 11 : 11 + 3 * Math.sin(time * 55)) * (0.6 + 0.4 * lock);
      c.globalAlpha = 1;
      c.beginPath();
      c.moveTo(muzzle - glint * 0.6, 0); c.lineTo(muzzle + glint, 0);
      c.moveTo(muzzle, -glint); c.lineTo(muzzle, glint);
      stroke(c, HOSTILE_FRONT, 1.8, true);
    }
    c.restore();
  }

  /**
   * Under the entities: the blob-wide phase lane. While it tracks the ship:
   * faint fill, dashed wavering edges, slow dim chevrons. Once locked: a
   * flash, solid edges, a fill sweeping outward from the core and fast
   * pulsing chevrons. Chevrons part around the ship.
   */
  private phaseZone(game: Game, alpha: number, reducedMotion: boolean): void {
    const phase = game.threats.phase;
    if (phase.mode === 'idle') return;
    const c = this.ctx;
    const locked = phase.mode === 'locked';
    const track = clamp01(phase.elapsed / PHASE_LOCK_AT);
    const lockAge = Math.max(0, phase.elapsed - PHASE_LOCK_AT);
    const lock = locked ? clamp01(lockAge / CONFIG.phaseBlob.lockedDuration) : 0;
    const angle = phaseAngle(phase, alpha);
    const t = reducedMotion ? 0 : this.clock.time;
    const pulse = reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(this.clock.time * 30);
    const start = CONFIG.castle.barrelLength;
    const end = edgeDistance(angle);
    const half = CONFIG.phaseBlob.radius;
    c.save(); c.translate(CONFIG.castle.x, CONFIG.castle.y); c.rotate(angle);
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
    c.fillStyle = PALETTE.phase;
    if (!locked) {
      c.globalAlpha = 0.05 + 0.07 * track;
      c.fillRect(start, -half, end - start, half * 2);
      const wobble = reducedMotion ? 0 : 2.6 * (1 - 0.5 * track);
      c.setLineDash(LANE_DASH); c.lineDashOffset = -t * 70;
      c.globalAlpha = 0.5 + 0.4 * track;
      c.beginPath();
      for (const side of SIDES) {
        c.moveTo(start, side * half);
        for (let x = start + 16; x < end + 16; x += 16) {
          c.lineTo(x, side * (half + wobble * Math.sin(x * 0.05 - t * 13 + side * 1.3)));
        }
      }
      stroke(c, PALETTE.phase, 2, false);
      c.setLineDash(NO_DASH); c.lineDashOffset = 0;
    } else {
      const front = start + (end - start) * lock;
      c.globalAlpha = 0.08;
      c.fillRect(start, -half, end - start, half * 2);
      if (front > start) {
        const fill = c.createLinearGradient(start, 0, front, 0);
        fill.addColorStop(0, 'rgba(217, 107, 255, 0.12)');
        fill.addColorStop(1, 'rgba(236, 150, 255, 0.36)');
        c.globalAlpha = 1; c.fillStyle = fill;
        c.fillRect(start, -half, front - start, half * 2);
      }
      // Bright flash across the whole lane at the instant it locks.
      const flash = 1 - lockAge / 0.12;
      if (flash > 0) {
        c.globalAlpha = 0.35 * flash; c.fillStyle = PHASE_HOT;
        c.fillRect(start, -half, end - start, half * 2);
      }
      c.globalAlpha = 0.75 + 0.25 * pulse;
      c.beginPath();
      for (const side of SIDES) { c.moveTo(start, side * half); c.lineTo(end, side * half); }
      stroke(c, PALETTE.phase, 2.5, true);
      c.globalAlpha = 0.8; c.strokeStyle = PHASE_HOT; c.lineWidth = 1; c.stroke();
    }
    // Wide chevrons flowing outward down the lane.
    const sx = game.ship.x - CONFIG.castle.x; const sy = game.ship.y - CONFIG.castle.y;
    const ca = Math.cos(angle); const sa = Math.sin(angle);
    const along = sx * ca + sy * sa;
    const shipInLane = Math.abs(-sx * sa + sy * ca) < half + 14;
    const spacing = 46;
    const march = reducedMotion ? 0 : (this.clock.time * (locked ? 240 : 80)) % spacing;
    c.globalAlpha = locked ? 0.95 * pulse : 0.3 + 0.35 * track;
    c.beginPath();
    for (let d = start + 30 + march; d < end; d += spacing) {
      if (shipInLane && Math.abs(d - along) < 22) continue;
      c.moveTo(d - 8, -(half - 4)); c.lineTo(d + 2, 0); c.lineTo(d - 8, half - 4);
    }
    stroke(c, locked ? PHASE_HOT : PALETTE.phase, locked ? 2.5 : 2, locked);
    c.restore();
  }

  /**
   * Above the entities: the phase charge barrier and the countdown ring that
   * closes onto the lane over the whole wind-up, the sweep front, ring pierce
   * ticks and the blob forming at the muzzle.
   */
  private drawPhaseTelegraph(game: Game, alpha: number, reducedMotion: boolean): void {
    const phase = game.threats.phase;
    if (!game.castleAlive || phase.mode === 'idle') return;
    const c = this.ctx;
    const locked = phase.mode === 'locked';
    const progress = clamp01(phase.elapsed / CONFIG.phaseBlob.warning);
    const track = clamp01(phase.elapsed / PHASE_LOCK_AT);
    const lock = locked ? clamp01((phase.elapsed - PHASE_LOCK_AT) / CONFIG.phaseBlob.lockedDuration) : 0;
    const angle = phaseAngle(phase, alpha);
    const t = reducedMotion ? 0 : this.clock.time;
    const muzzle = CONFIG.castle.barrelLength;
    const half = CONFIG.phaseBlob.radius;
    const accent = locked ? PHASE_HOT : PALETTE.phase;

    c.save(); c.translate(CONFIG.castle.x, CONFIG.castle.y);
    c.lineCap = 'round'; c.lineJoin = 'round';
    // Warbly violet charge barrier wrapping the core.
    traceWarble(c, CONFIG.castle.coreRadius + 6, 4.2, t, reducedMotion ? 0.8 : 2.2);
    c.fillStyle = 'rgba(217, 107, 255, 0.14)'; c.globalAlpha = 0.7 + progress * 0.3; c.fill();
    stroke(c, accent, locked ? CONFIG.feedback.emphasisStroke : CONFIG.feedback.silhouetteStroke);
    c.rotate(angle);

    // Countdown ring: two arcs close from behind the core onto the lane over the whole wind-up.
    const ringR = CONFIG.castle.coreRadius + 24;
    c.globalAlpha = 0.3;
    c.beginPath(); c.arc(0, 0, ringR, 0, TAU); stroke(c, PALETTE.phase, 1.25, false);
    const sweep = Math.PI * progress;
    c.globalAlpha = 1;
    c.beginPath(); c.arc(0, 0, ringR, Math.PI - sweep, Math.PI + sweep);
    stroke(c, accent, 3, true);

    if (locked) {
      // Sweep front racing out to the edge (gapped around the ship it crosses).
      const front = muzzle + (edgeDistance(angle) - muzzle) * lock;
      if (!nearShip(game, angle, front, SHIP_CLEAR)) {
        c.globalAlpha = 1;
        c.beginPath(); c.moveTo(front, -(half + 5)); c.lineTo(front, half + 5);
        stroke(c, PHASE_HOT, 3, true);
      }
    }

    // Pierce ticks where the lane crosses each live shield ring.
    c.globalAlpha = locked ? 1 : 0.5 + 0.4 * track;
    c.beginPath();
    for (const ring of game.rings) {
      if (!ringAlive(ring)) continue;
      for (const side of SIDES) { c.moveTo(ring.radius, side * (half + 2)); c.lineTo(ring.radius, side * (half + 9)); }
    }
    stroke(c, accent, 2, false);

    // Contracting arcs pulling energy into the launch point.
    const gather = 26 * (1 - progress) + CONFIG.phaseBlob.radius;
    c.globalAlpha = 0.4 + progress * 0.55;
    for (let i = 0; i < 3; i++) {
      const a = t * 4.5 + i * TAU / 3;
      c.beginPath(); c.arc(muzzle, 0, gather, a, a + 0.85);
      stroke(c, accent, CONFIG.feedback.silhouetteStroke, false);
    }

    // The blob forming at the muzzle before launch.
    c.save(); c.translate(muzzle, 0);
    const blobR = 4 + progress * (CONFIG.phaseBlob.radius - 4);
    traceWarble(c, blobR, 1.3, t, reducedMotion ? 0.6 : 1.8 * progress);
    c.fillStyle = locked ? 'rgba(240, 160, 255, 0.75)' : 'rgba(217, 107, 255, 0.55)';
    c.globalAlpha = 0.85; c.fill();
    stroke(c, accent, locked ? CONFIG.feedback.emphasisStroke : CONFIG.feedback.silhouetteStroke);
    c.restore();
    c.restore();
  }

  /** A REVERSING badge with a countdown beside the castle, on the side away from the active threat. */
  private reversalBadge(game: Game, alpha: number): void {
    if (!(game.castleAlive && game.playable && game.reverseWarned)) return;
    const c = this.ctx;
    const timer = Math.max(0, game.reverseTimer);
    const offset = (CONFIG.castle.ringRadii[0] ?? 144) + 40;
    // Prefer below the castle; move above when the cannon lane or the ship is there.
    const cannon = game.threats.cannon;
    const cannonLive = cannon.mode === 'charging' || cannon.mode === 'locked';
    const below = CONFIG.castle.y + offset;
    const blocked = (cannonLive && Math.abs(angleDelta(cannonAngle(cannon, alpha), Math.PI / 2)) < 0.75)
      || (Math.abs(game.ship.x - CONFIG.castle.x) < 90 && Math.abs(game.ship.y - below) < 40);
    const y = blocked ? CONFIG.castle.y - offset : below;
    c.save(); c.globalCompositeOperation = 'source-over';
    this.badge(CONFIG.castle.x, y, `REVERSING ${timer.toFixed(1)}s`, PALETTE.warning, false, timer / CONFIG.castle.reverseWarning, WARNING_INK, 12);
    c.restore();
  }

  // ---- Screen-space telegraphs -----------------------------------------

  /** Composition space after the bloom: edge pulse while the cannon or a phase blob is locked, or rings warn of reversal. */
  drawDanger(game: Game, reducedMotion: boolean): void {
    const cannon = game.threats.cannon;
    const live = game.castleAlive && game.playable;
    const locked = live && cannon.mode === 'locked';
    const phaseLocked = live && game.threats.phase.mode === 'locked';
    const reversing = live && game.reverseWarned;
    const lock = locked ? clamp01((cannon.elapsed - CANNON_LOCK_AT) / CONFIG.cannon.lockedDuration) : 0;
    const amount = locked ? 0.18 + 0.14 * lock : phaseLocked ? 0.24 : reversing ? 0.14 : 0;
    if (amount === 0) return;
    const c = this.ctx;
    const pulse = reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(this.clock.time * 24);
    const W = CONFIG.arena.width; const H = CONFIG.arena.height; const top = CONFIG.arena.hud;
    const tone = locked ? 'red' : phaseLocked ? 'violet' : 'gold';
    // The edge colour only ever ramps alpha 0 -> amount * pulse, so a cached
    // opaque-ended gradient drawn at that globalAlpha is equivalent.
    let edge = tone === 'red' ? this.dangerRed : tone === 'violet' ? this.dangerViolet : this.dangerGold;
    if (!edge) {
      const rgb = tone === 'red' ? '255, 70, 50' : tone === 'violet' ? '217, 107, 255' : '255, 197, 106';
      edge = c.createRadialGradient(W / 2, top + H / 2, H * 0.42, W / 2, top + H / 2, H * 0.8);
      edge.addColorStop(0, `rgba(${rgb}, 0)`); edge.addColorStop(1, `rgba(${rgb}, 1)`);
      if (tone === 'red') this.dangerRed = edge; else if (tone === 'violet') this.dangerViolet = edge; else this.dangerGold = edge;
    }
    c.save(); c.fillStyle = edge; c.globalAlpha = amount * pulse;
    // Everything inside the inner radius is transparent: fill only the ring
    // outside it (even-odd hole, 1 unit inside so its AA edge stays invisible).
    c.beginPath(); c.rect(0, top, W, H);
    const hole = H * 0.42 - 1;
    c.moveTo(W / 2 + hole, top + H / 2); c.arc(W / 2, top + H / 2, hole, 0, TAU);
    c.fill('evenodd'); c.restore();
  }
}
