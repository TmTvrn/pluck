// "Harm is coming" cues. Every committed attack paints a danger lane as wide
// as what it fires, from the muzzle to the arena edge, plus a countdown that
// closes on the moment of release. Each threat keeps its own colour family:
//  - Core cannon (hostile orange/red, never white): while it charges, a thin
//    flickering dashed aim line between dashed rails that close to orb width
//    and a dashed reticle tightening on the muzzle. Once locked, a
//    translucent orb-wide corridor (three for a spread) with crisp orange
//    walls and a dark centre, so the player's cyan counter-shots stay
//    visible down it; a row of outward chevrons that light up one by one
//    from the muzzle toward the ship (the release comes as the lit row
//    reaches it); and a six-segment reticle at the muzzle that lights up
//    segment by segment and closes at the moment of release. The shot
//    itself is the only white-hot thing.
//  - Phase blob (violet): a blob-wide lane, dashed and wavering while it
//    tracks the ship; once locked, solid edges, a fill sweeping outward and
//    pulsing chevrons. A closing countdown ring circles the core, and the
//    ship wears target brackets and a LOCK badge.
//  - Ring reversal (acid lime, apart from gold sparks and hostile orange):
//    U-turn arrows beside every ring (a dim dashed leg along the current
//    spin, a hairpin, and a bright leg heading back the new way, which
//    grows as the flip nears) and a RINGS REVERSING badge with the same
//    U-turn icon and a countdown.
// Plus ring rebuild/discharge warnings, spark pre-detach chevrons and the
// screen-edge danger vignette.
//
// Lanes (fills, rails, edges, chevrons) draw under the entities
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
const AIM_DASH = [3, 7];
const RETICLE_DASH = [4, 4];
const LANE_DASH = [11, 7];
const REBUILD_DASH = [5, 5];
const REVERSE_DASH = [3, 4];
// Cannon family: saturated orange, amber and red only. Nothing near-white,
// so a lock never looks like the release and never swallows the player's
// cyan bolts flying down it.
const CANNON_EDGE = PALETTE.hostile;
const CANNON_LIT = '#FFA040';
const CANNON_HOT = '#FF5A2A';
const CANNON_SPENT = '#7A2A22';
const CANNON_BACKING = 'rgba(18, 4, 6, 0.6)';
// Phase family: violet with a pale violet hot accent.
const PHASE_HOT = '#F7CCFF';
const PHASE_INK = '#F2C6FF';
// Reversal family: acid lime, clear of the gold sparks, the hostile orange
// and the red critical world. Drawn source-over on a dark backing so it
// stays lime rather than adding into yellow on red.
const REVERSE_LIME = '#B8FF5A';
const REVERSE_BACKING = 'rgba(6, 14, 4, 0.7)';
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
// The last 30% of the lock (60 ms): walls and lit chevrons strobe hotter.
const CANNON_FINAL = 0.7;
// Countdown chevrons: fixed slots along the lane, lit in sequence.
const CHEVRON_SPACING = 26;
// The cannon's six-segment countdown reticle, just outside the muzzle. The
// segment gaps sit on the lane axis so counter-shots pass through clean.
const DIAL_OFFSET = 22;
const DIAL_R = 17;
const DIAL_SEGMENTS = 6;
const DIAL_GAP = 0.2;
const PHASE_LOCK_AT = CONFIG.phaseBlob.warning - CONFIG.phaseBlob.lockedDuration;
// Reversal U-turn arrows sit in the gap just outside each ring's band: the
// old leg on the inner track, the new one on the outer.
const REVERSE_ARROWS = 3;
const REVERSE_OLD = CONFIG.castle.thickness / 2 + 5;
const REVERSE_NEW = CONFIG.castle.thickness / 2 + 14;
const REVERSE_LENGTH = 40;
// Markers drawn above the entities keep this clear radius around the ship.
const SHIP_CLEAR = 22;

function clamp01(value: number): number { return value < 0 ? 0 : value > 1 ? 1 : value; }

/** Add outward chevrons for slots [from, to) of a row starting at `first`, skipping slots near `skip`. */
function chevronRow(c: CanvasRenderingContext2D, first: number, from: number, to: number, skip: number): void {
  for (let k = Math.max(0, from); k < to; k++) {
    const d = first + k * CHEVRON_SPACING;
    if (Math.abs(d - skip) < 20) continue;
    c.moveTo(d - 6, -5.5); c.lineTo(d + 1.5, 0); c.lineTo(d - 6, 5.5);
  }
}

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
  private dangerLime: CanvasGradient | undefined;
  // Cross-lane gradient for the cannon corridor (bright walls, dark centre),
  // in prong-local space, so one cached instance serves every prong and angle.
  private laneHollow: CanvasGradient | undefined;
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
   * Pre-reversal U-turn arrows (acid lime) beside each ring: a dim dashed leg
   * running the ring's current way, a hairpin, and a bright leg with an
   * arrowhead running back the new way. Every glyph reads "turning around"
   * on its own, so adjacent rings legitimately pointing opposite ways never
   * look contradictory. The new leg grows as the flip nears, the old one
   * fades, and the glyphs glide the new way. They dim where they would cross
   * an active cannon or phase lane.
   */
  drawRingOverlay(game: Game, ring: Ring, _angle: number, index: number): void {
    if (!(game.castleAlive && game.playable && game.reverseWarned)) return;
    const c = this.ctx;
    const reducedMotion = this.reducedMotion;
    const near = clamp01(1 - game.reverseTimer / CONFIG.castle.reverseWarning);
    const oldDir = Math.sign(ring.speed || 1);
    const glide = reducedMotion ? 0 : -this.clock.time * 0.55 * oldDir;
    const blink = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(this.clock.time * 16);
    const cannon = game.threats.cannon;
    const cannonLive = cannon.mode === 'charging' || cannon.mode === 'locked';
    const cannonReach = cannon.pattern === 2 ? 0.5 + CONFIG.cannon.spreadAngle : 0.42;
    const phase = game.threats.phase;
    c.save(); c.globalCompositeOperation = 'source-over'; c.lineCap = 'round'; c.lineJoin = 'round';
    for (let i = 0; i < REVERSE_ARROWS; i++) {
      const mid = index * 0.9 + 0.35 + i * TAU / REVERSE_ARROWS + glide;
      let fade = 1;
      if (cannonLive && Math.abs(angleDelta(mid, cannon.angle)) < cannonReach) fade = 0.2;
      if (phase.mode !== 'idle' && Math.abs(angleDelta(mid, phase.angle)) < 0.4) fade = 0.2;
      this.uTurn(ring.radius, mid, oldDir, near, fade * blink);
    }
    c.restore();
  }

  /** One U-turn arrow in castle space centred on angle `mid` (see drawRingOverlay). */
  private uTurn(radius: number, mid: number, oldDir: number, near: number, alpha: number): void {
    const c = this.ctx;
    const r0 = radius + REVERSE_OLD; const r1 = radius + REVERSE_NEW;
    const bend = mid + oldDir * (REVERSE_LENGTH / 2) / r0;
    const tail = mid - oldDir * (REVERSE_LENGTH / 2) / r0;
    const head = bend - oldDir * REVERSE_LENGTH * (0.65 + 0.45 * near) / r1;
    const rc = (r0 + r1) / 2; const rr = (r1 - r0) / 2;
    const ca = Math.cos(head); const sa = Math.sin(head);
    const hx = ca * r1; const hy = sa * r1;
    // Unit vector of the new direction of travel at the head.
    const dx = sa * oldDir; const dy = -ca * oldDir;
    // Old leg: the spin being cancelled, dashed and fading as the flip nears.
    c.setLineDash(REVERSE_DASH);
    c.beginPath(); c.arc(0, 0, r0, tail, bend, oldDir < 0);
    c.globalAlpha = alpha * (0.75 - 0.35 * near); c.strokeStyle = REVERSE_BACKING; c.lineWidth = 4; c.stroke();
    c.globalAlpha = alpha * (0.75 - 0.3 * near); c.strokeStyle = REVERSE_LIME; c.lineWidth = 1.6; c.stroke();
    c.setLineDash(NO_DASH);
    // Hairpin and new leg: the incoming spin, bright on a dark backing.
    c.beginPath();
    c.arc(Math.cos(bend) * rc, Math.sin(bend) * rc, rr, bend + Math.PI, bend, oldDir > 0);
    c.arc(0, 0, r1, bend, head, oldDir > 0);
    c.moveTo(hx - dx * 6.5 + ca * 5, hy - dy * 6.5 + sa * 5);
    c.lineTo(hx + dx * 1.5, hy + dy * 1.5);
    c.lineTo(hx - dx * 6.5 - ca * 5, hy - dy * 6.5 - sa * 5);
    c.globalAlpha = alpha; c.strokeStyle = REVERSE_BACKING; c.lineWidth = 6; c.stroke();
    stroke(c, REVERSE_LIME, 2.5, true);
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
   * Targeting on the ship. Cannon: while the ship sits in a locked lane,
   * orange brackets tighten on it and a six-pip bar under it fills in step
   * with the muzzle reticle. Phase: brackets that close in while camping
   * builds the charge, then tight target brackets and a LOCK badge (with a
   * countdown bar) for the whole launch wind-up. The badge turns solid once
   * the lane locks.
   */
  drawShipOverlay(x: number, y: number, game: Game, reducedMotion: boolean): void {
    if (!game.playable || !game.castleAlive) return;
    this.cannonTarget(x, y, game, reducedMotion);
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

  /** The cannon's on-ship countdown (see drawShipOverlay); only while the ship is inside a locked lane. */
  private cannonTarget(x: number, y: number, game: Game, reducedMotion: boolean): void {
    const cannon = game.threats.cannon;
    if (cannon.mode !== 'locked') return;
    const dx = x - CONFIG.castle.x; const dy = y - CONFIG.castle.y;
    let inLane = false;
    for (const prong of cannon.pattern === 2 ? SPREAD_PRONGS : SINGLE_PRONG) {
      const heading = cannon.angle + prong;
      const ca = Math.cos(heading); const sa = Math.sin(heading);
      if (dx * ca + dy * sa > 0 && Math.abs(-dx * sa + dy * ca) < CONFIG.cannon.orbRadius + 16) { inLane = true; break; }
    }
    if (!inLane) return;
    const c = this.ctx;
    const lock = clamp01((cannon.elapsed - CANNON_LOCK_AT) / CONFIG.cannon.lockedDuration);
    const final = clamp01((lock - CANNON_FINAL) / (1 - CANNON_FINAL));
    const flick = reducedMotion || final === 0 ? 1 : 0.7 + 0.3 * Math.sin(this.clock.time * 80);
    c.save(); c.globalCompositeOperation = 'source-over'; c.lineCap = 'round'; c.lineJoin = 'round';
    this.brackets(x, y, 27 - 7 * lock, final > 0 ? CANNON_HOT : CANNON_EDGE, 2.25, flick, 0);
    // Pip bar: dark plate, dark stubs, amber pips lighting left to right.
    const pip = 7; const gap = 2;
    const w = DIAL_SEGMENTS * pip + (DIAL_SEGMENTS - 1) * gap;
    const left = Math.round(x - w / 2);
    const top = Math.round(y + 34 > CONFIG.arena.height ? y - 33 : y + 28);
    c.globalAlpha = 1; c.fillStyle = CANNON_BACKING;
    c.fillRect(left - 2, top - 2, w + 4, 8);
    const filled = lock * DIAL_SEGMENTS;
    for (let k = 0; k < DIAL_SEGMENTS; k++) {
      const px = left + k * (pip + gap);
      c.globalAlpha = 1; c.fillStyle = CANNON_SPENT; c.fillRect(px, top, pip, 4);
      const fill = clamp01(filled - k);
      if (fill <= 0) continue;
      c.globalAlpha = flick; c.fillStyle = final > 0 ? CANNON_HOT : CANNON_LIT;
      c.fillRect(px, top, pip * fill, 4);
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
    this.cannonDial(game, alpha, reducedMotion);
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
   * Under the entities: the cannon's danger corridors. While charging, a thin
   * flickering dashed aim line between dashed rails that close from wide to
   * orb width as the pump racks back. Once locked: a translucent corridor
   * with bright orange walls and a dark centre (the counter-shot path), a
   * fill that deepens from the muzzle toward the ship, and a row of outward
   * chevrons that light up one by one toward the ship, reaching it at the
   * moment of release. Chevrons part around the ship. Never white: the
   * final 60 ms only strobe the walls and lit chevrons hotter amber.
   */
  private cannonZone(game: Game, alpha: number, reducedMotion: boolean): void {
    const cannon = game.threats.cannon;
    if (cannon.mode !== 'charging' && cannon.mode !== 'locked') return;
    const c = this.ctx;
    const time = this.clock.time;
    const locked = cannon.mode === 'locked';
    const rack = clamp01(cannon.elapsed / Math.max(0.01, CANNON_LOCK_AT));
    const lockAge = Math.max(0, cannon.elapsed - CANNON_LOCK_AT);
    const lock = locked ? clamp01(lockAge / CONFIG.cannon.lockedDuration) : 0;
    const final = locked ? clamp01((lock - CANNON_FINAL) / (1 - CANNON_FINAL)) : 0;
    const slam = locked ? clamp01(1 - lockAge / 0.07) : 0;
    const strobe = reducedMotion || final === 0 ? 1 : 0.8 + 0.2 * Math.sin(time * 95);
    const angle = cannonAngle(cannon, alpha);
    const start = CONFIG.castle.barrelLength + 2;
    const half = CONFIG.cannon.orbRadius;
    const spread = cannon.pattern === 2;
    const taper = spread ? SPREAD_TAPER : SNIPER_TAPER;
    const sx = game.ship.x - CONFIG.castle.x; const sy = game.ship.y - CONFIG.castle.y;
    // The countdown row runs from the muzzle to the ship's distance down the aim line.
    const shipAlong = sx * Math.cos(angle) + sy * Math.sin(angle);
    let hollow = this.laneHollow;
    if (!hollow) {
      hollow = this.laneHollow = c.createLinearGradient(0, -half, 0, half);
      hollow.addColorStop(0, 'rgba(255, 86, 40, 0.6)');
      hollow.addColorStop(0.24, 'rgba(255, 72, 34, 0.18)');
      hollow.addColorStop(0.5, 'rgba(255, 60, 30, 0.06)');
      hollow.addColorStop(0.76, 'rgba(255, 72, 34, 0.18)');
      hollow.addColorStop(1, 'rgba(255, 86, 40, 0.6)');
    }
    c.save(); c.translate(CONFIG.castle.x, CONFIG.castle.y); c.rotate(angle);
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; c.lineJoin = 'round';
    for (const prong of spread ? SPREAD_PRONGS : SINGLE_PRONG) {
      const heading = angle + prong;
      const end = edgeDistance(heading);
      c.save(); c.rotate(prong);
      if (!locked) {
        // Acquiring: thin, dashed and flickering; nothing solid yet.
        const flicker = reducedMotion ? 1 : 0.65 + 0.35 * Math.sin(time * 70 + prong * 30);
        const offset = half + (1 - rack) * 12;
        c.setLineDash(RAIL_DASH); c.lineDashOffset = reducedMotion ? 0 : -time * 90;
        c.globalAlpha = (0.3 + 0.45 * rack) * flicker;
        c.beginPath();
        for (const side of SIDES) { c.moveTo(start + taper, side * offset); c.lineTo(end, side * offset); }
        c.strokeStyle = CANNON_EDGE; c.lineWidth = 1.5; c.stroke();
        c.setLineDash(AIM_DASH);
        c.globalAlpha = (0.3 + 0.4 * rack) * flicker;
        c.beginPath(); c.moveTo(start + 4, 0); c.lineTo(end, 0);
        c.lineWidth = 1.25; c.stroke();
        c.setLineDash(NO_DASH); c.lineDashOffset = 0;
        c.restore();
        continue;
      }
      const target = Math.min(end, Math.max(start + 120, shipAlong));
      const front = start + (target - start) * lock;
      // Corridor: hollow fill over its whole length (flaring for an instant
      // as it locks), deepening from the muzzle toward the ship.
      c.fillStyle = hollow;
      c.globalAlpha = 0.35 + 0.5 * slam;
      traceLane(c, start, end, half, taper); c.fill();
      c.globalAlpha = (0.65 + 0.35 * final) * strobe;
      traceLane(c, start, front, half, taper); c.fill();
      // Crisp orb-width walls (the sniper's open from the muzzle point), a
      // touch hotter over the swept part, with a thin amber inner line that
      // keeps them sharp over the red critical world.
      c.globalAlpha = 0.7 + 0.3 * slam;
      c.beginPath();
      for (const side of SIDES) {
        if (spread) c.moveTo(start + taper, side * half);
        else { c.moveTo(start + 2, 0); c.lineTo(start + taper, side * half); }
        c.lineTo(end, side * half);
      }
      stroke(c, CANNON_EDGE, 2, true);
      c.globalAlpha = 0.4; c.strokeStyle = CANNON_LIT; c.lineWidth = 1; c.stroke();
      const wallFrom = start + taper;
      if (front > wallFrom) {
        c.globalAlpha = (0.35 + 0.3 * final) * strobe;
        c.beginPath();
        for (const side of SIDES) { c.moveTo(wallFrom, side * half); c.lineTo(front, side * half); }
        c.strokeStyle = CANNON_LIT; c.lineWidth = 1.75 + 0.75 * final; c.stroke();
      }
      // Countdown chevrons: fixed slots, lit one by one up to the sweep front.
      const ca = Math.cos(heading); const sa = Math.sin(heading);
      const shipInLane = Math.abs(-sx * sa + sy * ca) < half + 14;
      const skip = shipInLane ? sx * ca + sy * sa : -1e4;
      const first = start + (spread ? 76 : 44);
      const slots = Math.ceil((end - first) / CHEVRON_SPACING);
      const head = front >= first ? Math.min(slots - 1, Math.floor((front - first) / CHEVRON_SPACING)) : -1;
      c.globalAlpha = 0.22;
      c.beginPath(); chevronRow(c, first, head + 1, slots, skip);
      c.strokeStyle = CANNON_EDGE; c.lineWidth = 1.25; c.stroke();
      if (head >= 0) {
        c.globalAlpha = (0.8 + 0.2 * final) * strobe;
        c.beginPath(); chevronRow(c, first, 0, head, skip);
        stroke(c, CANNON_LIT, 2.25, true);
        c.globalAlpha = 1;
        c.beginPath(); chevronRow(c, first, head, head + 1, skip);
        stroke(c, CANNON_LIT, 3, true);
      }
      c.restore();
    }
    c.restore();
  }

  /**
   * Above the entities: the cannon's countdown reticle just outside the
   * muzzle, ringing the lane. While charging, a thin dashed circle tightens
   * onto the lane; once locked, six dark stubs light amber one by one over
   * the lock, flickering red-hot in the final instants, and the shot
   * releases as the ring closes. Plus the burst marker and the charge
   * forming at the muzzle. Segment gaps sit on the lane axis so bolts pass
   * clean.
   */
  private cannonDial(game: Game, alpha: number, reducedMotion: boolean): void {
    const cannon = game.threats.cannon;
    if (!game.castleAlive || (cannon.mode !== 'charging' && cannon.mode !== 'locked')) return;
    const c = this.ctx;
    const time = this.clock.time;
    const locked = cannon.mode === 'locked';
    const progress = clamp01(cannon.elapsed / CONFIG.cannon.charge);
    const rack = clamp01(cannon.elapsed / Math.max(0.01, CANNON_LOCK_AT));
    const lock = locked ? clamp01((cannon.elapsed - CANNON_LOCK_AT) / CONFIG.cannon.lockedDuration) : 0;
    const final = locked ? clamp01((lock - CANNON_FINAL) / (1 - CANNON_FINAL)) : 0;
    const angle = cannonAngle(cannon, alpha);
    const muzzle = CONFIG.castle.barrelLength + 2;
    const dialX = muzzle + DIAL_OFFSET;
    c.save(); c.translate(CONFIG.castle.x, CONFIG.castle.y); c.rotate(angle);
    c.globalCompositeOperation = 'source-over'; c.lineCap = 'butt'; c.lineJoin = 'round';
    if (!locked) {
      const r = DIAL_R + (1 - rack) * 14;
      c.setLineDash(RETICLE_DASH); c.lineDashOffset = reducedMotion ? 0 : time * 30;
      c.globalAlpha = 0.35 + 0.45 * rack;
      c.beginPath(); c.arc(dialX, 0, r, 0, TAU);
      c.strokeStyle = CANNON_EDGE; c.lineWidth = 1.5; c.stroke();
      c.setLineDash(NO_DASH); c.lineDashOffset = 0;
    } else {
      // Dark backing so the segments read over the core's glow and the red world.
      c.globalAlpha = 1;
      c.beginPath(); c.arc(dialX, 0, DIAL_R, 0, TAU);
      c.strokeStyle = CANNON_BACKING; c.lineWidth = 9; c.stroke();
      // Segments light one by one, clockwise from the lane, over the lock: the
      // shot releases as the ring closes. Unlit ones wait as dark stubs.
      const filled = lock * DIAL_SEGMENTS;
      const step = TAU / DIAL_SEGMENTS;
      const flick = reducedMotion || final === 0 ? 1 : 0.7 + 0.3 * Math.sin(time * 80);
      for (let k = 0; k < DIAL_SEGMENTS; k++) {
        const fill = clamp01(filled - k);
        const a0 = k * step + DIAL_GAP / 2; const a1 = (k + 1) * step - DIAL_GAP / 2;
        c.beginPath(); c.arc(dialX, 0, DIAL_R, a0, a1);
        c.globalAlpha = 1; c.strokeStyle = CANNON_SPENT; c.lineWidth = 2.5; c.stroke();
        if (fill <= 0) continue;
        // The segment being lit grows along its arc.
        if (fill < 1) { c.beginPath(); c.arc(dialX, 0, DIAL_R, a0, a0 + (a1 - a0) * fill); }
        c.globalAlpha = flick;
        stroke(c, final > 0 ? CANNON_HOT : CANNON_LIT, 4.5, true);
      }
    }
    c.lineCap = 'round';
    if (cannon.pattern === 1) {
      // Two-shot burst: a double chevron just beyond the reticle.
      c.globalAlpha = locked ? 1 : 0.6;
      c.beginPath();
      for (const off of SIDES) {
        const x = dialX + DIAL_R + 9 + off * 3.5;
        c.moveTo(x - 3.5, -4.5); c.lineTo(x + 1, 0); c.lineTo(x - 3.5, 4.5);
      }
      stroke(c, locked ? CANNON_LIT : CANNON_EDGE, 2, false);
    }
    // The charge forming at the muzzle (amber, never white).
    c.globalAlpha = 0.3 + progress * 0.6; c.fillStyle = locked ? CANNON_LIT : CANNON_EDGE;
    c.beginPath(); c.arc(muzzle, 0, 2.5 + progress * 2.5, 0, TAU); c.fill();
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

  /**
   * A lime RINGS REVERSING badge beside the castle, on the side away from
   * the active threat: the same U-turn icon as the ring arrows, the seconds
   * left and a depleting bar.
   */
  private reversalBadge(game: Game, alpha: number): void {
    if (!(game.castleAlive && game.playable && game.reverseWarned)) return;
    const c = this.ctx;
    const timer = Math.max(0, game.reverseTimer);
    const offset = (CONFIG.castle.ringRadii[0] ?? 144) + 44;
    // Prefer below the castle; move above when the cannon lane or the ship is there.
    const cannon = game.threats.cannon;
    const cannonLive = cannon.mode === 'charging' || cannon.mode === 'locked';
    const below = CONFIG.castle.y + offset;
    const blocked = (cannonLive && Math.abs(angleDelta(cannonAngle(cannon, alpha), Math.PI / 2)) < 0.75)
      || (Math.abs(game.ship.x - CONFIG.castle.x) < 120 && Math.abs(game.ship.y - below) < 40);
    const y = blocked ? CONFIG.castle.y - offset : below;
    const label = `RINGS REVERSING ${timer.toFixed(1)}s`;
    c.save(); c.globalCompositeOperation = 'source-over'; c.lineCap = 'round'; c.lineJoin = 'round';
    c.font = font(12, 800);
    const icon = 20;
    const w = Math.ceil(c.measureText(label).width) + icon + 18;
    const h = 21;
    const left = Math.round(CONFIG.castle.x - w / 2); const top = Math.round(y - h / 2);
    c.globalAlpha = 1;
    c.beginPath(); c.roundRect(left, top, w, h, 4);
    c.fillStyle = BADGE_PLATE; c.fill();
    c.strokeStyle = REVERSE_LIME; c.lineWidth = 1.5; c.stroke();
    // U-turn icon: dashed leg heading right (the old spin), bright leg back left.
    const ix = left + 8; const iy = top + h / 2;
    c.setLineDash(REVERSE_DASH);
    c.globalAlpha = 0.55; c.beginPath(); c.moveTo(ix + 2, iy - 3.5); c.lineTo(ix + 12, iy - 3.5);
    c.strokeStyle = REVERSE_LIME; c.lineWidth = 1.5; c.stroke();
    c.setLineDash(NO_DASH);
    c.globalAlpha = 1;
    c.beginPath(); c.arc(ix + 12, iy, 3.5, -Math.PI / 2, Math.PI / 2); c.lineTo(ix + 1, iy + 3.5);
    c.moveTo(ix + 5, iy + 0.5); c.lineTo(ix + 1, iy + 3.5); c.lineTo(ix + 5, iy + 6.5);
    c.lineWidth = 2; c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = REVERSE_LIME;
    c.fillText(label, left + icon + 8 + (w - icon - 18) / 2 + 1, top + h / 2 + 0.5);
    c.fillStyle = BADGE_PLATE; c.fillRect(left, top + h + 2, w, 3);
    c.fillStyle = REVERSE_LIME; c.fillRect(left, top + h + 2, w * clamp01(timer / CONFIG.castle.reverseWarning), 3);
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
    const amount = locked ? 0.18 + 0.14 * lock : phaseLocked ? 0.24 : reversing ? 0.1 : 0;
    if (amount === 0) return;
    const c = this.ctx;
    const pulse = reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(this.clock.time * 24);
    const W = CONFIG.arena.width; const H = CONFIG.arena.height; const top = CONFIG.arena.hud;
    const tone = locked ? 'red' : phaseLocked ? 'violet' : 'lime';
    // The edge colour only ever ramps alpha 0 -> amount * pulse, so a cached
    // opaque-ended gradient drawn at that globalAlpha is equivalent.
    let edge = tone === 'red' ? this.dangerRed : tone === 'violet' ? this.dangerViolet : this.dangerLime;
    if (!edge) {
      const rgb = tone === 'red' ? '255, 70, 50' : tone === 'violet' ? '217, 107, 255' : '184, 255, 90';
      edge = c.createRadialGradient(W / 2, top + H / 2, H * 0.42, W / 2, top + H / 2, H * 0.8);
      edge.addColorStop(0, `rgba(${rgb}, 0)`); edge.addColorStop(1, `rgba(${rgb}, 1)`);
      if (tone === 'red') this.dangerRed = edge; else if (tone === 'violet') this.dangerViolet = edge; else this.dangerLime = edge;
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
