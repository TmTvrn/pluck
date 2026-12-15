// Transient feedback: particles (sparks, streaks, shards, arc debris, embers,
// thrust and brake exhaust), pulses (shockwave rings), screen shakes, camera
// kick and zoom, the screen flash and its bloom boost, and the event -> VFX
// spawning that drives them, including the warp-grid ripple for each event.
//
// Cosmetic randomness uses the global Math.random, which the capture harness
// seeds. Every Math.random call here must keep its order relative to the
// others (and to HudView's float-text jitter, which runs first for an event),
// or particle positions shift and capture diffs fail.
import { CONFIG, PALETTE, TAU } from '../config';
import type { Game, GameEvent } from '../game';
import { SECTOR_ANGLE } from '../geometry';
import { GRID_CYAN, GRID_MAGENTA, GRID_ORANGE, GRID_RED, RING_COLORS, SIDES } from './common';
import type { GridImpulse } from './common';

interface Particle { x: number; y: number; vx: number; vy: number; age: number; lifetime: number; color: string; size: number; angle: number; spin: number; arcRadius?: number; points?: readonly (readonly [number, number])[]; streak?: boolean; embers?: boolean; }
interface Pulse { x: number; y: number; age: number; lifetime: number; start: number; end: number; color: string; wave: boolean; width?: number; }
interface Shake { age: number; duration: number; strength: number; phase: number; }

export class FxView {
  // Every transient effect collection is hard-capped: particles and pulses by
  // CONFIG.limits, shakes by CONFIG.feedback.
  private particles: Particle[] = [];
  private pulses: Pulse[] = [];
  private shakes: Shake[] = [];
  private emission = 0;
  private flash = 0;
  private flashColor: string = PALETTE.player;
  private flashStrength = 0;
  private bloomExtra = 0;
  private kickX = 0;
  private kickY = 0;
  private zoom = 0;

  constructor(private readonly ctx: CanvasRenderingContext2D, private readonly ripples: GridImpulse) {}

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
  private particle(particle: Particle): void {
    if (this.particles.length < CONFIG.limits.particles) this.particles.push(particle);
  }
  private pulse(x: number, y: number, lifetime: number, start: number, end: number, color: string, wave = false, width?: number, delay = 0): void {
    if (this.pulses.length < CONFIG.limits.playerShots * 2) this.pulses.push({ x, y, lifetime, start, end, color, wave, age: -delay, width });
  }

  onEvent(event: GameEvent, game?: Game): void {
    const g = this.ripples;
    // Every meaningful impact ripples the warp grid with semantic neon color.
    if (event.type === 'fire') g.impulse(event.x, event.y, 35, 48, GRID_CYAN);
    else if (event.type === 'shield-hit') g.impulse(event.x, event.y, 90, 85, event.siphoned ? GRID_MAGENTA : GRID_CYAN);
    else if (event.type === 'segment-break') g.impulse(event.x, event.y, 190, 130, GRID_ORANGE);
    else if (event.type === 'core-hit') g.impulse(event.x, event.y, event.counter ? 460 : 250, event.counter ? 280 : 175, event.counter ? GRID_ORANGE : GRID_RED);
    else if (event.type === 'spark-kill') g.impulse(event.x, event.y, 150, 105, GRID_ORANGE);
    else if (event.type === 'spark-detach') g.impulse(event.x, event.y, 65, 75, GRID_ORANGE);
    else if (event.type === 'boost') g.impulse(event.x, event.y, 200, 130, GRID_CYAN);
    else if (event.type === 'phase-charge') g.impulse(CONFIG.castle.x, CONFIG.castle.y, -220, 240, GRID_MAGENTA);
    else if (event.type === 'phase-fire') g.impulse(event.x, event.y, 320, 210, GRID_MAGENTA);
    else if (event.type === 'blob-pierce') g.impulse(event.x, event.y, 260, 150, GRID_MAGENTA);
    else if (event.type === 'blob-hit') g.impulse(event.x, event.y, 170, 115, GRID_MAGENTA);
    else if (event.type === 'blob-kill') g.impulse(event.x, event.y, 360, 220, GRID_MAGENTA);
    else if (event.type === 'ricochet-hit') g.impulse(event.x, event.y, 75, 70, GRID_ORANGE);
    else if (event.type === 'cannon-fire') g.impulse(event.x, event.y, 290, 185, GRID_ORANGE);
    else if (event.type === 'death') g.impulse(event.x, event.y, 440, 260, GRID_CYAN);
    else if (event.type === 'zap' || event.type === 'discharge') g.impulse(event.x, event.y, 130, 100, GRID_ORANGE);
    else if (event.type === 'castle-kill') g.impulse(CONFIG.castle.x, CONFIG.castle.y, 420, 420, [255, 170, 70]);
    else if (event.type === 'phase') g.impulse(CONFIG.castle.x, CONFIG.castle.y, -280, 310, GRID_RED);

    if (event.type === 'reset') {
      this.particles.length = 0; this.pulses.length = 0;
      this.emission = 0; this.shakes.length = 0;
      this.flash = 0; this.bloomExtra = 0;
      this.kickX = 0; this.kickY = 0; this.zoom = 0;
    } else if (event.type === 'fire') {
      this.kickX -= Math.cos(event.angle) * 1.2; this.kickY -= Math.sin(event.angle) * 1.2;
      this.pulse(event.x, event.y, CONFIG.feedback.muzzleDuration, CONFIG.feedback.muzzleStart, CONFIG.feedback.muzzleEnd, PALETTE.playerAccent);
    } else if (event.type === 'boost') {
      this.pulse(event.x, event.y, 0.28, 6, 42, PALETTE.playerAccent, false, 3);
      this.pulse(event.x, event.y, 0.22, 4, 26, PALETTE.warning, false, 2);
      for (let i = 0; i < 18; i++) {
        const back = i < 12;
        const angle = back
          ? event.angle + Math.PI + (Math.random() - 0.5) * 1.0
          : i * TAU / 6 + (Math.random() - 0.5) * 0.35;
        const speed = (back ? 120 : 85) + Math.random() * 140;
        const color = i % 4 === 0 ? '#FFFFFF' : i % 3 === 0 ? PALETTE.warning : PALETTE.playerAccent;
        this.particle({ x: event.x, y: event.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, lifetime: 0.22 + Math.random() * 0.12, color, size: 3.2, angle, spin: 0, streak: true });
      }
    } else if (event.type === 'phase-charge') {
      this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.45, 76, CONFIG.castle.coreRadius, PALETTE.phase, true);
    } else if (event.type === 'phase-fire') {
      this.pulse(event.x, event.y, 0.42, 10, 56, PALETTE.phase, true);
      this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.36, CONFIG.castle.coreRadius, 92, PALETTE.hostile, true);
      this.shake(2.0, 0.18);
      this.screenFlash(PALETTE.phase, 0.08, 0.5);
      for (let i = 0; i < 12; i++) {
        const angle = event.angle + (Math.random() - 0.5) * 1.2;
        const speed = 80 + Math.random() * 130;
        this.particle({ x: event.x, y: event.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, lifetime: 0.28, color: i % 2 === 0 ? PALETTE.phase : PALETTE.warning, size: 3.2, angle, spin: 0, streak: true });
      }
    } else if (event.type === 'phase-absorb') {
      g.impulse(event.x, event.y, 100, 85, GRID_MAGENTA);
      this.pulse(event.x, event.y, 0.16, 4, 16, PALETTE.phase);
    } else if (event.type === 'blob-pierce') {
      // Warped ripple right on the shield barrier as the energy blob crosses it.
      const color = RING_COLORS[event.ring] ?? PALETTE.shieldOuter;
      this.pulse(event.x, event.y, 0.38, 8, 44, PALETTE.phase, true);
      this.pulse(event.x, event.y, 0.28, 6, 28, color);
      const tangent = Math.atan2(event.y - CONFIG.castle.y, event.x - CONFIG.castle.x) + Math.PI / 2;
      for (let i = 0; i < 8; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const direction = tangent + (side < 0 ? Math.PI : 0) + (Math.random() - 0.5) * 0.5;
        const speed = 65 + Math.random() * 85;
        this.particle({ x: event.x, y: event.y, vx: Math.cos(direction) * speed, vy: Math.sin(direction) * speed, age: 0, lifetime: 0.26, color: i < 4 ? PALETTE.phase : color, size: 3, angle: direction, spin: 0, streak: true });
      }
    } else if (event.type === 'zap') {
      this.emission = 0;
      this.pulse(event.x, event.y, CONFIG.feedback.zapFlash, 8, 0, PALETTE.warning);
    } else if (event.type === 'core-hit') {
      this.pulse(event.x, event.y, 0.22, 6, 38, event.counter ? PALETTE.warning : '#FFF4D6', false, 2.6);
      const sparkCount = event.counter ? 34 : 24;
      for (let i = 0; i < sparkCount; i++) {
        const angle = Math.atan2(event.y - CONFIG.castle.y, event.x - CONFIG.castle.x) + (Math.random() - 0.5) * 2.1;
        const speed = 140 + Math.random() * 240;
        const color = i % 5 === 0 ? '#FFFFFF' : i % 3 === 0 ? PALETTE.warning : i % 2 === 0 ? PALETTE.hostile : PALETTE.playerAccent;
        this.particle({ x: event.x, y: event.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, lifetime: 0.28 + Math.random() * 0.22, color, size: 3.8, angle, spin: 0, streak: true });
      }
      this.screenFlash(PALETTE.warning, 0.07, 0.4);
      if (event.counter) {
        this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.42, CONFIG.castle.coreRadius, 82, PALETTE.warning, true, 3.0);
        this.screenFlash(PALETTE.warning, 0.14, 0.75);
        this.shake(2.4, 0.18);
      }
    } else if (event.type === 'phase') {
      this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.6, CONFIG.castle.coreRadius, 175, PALETTE.hostile, true, 3.2);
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
      this.pulse(event.x, event.y, 0.3, 4, 28, PALETTE.warning, false, 2.5);
      this.shake(1.5, 0.12);
    } else if (event.type === 'blob-dissipate') {
      this.pulse(event.x, event.y, 0.28, CONFIG.phaseBlob.radius, CONFIG.phaseBlob.radius + 14, PALETTE.phase);
      for (let i = 0; i < 8; i++) {
        const angle = i * TAU / 8 + Math.random() * 0.4;
        const speed = 50 + Math.random() * 65;
        this.particle({ x: event.x, y: event.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, lifetime: 0.24, color: PALETTE.phase, size: 2.8, angle, spin: 0, streak: true });
      }
    } else if (event.type === 'blob-hit') {
      this.pulse(event.x, event.y, 0.16, 4, 26, PALETTE.phase, false, 2.2);
      this.pulse(event.x, event.y, 0.12, 3, 15, '#FFF2D2', false, 1.6);
      for (let i = 0; i < 16; i++) {
        const angle = Math.random() * TAU;
        const speed = 120 + Math.random() * 170;
        const color = i % 4 === 0 ? '#FFF2D2' : i % 3 === 0 ? PALETTE.warning : i % 2 === 0 ? PALETTE.phase : PALETTE.playerAccent;
        this.particle({ x: event.x, y: event.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, lifetime: 0.22 + Math.random() * 0.12, color, size: 3.4, angle, spin: 0, streak: true });
      }
    } else if (event.type === 'blob-kill') {
      this.pulse(event.x, event.y, 0.36, CONFIG.phaseBlob.radius * 0.7, CONFIG.phaseBlob.radius + 42, PALETTE.phase, true, 3);
      this.pulse(event.x, event.y, 0.24, 6, 30, PALETTE.warning, false, 2.4);
      this.shake(1.8, 0.16);
      this.screenFlash(PALETTE.phase, 0.08, 0.55);
      for (let i = 0; i < 20; i++) {
        const angle = i * TAU / 20 + (Math.random() - 0.5) * 0.3;
        const speed = 80 + Math.random() * 175;
        this.particle({ x: event.x, y: event.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, lifetime: 0.28 + Math.random() * 0.18, color: i % 3 === 0 ? '#FFF2D2' : i % 2 === 0 ? PALETTE.phase : PALETTE.warning, size: 3.4, angle, spin: 0, streak: true });
      }
    } else if (event.type === 'ricochet-hit') {
      this.pulse(event.x, event.y, 0.14, 3, 20, PALETTE.warning, false, 2);
      for (let i = 0; i < 12; i++) {
        const angle = Math.random() * TAU;
        const speed = 115 + Math.random() * 160;
        const color = i % 4 === 0 ? '#FFF6DC' : i % 3 === 0 ? PALETTE.hostile : PALETTE.warning;
        this.particle({ x: event.x, y: event.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, lifetime: 0.18 + Math.random() * 0.1, color, size: 3.0, angle, spin: 0, streak: true });
      }
    } else if (event.type === 'cannon-lock' && game) {
      const a = game.threats.cannon.angle;
      const px = CONFIG.castle.x + Math.cos(a) * 26;
      const py = CONFIG.castle.y + Math.sin(a) * 26;
      this.pulse(px, py, 0.16, 4, 18, PALETTE.warning);
      for (const side of SIDES) {
        const dir = a + side * (Math.PI / 2) + (Math.random() - 0.5) * 0.35;
        const speed = 70 + Math.random() * 60;
        this.particle({ x: px, y: py, vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed, age: 0, lifetime: 0.16, color: '#FFF2D2', size: 2.5, angle: dir, spin: 0, streak: true });
      }
    } else if (event.type === 'cannon-fire' || event.type === 'cannon-blocked') {
      const blocked = event.type === 'cannon-blocked';
      this.pulse(event.x, event.y, blocked ? CONFIG.feedback.cannonBlocked : 0.24,
        blocked ? 10 : 6, blocked ? 0 : 40, blocked ? PALETTE.hostile : PALETTE.warning, !blocked, 2.8);
      if (!blocked) {
        this.shake(1.8, 0.14);
        this.screenFlash(PALETTE.warning, 0.06, 0.45);
        this.kickX -= Math.cos(event.angle) * 2.4; this.kickY -= Math.sin(event.angle) * 2.4;
        for (let i = 0; i < 10; i++) {
          const spread = (Math.random() - 0.5) * 0.7;
          const dir = event.angle + spread;
          const speed = 140 + Math.random() * 200;
          this.particle({ x: event.x, y: event.y, vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed,
            age: 0, lifetime: 0.18 + Math.random() * 0.12, color: i < 3 ? '#FFF5D6' : PALETTE.hostile, size: 3.4, angle: dir, spin: 0, streak: true });
        }
      }
    } else if (event.type === 'orb-absorbed') {
      this.pulse(event.x, event.y, CONFIG.feedback.orbAbsorb, CONFIG.feedback.orbAbsorbRadius, 0, PALETTE.hostile);
    } else if (event.type === 'spark-kill') {
      this.pulse(event.x, event.y, 0.22, 4, 28, PALETTE.warning, false, 2.2);
      for (let i = 0; i < 12; i++) {
        const angle = i * TAU / 12 + (Math.random() - 0.5) * 0.25;
        const speed = 75 + Math.random() * 110;
        this.particle({ x: event.x, y: event.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          age: 0, lifetime: CONFIG.feedback.sparkLifetime + Math.random() * 0.1, color: i % 3 === 0 ? '#FFF4D6' : PALETTE.warning, size: 3, angle, spin: 0, streak: true });
      }
    } else if (event.type === 'shield-hit' || event.type === 'segment-break') {
      const broken = event.type === 'segment-break';
      if (broken) {
        this.shake(CONFIG.feedback.breakShake * 1.4, CONFIG.feedback.breakShakeTime * 1.2);
        this.pulse(event.x, event.y, 0.24, 5, 36, RING_COLORS[event.ring] ?? PALETTE.shieldOuter, false, 2.4);
        this.pulse(event.x, event.y, 0.16, 3, 22, '#FFF4D6', false, 1.8);
      }
      const color = RING_COLORS[event.ring] ?? PALETTE.shieldOuter;
      this.pulse(event.x, event.y, 0.12, 4, 16, event.siphoned ? PALETTE.phase : PALETTE.playerAccent, false, 2);
      const count = broken ? 22 : 12;
      for (let i = 0; i < count; i++) {
        const incoming = Math.hypot(event.vx, event.vy) || 1;
        const direction = Math.atan2(event.ny - event.vy / incoming * 0.35, event.nx - event.vx / incoming * 0.35) + (Math.random() - 0.5) * 1.85;
        const speed = (broken ? 120 : 105) + Math.random() * (broken ? 220 : 155);
        const sparkColor = i % 5 === 0 ? '#FFFFFF'
          : i % 3 === 0 ? PALETTE.warning
            : event.siphoned && i % 2 === 0 ? PALETTE.phase
              : broken && i % 4 === 1 ? PALETTE.playerAccent : color;
        this.particle({ x: event.x, y: event.y,
          vx: Math.cos(direction) * speed + (broken ? event.tangentialX : 0),
          vy: Math.sin(direction) * speed + (broken ? event.tangentialY : 0),
          age: 0, lifetime: (broken ? 0.34 : 0.20) + Math.random() * 0.12,
          color: sparkColor, size: broken ? 4.0 + Math.random() * 2.5 : 3.0, angle: direction, spin: (Math.random() - 0.5) * 10, streak: true });
      }
      // Stationary shield spam visibly siphons phase energy inward to the core.
      if (event.siphoned) {
        const toCore = Math.atan2(CONFIG.castle.y - event.y, CONFIG.castle.x - event.x);
        const dist = Math.hypot(CONFIG.castle.x - event.x, CONFIG.castle.y - event.y);
        const speed = Math.max(180, dist * 3.2);
        for (let i = 0; i < 4; i++) {
          const spread = toCore + (Math.random() - 0.5) * 0.25;
          this.particle({ x: event.x, y: event.y, vx: Math.cos(spread) * speed, vy: Math.sin(spread) * speed,
            age: 0, lifetime: Math.min(0.32, dist / speed), color: PALETTE.phase, size: 3.5, angle: spread, spin: 0, streak: true });
        }
      }
    } else if (event.type === 'death') {
      const needed = 68;
      this.particles.splice(0, Math.max(0, this.particles.length + needed - CONFIG.limits.particles));
      this.shake(CONFIG.feedback.deathShake * 1.25, CONFIG.feedback.deathShakeTime * 1.2);
      this.screenFlash('#66E3FF', 0.16, 0.75);
      // Dual crisp thin additive shockwave rings (no flat white orb).
      this.pulse(event.x, event.y, 0.36, 10, 82, PALETTE.playerAccent, false, 2.2);
      this.pulse(event.x, event.y, 0.52, 14, 126, PALETTE.hostile, true, 2.0, 0.04);
      // 38 high-velocity fiery orange & cyan sparks with staggered spawn radii (6..18px).
      for (let i = 0; i < 38; i++) {
        const angle = (i / 38) * TAU + (Math.random() - 0.5) * 0.22;
        const spawnR = 6 + Math.random() * 12;
        const speed = 140 + Math.random() * 280;
        const color = i % 5 === 0 ? '#FFFFFF' : i % 3 === 0 ? PALETTE.playerAccent : i % 2 === 0 ? PALETTE.warning : PALETTE.hostile;
        this.particle({
          x: event.x + Math.cos(angle) * spawnR, y: event.y + Math.sin(angle) * spawnR,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          age: 0, lifetime: 0.35 + Math.random() * 0.38, color, size: 3.4 + Math.random() * 2.2, angle, spin: 0, streak: true,
        });
      }
      // 8 distinct spinning cyan/white triangular vector hull shards flung outward.
      const shards: readonly (readonly (readonly [number, number])[])[] = [
        [[14, 0], [3, -5], [5, 2], [14, 0]],
        [[2, -5], [-8, -8], [-2, 0], [2, -5]],
        [[2, 5], [-8, 8], [-2, 0], [2, 5]],
        [[-8, -7], [-8, 7], [-3, 0], [-8, -7]],
        [[8, -2], [1, -4], [4, 3], [8, -2]],
        [[7, 2], [-1, 4], [2, -2], [7, 2]],
        [[-3, -6], [-9, -3], [-4, 1], [-3, -6]],
        [[-3, 6], [-9, 3], [-4, -1], [-3, 6]],
      ];
      shards.forEach((pts, idx) => {
        const dir = event.angle + (idx / shards.length) * TAU + (Math.random() - 0.5) * 0.32;
        const spawnR = 6 + Math.random() * 12;
        const speed = 140 + Math.random() * 180;
        const color = idx % 3 === 0 ? '#FFFFFF' : idx % 3 === 1 ? PALETTE.playerAccent : PALETTE.player;
        this.particle({
          x: event.x + Math.cos(dir) * spawnR, y: event.y + Math.sin(dir) * spawnR,
          vx: Math.cos(dir) * speed, vy: Math.sin(dir) * speed,
          age: 0, lifetime: 0.58 + Math.random() * 0.28, color, size: 1,
          angle: event.angle + idx * 0.5, spin: (idx % 2 === 0 ? 1 : -1) * (6 + Math.random() * 7), points: pts,
        });
      });
      // Shattered hull perimeter edges flung outward from staggered hull positions.
      const hull = [[16, 0], [-8, -8], [-8, 8], [16, 0]] as const;
      for (let edge = 0; edge < 3; edge++) {
        const a = hull[edge]!; const b = hull[edge + 1]!;
        const count = edge === 1 ? 3 : 4;
        for (let part = 0; part < count; part++) {
          const x1 = a[0] + (b[0] - a[0]) * part / count;
          const y1 = a[1] + (b[1] - a[1]) * part / count;
          const x2 = a[0] + (b[0] - a[0]) * (part + 1) / count;
          const y2 = a[1] + (b[1] - a[1]) * (part + 1) / count;
          const x = (x1 + x2) / 2; const y = (y1 + y2) / 2;
          const direction = event.angle + Math.atan2(y, x);
          const speed = 120 + Math.random() * 140;
          this.particle({
            x: event.x + Math.cos(event.angle) * x - Math.sin(event.angle) * y + Math.cos(direction) * 6,
            y: event.y + Math.sin(event.angle) * x + Math.cos(event.angle) * y + Math.sin(direction) * 6,
            vx: Math.cos(direction) * speed, vy: Math.sin(direction) * speed,
            age: 0, lifetime: CONFIG.feedback.deathLifetime + 0.18, color: part % 2 === 0 ? PALETTE.playerAccent : PALETTE.hostile, size: 1,
            angle: event.angle, spin: (Math.random() - 0.5) * 10, points: [[x1 - x, y1 - y], [x2 - x, y2 - y]],
          });
        }
      }
    } else if (event.type === 'castle-kill') {
      const arcFragments = event.arcs.length * 3;
      const starburstCount = 120;
      const needed = arcFragments + starburstCount + 16;
      this.particles.splice(0, Math.max(0, this.particles.length + needed - CONFIG.limits.particles));
      this.shake(CONFIG.feedback.castleShake * 1.4, CONFIG.feedback.castleShakeTime * 1.45);
      // Stage 1: Subtle warm-gold accent flash (never opaque white/grey wash).
      this.screenFlash('#FFCE66', 0.16, 0.8);
      // Stage 2: 3 staggered crisp thin additive shockwave rings (gold, fiery orange, electric cyan).
      this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.48, CONFIG.castle.coreRadius + 6, 230, '#FFC56A', true, 2.8, 0);
      this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.72, CONFIG.castle.coreRadius + 14, 340, '#FF784F', true, 2.4, 0.06);
      this.pulse(CONFIG.castle.x, CONFIG.castle.y, 0.96, CONFIG.castle.coreRadius + 22, 460, '#66E3FF', true, 2.2, 0.14);
      this.zoom = 1;
      // Stage 3: 120 high-velocity starburst streaks with staggered initial spawn radii (10..42px).
      const burstColors = ['#FFC56A', '#FF784F', '#66E3FF', '#FFF5D6'] as const;
      for (let i = 0; i < starburstCount; i++) {
        const angle = (i / starburstCount) * TAU + (Math.random() - 0.5) * 0.14;
        const spawnR = 10 + Math.random() * 32;
        const speed = 180 + Math.random() * 460;
        const color = burstColors[i % burstColors.length]!;
        this.particle({
          x: CONFIG.castle.x + Math.cos(angle) * spawnR,
          y: CONFIG.castle.y + Math.sin(angle) * spawnR,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          age: 0, lifetime: 0.48 + Math.random() * 0.65, color,
          size: 3.4 + Math.random() * 3.6, angle, spin: 0, streak: true,
        });
      }
      // Stage 4: Spinning shattered shield ring arc fragments with blazing edges & trailing embers.
      event.arcs.forEach((arc, index) => {
        const color = RING_COLORS[arc.ring] ?? PALETTE.shieldOuter;
        for (let i = 0; i < 3; i++) {
          const angle = arc.angle + (i - 1) * SECTOR_ANGLE / 3;
          const x = Math.cos(angle) * arc.radius; const y = Math.sin(angle) * arc.radius;
          const delay = event.arcs.length > 0 ? index / event.arcs.length * CONFIG.feedback.castleStagger : 0;
          const outward = 135 + Math.random() * 85;
          this.particle({ x: CONFIG.castle.x + x, y: CONFIG.castle.y + y,
            vx: Math.cos(angle) * outward - y * arc.speed * 1.2, vy: Math.sin(angle) * outward + x * arc.speed * 1.2,
            age: -delay, lifetime: CONFIG.feedback.castleLifetime * 1.35 - delay, color,
            size: arc.radius * SECTOR_ANGLE / 6.5, angle: angle + Math.PI / 2, spin: arc.speed * 4 + (Math.random() - 0.5) * 3,
            arcRadius: arc.radius, embers: true });
        }
      });
      // Core armor shards spraying outward from staggered radii.
      for (let i = 0; i < 16; i++) {
        const angle = i * TAU / 16 + (Math.random() - 0.5) * 0.15;
        const spawnR = 14 + Math.random() * 18;
        const speed = 190 + Math.random() * 170;
        this.particle({
          x: CONFIG.castle.x + Math.cos(angle) * spawnR,
          y: CONFIG.castle.y + Math.sin(angle) * spawnR,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          age: 0, lifetime: 0.58 + Math.random() * 0.28, color: i % 2 === 0 ? PALETTE.warning : PALETTE.hostile, size: 5, angle, spin: (i % 2 === 0 ? 1 : -1) * 6.5,
          points: [[-5, -3], [5, -3], [7, 2], [-5, -3]],
        });
      }
    } else if (event.type === 'spawn') {
      this.emission = 0;
    }
  }

  update(dt: number, game: Game, reducedMotion: boolean): void {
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
    if (game.playable && game.ship.thrusting) {
      this.emission += dt * CONFIG.feedback.particleRate * (reducedMotion ? 0.3 : 1);
      while (this.emission >= 1) {
        this.emission--;
        if (this.particles.length >= CONFIG.limits.particles) continue;
        if (game.ship.stun > 0 && Math.random() < 0.5) continue;
        const direction = game.ship.angle + Math.PI + (Math.random() - 0.5) * 0.5;
        this.particles.push({
          x: game.ship.x - Math.cos(game.ship.angle) * 9,
          y: game.ship.y - Math.sin(game.ship.angle) * 9,
          vx: game.ship.vx + Math.cos(direction) * 75, vy: game.ship.vy + Math.sin(direction) * 75,
          age: 0, lifetime: CONFIG.feedback.particleLifetime, color: PALETTE.playerAccent, size: 1.8, angle: direction, spin: 0, streak: true,
        });
      }
    } else {
      this.emission = 0;
    }
    if (game.playable && game.ship.braking && !reducedMotion && Math.random() < dt * 30 && this.particles.length < CONFIG.limits.particles) {
      const ship = game.ship; const side = Math.random() < 0.5 ? -1 : 1;
      const c = Math.cos(ship.angle); const sn = Math.sin(ship.angle);
      const direction = ship.angle + side * 0.5 + (Math.random() - 0.5) * 0.3;
      this.particles.push({ x: ship.x + c * 2 - sn * side * 7, y: ship.y + sn * 2 + c * side * 7,
        vx: ship.vx + Math.cos(direction) * 90, vy: ship.vy + Math.sin(direction) * 90,
        age: 0, lifetime: 0.14, color: PALETTE.text, size: 1.5, angle: direction, spin: 0 });
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      if (!p) continue;
      const travel = Math.max(0, dt + Math.min(0, p.age)); p.age += dt;
      if (p.age >= 0) {
        p.x += p.vx * travel * (reducedMotion ? CONFIG.feedback.reducedParticleTravel : 1);
        p.y += p.vy * travel * (reducedMotion ? CONFIG.feedback.reducedParticleTravel : 1);
        p.angle += reducedMotion ? 0 : p.spin * travel;
        // Flying shattered shield arcs shed trailing fiery ember sparks.
        if (p.embers && !reducedMotion && Math.random() < dt * 18 && this.particles.length < CONFIG.limits.particles) {
          const jitter = Math.random() * TAU;
          this.particles.push({
            x: p.x, y: p.y,
            vx: p.vx * 0.2 + Math.cos(jitter) * 35, vy: p.vy * 0.2 + Math.sin(jitter) * 35,
            age: 0, lifetime: 0.22 + Math.random() * 0.14,
            color: Math.random() < 0.5 ? PALETTE.warning : PALETTE.hostile,
            size: 2.2, angle: jitter, spin: 0, streak: true,
          });
        }
      }
      if (p.age >= p.lifetime) { this.particles[i] = this.particles[this.particles.length - 1]!; this.particles.pop(); }
    }
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const pulse = this.pulses[i];
      if (!pulse) continue;
      pulse.age += dt;
      if (pulse.age >= pulse.lifetime) { this.pulses[i] = this.pulses[this.pulses.length - 1]!; this.pulses.pop(); }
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

  /** Particles then pulses, additive, in camera space between the castle and the threats. */
  drawEffects(reducedMotion: boolean): void {
    const c = this.ctx;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    const baseOpacity = reducedMotion ? CONFIG.feedback.reducedParticleOpacity * 1.2 : 0.92;
    for (const p of this.particles) {
      if (p.age < 0) continue;
      const fade = Math.max(0, 1 - p.age / p.lifetime);
      const alpha = baseOpacity * fade * fade;
      if (p.arcRadius) {
        // Spinning shattered shield ring arc with blazing hot leading edge.
        c.save(); c.translate(p.x, p.y); c.rotate(p.angle); c.scale(0.65 + 0.35 * fade, 0.65 + 0.35 * fade);
        const span = p.size / p.arcRadius;
        c.beginPath();
        c.arc(0, p.arcRadius, p.arcRadius, -Math.PI / 2 - span, -Math.PI / 2 + span);
        c.strokeStyle = p.color; c.globalAlpha = alpha * 0.75; c.lineWidth = 4.6 * fade + 1.2; c.stroke();
        c.strokeStyle = '#FFF6DC'; c.globalAlpha = alpha; c.lineWidth = 1.9 * fade + 0.6; c.stroke();
        c.restore(); continue;
      }
      if (p.points) {
        c.save(); c.translate(p.x, p.y); c.rotate(p.angle); c.scale(0.5 + 0.5 * fade, 0.5 + 0.5 * fade);
        c.beginPath();
        for (let index = 0; index < p.points.length; index++) {
          const point = p.points[index]!;
          if (index === 0) c.moveTo(point[0], point[1]); else c.lineTo(point[0], point[1]);
        }
        if (p.points.length >= 3) {
          c.fillStyle = p.color; c.globalAlpha = alpha * 0.25; c.fill();
        }
        c.strokeStyle = p.color; c.globalAlpha = alpha; c.lineWidth = 2.0; c.stroke();
        c.strokeStyle = '#FFFFFF'; c.globalAlpha = alpha * 0.55; c.lineWidth = 0.9; c.stroke();
        c.restore(); continue;
      }
      const speed = Math.hypot(p.vx, p.vy);
      if (p.streak || speed > 85) {
        // Velocity-stretched neon streak with bright white-hot inner core.
        const dirX = speed > 1 ? p.vx / speed : Math.cos(p.angle);
        const dirY = speed > 1 ? p.vy / speed : Math.sin(p.angle);
        const tailLen = Math.min(48, Math.max(4, p.size * 1.9, speed * 0.048)) * (0.45 + 0.55 * fade);
        const tailX = p.x - dirX * tailLen; const tailY = p.y - dirY * tailLen;
        c.strokeStyle = p.color; c.globalAlpha = alpha * 0.9; c.lineWidth = 2.6 * fade + 1.1;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(tailX, tailY); c.stroke();
        c.strokeStyle = '#FFFFFF'; c.globalAlpha = alpha * 0.95; c.lineWidth = 1.1 * fade + 0.5;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - dirX * tailLen * 0.6, p.y - dirY * tailLen * 0.6); c.stroke();
        continue;
      }
      const dx = Math.cos(p.angle) * p.size * fade; const dy = Math.sin(p.angle) * p.size * fade;
      c.globalAlpha = alpha; c.strokeStyle = p.color; c.lineWidth = CONFIG.feedback.secondaryStroke;
      c.beginPath(); c.moveTo(p.x - dx, p.y - dy); c.lineTo(p.x, p.y); c.lineTo(p.x + dx - dy * 0.35, p.y + dy + dx * 0.35); c.stroke();
    }
    for (const pulse of this.pulses) {
      if (pulse.age < 0) continue;
      if (pulse.wave && reducedMotion) continue;
      const t = pulse.age / pulse.lifetime;
      const r = Math.max(0, pulse.start + t * (pulse.end - pulse.start));
      const fade = Math.pow(1 - t, 2.2);
      const w = (pulse.width ?? 2.0) * (0.55 + 0.45 * (1 - t));
      c.beginPath(); c.arc(pulse.x, pulse.y, r, 0, TAU);
      // Tight crisp outer additive shockwave halo.
      c.strokeStyle = pulse.color; c.globalAlpha = fade * (pulse.wave ? 0.28 : 0.35); c.lineWidth = w * 2.1; c.stroke();
      // Crisp luminous inner shockwave ring.
      c.strokeStyle = (pulse.width ?? 0) >= 3.2 ? '#FFF9EA' : pulse.color;
      c.globalAlpha = fade * (pulse.wave ? 0.9 : 0.95); c.lineWidth = w; c.stroke();
    }
    c.restore();
    c.globalAlpha = 1;
  }

  /** Empty slot: camera space, after all entities and world telegraphs, before float texts. */
  drawOverEntities(_game: Game, _alpha: number, _reducedMotion: boolean): void { /* reserved for FX */ }

  /** Additive full-arena flash. Composition space, after the bloom and danger vignette. */
  drawFlash(reducedMotion: boolean): void {
    if (this.flash <= 0) return;
    const c = this.ctx;
    c.save(); c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(0.18, this.flashStrength * Math.pow(this.flash / CONFIG.feedback.flash, 2)) * (reducedMotion ? 0.4 : 1);
    c.fillStyle = this.flashColor; c.fillRect(0, CONFIG.arena.hud, CONFIG.arena.width, CONFIG.arena.height); c.restore();
  }

  /** Empty slot: composition space, after the flash, before the frame rules and HUD. */
  drawScreenOverlay(_game: Game, _reducedMotion: boolean): void { /* reserved for FX */ }
}
