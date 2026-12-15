// "Harm is coming" cues: cannon charge/lock sightlines, the phase-blob charge
// (core ring, beam, muzzle blob, ship LOCK tag and lock brackets), ring rebuild
// and discharge warnings, ring reversal chevrons, spark pre-detach chevrons and
// the screen-edge danger vignette. Cues attached to an entity are drawn through
// the EntityOverlays slots that EntitiesView calls while drawing that entity.
//
// The danger vignette lives here rather than in world.ts: it is not ambient
// scenery but a pulse that only appears while an attack is committed (cannon
// lock, phase lock) or the rings are about to reverse.
import { CONFIG, PALETTE, TAU } from '../config';
import { angleDelta } from '../math';
import type { Game, GameEvent, Ring } from '../game';
import type { Spark } from '../threats';
import { ringBounds, SECTOR_ANGLE } from '../geometry';
import { NO_DASH, RING_COLORS, SIDES, stroke, text, traceWarble } from './common';
import type { EntityOverlays, ViewClock } from './common';

const RAIL_DASH = [8, 6];
const REBUILD_DASH = [5, 5];

export class TelegraphsView implements EntityOverlays {
  private rebuildAccents = CONFIG.castle.ringRadii.map(() => 0);
  private dischargeAccents = CONFIG.castle.ringRadii.map(() => 0);
  // Fixed-geometry vignette gradients, built on first use.
  private dangerRed: CanvasGradient | undefined;
  private dangerViolet: CanvasGradient | undefined;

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

  /** Empty slot: arena space under the camera, after the gravity field and before the castle. */
  drawUnderEntities(_game: Game, _alpha: number, _reducedMotion: boolean): void { /* reserved for telegraphs */ }

  // ---- EntityOverlays ---------------------------------------------------

  /** Pre-reversal chevrons flash on each ring, pointing in the incoming spin direction. */
  drawRingOverlay(game: Game, ring: Ring, angle: number): void {
    const reversing = game.castleAlive && game.playable && game.reverseWarned;
    if (!reversing) return;
    const c = this.ctx;
    const blink = Math.sin(this.clock.time * 28) > 0 ? 1 : 0.65;
    const direction = -Math.sign(ring.speed || 1);
    for (let i = 0; i < 6; i++) {
      const theta = angle + i * TAU / 6 + SECTOR_ANGLE / 2;
      const r = ring.radius + CONFIG.castle.thickness + 6;
      c.save(); c.rotate(theta); c.translate(r, 0); c.rotate(direction > 0 ? Math.PI / 2 : -Math.PI / 2);
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(-7, -5); c.lineTo(0, 4); c.lineTo(7, -5);
      c.moveTo(-4.5, -10); c.lineTo(0, -4); c.lineTo(4.5, -10);
      // Warm fiery glow halo + crisp high-contrast amber-white chevron core.
      c.strokeStyle = '#FF784F'; c.globalAlpha = blink * 0.55; c.lineWidth = 5; c.stroke();
      c.strokeStyle = '#FFE08A'; c.globalAlpha = blink; c.lineWidth = 2.4; c.stroke();
      c.restore();
    }
  }

  /** Subtle growing phase ring around the core while camp/spam charge builds. */
  drawCoreOverlay(game: Game): void {
    const phase = game.threats.phase;
    if (!(phase.charge > 0.15 || phase.mode !== 'idle')) return;
    const c = this.ctx;
    const level = phase.mode !== 'idle' ? 1 : phase.charge;
    c.globalAlpha = 0.25 + level * 0.65;
    c.beginPath(); c.arc(0, 0, CONFIG.castle.coreRadius + 4, -Math.PI / 2, -Math.PI / 2 + TAU * level);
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

  /** Phase-lock 'LOCK' tag (yields to the ship's stun tag) and the closing lock brackets. */
  drawShipOverlay(x: number, y: number, game: Game, reducedMotion: boolean): void {
    if (game.playable && !(game.ship.stun > 0) && game.threats.phase.charge > 0.75) {
      const c = this.ctx;
      c.save(); c.textAlign = 'center';
      text(c, 'LOCK', x, y + 36, PALETTE.phase, 11, 700);
      c.restore();
    }
    this.drawLockScanner(x, y, game, reducedMotion);
  }

  private drawLockScanner(x: number, y: number, game: Game, reducedMotion: boolean): void {
    const phase = game.threats.phase;
    if (!game.playable || !game.castleAlive || phase.mode !== 'idle' || phase.charge <= 0.35) return;
    const c = this.ctx;
    const t = (phase.charge - 0.35) / 0.65;
    const radius = CONFIG.feedback.lockBracketRadius + (1 - t) * 14;
    const color = t > 0.6 ? PALETTE.phase : PALETTE.warning;
    c.save(); c.translate(x, y);
    if (!reducedMotion) c.rotate(Math.PI / 4 + t * 0.6);
    else c.rotate(Math.PI / 4);
    c.globalAlpha = 0.3 + t * 0.65;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      const ca = Math.cos(a); const sa = Math.sin(a);
      c.moveTo(ca * (radius + 5) - sa * 4, sa * (radius + 5) + ca * 4);
      c.lineTo(ca * radius, sa * radius);
      c.lineTo(ca * (radius + 5) + sa * 4, sa * (radius + 5) - ca * 4);
    }
    stroke(c, color, t > 0.6 ? CONFIG.feedback.silhouetteStroke : CONFIG.feedback.secondaryStroke, false);
    c.restore();
  }

  // ---- World-space telegraphs ------------------------------------------

  /** Arena space under the camera, after the ship: rebuild warnings, cannon sightline, phase beam. */
  drawWorld(game: Game, alpha: number, reducedMotion: boolean): void {
    this.rebuildWarnings(game);
    this.cannonTelegraph(game, reducedMotion);
    this.drawPhaseTelegraph(game, alpha, reducedMotion);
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

  private cannonTelegraph(game: Game, reducedMotion: boolean): void {
    const cannon = game.threats.cannon;
    if (!game.castleAlive || (cannon.mode !== 'charging' && cannon.mode !== 'locked')) return;
    const c = this.ctx;
    const time = this.clock.time;
    const progress = Math.min(1, cannon.elapsed / CONFIG.cannon.charge);
    const lockAt = CONFIG.cannon.charge - CONFIG.cannon.lockedDuration;
    const rackProgress = Math.min(1, cannon.elapsed / Math.max(0.01, lockAt));
    c.save(); c.translate(CONFIG.castle.x, CONFIG.castle.y); c.rotate(cannon.angle);
    const muzzle = CONFIG.castle.barrelLength + 2;
    const spacing = 14 - progress * 8;
    const locked = cannon.mode === 'locked';
    const prongs = cannon.pattern === 2 ? [0, -CONFIG.cannon.spreadAngle, CONFIG.cannon.spreadAngle] : [0];
    for (const prong of prongs) {
      c.save(); c.rotate(prong);
      if (!locked) {
        // Twin converging sniper rails closing toward centerline as the pump racks back.
        const railOffset = (1 - rackProgress) * 9 + 1.5;
        const railGrad = c.createLinearGradient(muzzle, 0, 760, 0);
        railGrad.addColorStop(0, `rgba(255, 197, 106, ${0.22 + rackProgress * 0.45})`);
        railGrad.addColorStop(1, 'rgba(255, 120, 79, 0)');
        c.strokeStyle = railGrad; c.lineWidth = 1.2; c.setLineDash(RAIL_DASH);
        for (const side of SIDES) {
          c.beginPath(); c.moveTo(muzzle + 4, side * railOffset); c.lineTo(760, side * (railOffset * 0.4)); c.stroke();
        }
        c.setLineDash(NO_DASH);
      } else {
        // Locked sniper beam: blazing white-gold core + fiery orange outer halo.
        const pulse = reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(time * 48);
        const halo = c.createLinearGradient(muzzle, 0, 900, 0);
        halo.addColorStop(0, `rgba(255, 120, 79, ${0.48 * pulse})`); halo.addColorStop(1, 'rgba(255, 120, 79, 0)');
        c.strokeStyle = halo; c.lineWidth = 7;
        c.beginPath(); c.moveTo(muzzle + 2, 0); c.lineTo(900, 0); c.stroke();
        const core = c.createLinearGradient(muzzle, 0, 900, 0);
        core.addColorStop(0, '#FFF7DE'); core.addColorStop(0.5, `rgba(255, 197, 106, ${0.85 * pulse})`); core.addColorStop(1, 'rgba(255, 120, 79, 0)');
        c.strokeStyle = core; c.lineWidth = 2.2;
        c.beginPath(); c.moveTo(muzzle + 2, 0); c.lineTo(900, 0); c.stroke();
        // Sniper lock diamond chevrons down the committed line.
        const march = reducedMotion ? 0 : (time * 220) % 64;
        c.globalAlpha = 0.85 * pulse;
        for (let d = muzzle + 32 + march; d < 420; d += 64) {
          c.beginPath(); c.moveTo(d - 5, -4); c.lineTo(d + 2, 0); c.lineTo(d - 5, 4);
          stroke(c, '#FFF5D6', 1.6, false);
        }
        c.globalAlpha = 1;
      }
      c.restore();
    }
    if (cannon.pattern === 1) {
      c.beginPath(); c.moveTo(muzzle + 13, -3.5); c.lineTo(muzzle + 17, 0); c.lineTo(muzzle + 13, 3.5);
      stroke(c, PALETTE.hostile, CONFIG.feedback.secondaryStroke, false);
    }
    c.beginPath();
    for (const side of SIDES) {
      c.moveTo(muzzle - 5, side * spacing); c.lineTo(muzzle + 3, side * spacing); c.lineTo(muzzle + 3, side * (spacing - 3.5));
    }
    stroke(c, locked ? '#FFF2D2' : PALETTE.warning, locked ? CONFIG.feedback.emphasisStroke : CONFIG.feedback.silhouetteStroke);
    c.globalAlpha = 0.25 + progress * 0.7; c.fillStyle = locked ? '#FFF5D6' : PALETTE.hostile;
    c.beginPath(); c.arc(muzzle, 0, 3.5 + progress * 3, 0, TAU); c.fill(); c.globalAlpha = 1;
    if (locked) {
      // Crisp 4-point sniper glint star at muzzle brake right before firing.
      const glint = reducedMotion ? 11 : 11 + 3 * Math.sin(time * 55);
      c.beginPath();
      c.moveTo(muzzle - glint * 0.6, 0); c.lineTo(muzzle + glint, 0);
      c.moveTo(muzzle, -glint); c.lineTo(muzzle, glint);
      stroke(c, '#FFF7DE', 1.8, true);
    }
    c.restore();
  }

  /** Unmistakable telegraph: wavy phase beam piercing all 3 barriers + growing core blob. */
  private drawPhaseTelegraph(game: Game, alpha: number, reducedMotion: boolean): void {
    const phase = game.threats.phase;
    if (!game.castleAlive || phase.mode === 'idle') return;
    const c = this.ctx;
    const progress = Math.min(1, phase.elapsed / CONFIG.phaseBlob.warning);
    const locked = phase.mode === 'locked';
    const angle = locked ? phase.angle : phase.previousAngle + angleDelta(phase.previousAngle, phase.angle) * alpha;
    const t = reducedMotion ? 0 : this.clock.time;
    const muzzle = CONFIG.castle.barrelLength;

    c.save(); c.translate(CONFIG.castle.x, CONFIG.castle.y);
    // Warbly violet distortion barrier wrapping the core while charging the phase blob.
    traceWarble(c, CONFIG.castle.coreRadius + 6, 4.2, t, reducedMotion ? 0.8 : 2.2);
    c.fillStyle = 'rgba(217, 107, 255, 0.14)'; c.globalAlpha = 0.7 + progress * 0.3; c.fill();
    stroke(c, locked ? PALETTE.warning : PALETTE.phase, locked ? CONFIG.feedback.emphasisStroke : CONFIG.feedback.silhouetteStroke);
    c.rotate(angle);
    // Wavy barrier-piercing sightline straight through the shields to the arena edge.
    const beamLen = 560;
    const waveAmp = reducedMotion ? 0 : (locked ? 3.5 : 5.5) * (0.6 + 0.4 * progress);
    const grad = c.createLinearGradient(muzzle, 0, beamLen, 0);
    grad.addColorStop(0, `rgba(217, 107, 255, ${locked ? 0.92 : 0.35 + progress * 0.45})`);
    grad.addColorStop(0.55, `rgba(255, 120, 79, ${locked ? 0.55 : 0.2 + progress * 0.25})`);
    grad.addColorStop(1, 'rgba(217, 107, 255, 0)');
    c.strokeStyle = grad;
    c.lineWidth = locked ? 2.5 + (reducedMotion ? 0 : Math.sin(t * 32) * 0.8) : 1.5;
    if (!locked) c.setLineDash(RAIL_DASH);
    c.beginPath();
    for (let x = muzzle; x <= beamLen; x += 14) {
      const y = waveAmp * Math.sin(x * 0.055 - t * 18);
      if (x === muzzle) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke(); c.setLineDash(NO_DASH);

    // Highlight every shield ring the phase beam will punch through.
    for (const ring of game.rings) {
      if (!ring.segments.some((s) => s.hp > 0)) continue;
      const pulseR = 6 + progress * 5 + (reducedMotion ? 0 : Math.sin(t * 22 + ring.radius) * 1.5);
      c.globalAlpha = locked ? 0.95 : 0.45 + progress * 0.4;
      c.beginPath(); c.arc(ring.radius, 0, pulseR, 0, TAU);
      stroke(c, PALETTE.phase, locked ? CONFIG.feedback.silhouetteStroke : CONFIG.feedback.secondaryStroke, false);
    }

    // Contracting phase arcs pulling energy into the launch point.
    const gather = 26 * (1 - progress) + CONFIG.phaseBlob.radius;
    c.globalAlpha = 0.4 + progress * 0.55;
    for (let i = 0; i < 3; i++) {
      const a = (reducedMotion ? 0 : t * 4.5) + i * TAU / 3;
      c.beginPath(); c.arc(muzzle, 0, gather, a, a + 0.85);
      stroke(c, locked ? PALETTE.warning : PALETTE.phase, CONFIG.feedback.silhouetteStroke, false);
    }

    // Growing warbly energy blob forming at the muzzle before launch.
    c.save(); c.translate(muzzle, 0);
    const blobR = 4 + progress * (CONFIG.phaseBlob.radius - 4);
    traceWarble(c, blobR, 1.3, t, reducedMotion ? 0.6 : 1.8 * progress);
    c.fillStyle = locked ? 'rgba(255, 197, 106, 0.7)' : 'rgba(217, 107, 255, 0.55)';
    c.globalAlpha = 0.85; c.fill();
    stroke(c, locked ? PALETTE.warning : PALETTE.phase, locked ? CONFIG.feedback.emphasisStroke : CONFIG.feedback.silhouetteStroke);
    c.restore();
    c.restore();
  }

  // ---- Screen-space telegraphs -----------------------------------------

  /** Composition space after the bloom: edge pulse while the cannon or a phase blob is locked, or rings warn of reversal. */
  drawDanger(game: Game, reducedMotion: boolean): void {
    const cannon = game.threats.cannon;
    const locked = game.castleAlive && game.playable && cannon.mode === 'locked';
    const phaseLocked = game.castleAlive && game.playable && game.threats.phase.mode === 'locked';
    const reversing = game.castleAlive && game.playable && game.reverseWarned;
    const amount = locked ? 0.28 : phaseLocked ? 0.24 : reversing ? 0.16 : 0;
    if (amount === 0) return;
    const c = this.ctx;
    const pulse = reducedMotion ? 1 : 0.7 + 0.3 * Math.sin(this.clock.time * 24);
    const W = CONFIG.arena.width; const H = CONFIG.arena.height; const top = CONFIG.arena.hud;
    const violet = phaseLocked && !locked;
    // The edge colour only ever ramps alpha 0 -> amount * pulse, so a cached
    // opaque-ended gradient drawn at that globalAlpha is equivalent.
    let edge = violet ? this.dangerViolet : this.dangerRed;
    if (!edge) {
      const rgb = violet ? '217, 107, 255' : '255, 70, 50';
      edge = c.createRadialGradient(W / 2, top + H / 2, H * 0.42, W / 2, top + H / 2, H * 0.8);
      edge.addColorStop(0, `rgba(${rgb}, 0)`); edge.addColorStop(1, `rgba(${rgb}, 1)`);
      if (violet) this.dangerViolet = edge; else this.dangerRed = edge;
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
