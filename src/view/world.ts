// The environment: cached deep-space backdrop, twinkling stars, reactor glow,
// the warp grid (its simulation step, continuous warps and draw), the round-2+
// gravity field, the arena bloom pass and the arena frame rules.
import { CONFIG, PALETTE, TAU } from '../config';
import { reactorPhase } from '../game';
import type { Game, GameEvent } from '../game';
import { WarpGrid } from '../grid';
import { GRID_MAGENTA, NO_DASH, mulberry } from './common';
import type { GridImpulse, ViewClock } from './common';

interface Star { x: number; y: number; size: number; phase: number; speed: number; }

const GRAVITY_DASH_A = [8, 12];
const GRAVITY_DASH_B = [5, 11];

export class WorldView {
  private background: HTMLCanvasElement | undefined;
  // Device-resolution copy of `background` for the current canvas transform
  // (see deviceBackground) and the transform it was resampled for.
  private backgroundDevice: HTMLCanvasElement | undefined;
  private readonly backgroundTransform = new Float64Array(4);
  private bloom: HTMLCanvasElement | undefined;
  private bloomContext: CanvasRenderingContext2D | null = null;
  private bloomMid: HTMLCanvasElement | undefined;
  private bloomMidContext: CanvasRenderingContext2D | null = null;
  private frameRule: CanvasGradient | undefined;
  private readonly twinkles: Star[] = [];
  private readonly grid = new WarpGrid();

  constructor(private readonly ctx: CanvasRenderingContext2D, private readonly clock: ViewClock) {
    const random = mulberry(7);
    for (let i = 0; i < 36; i++) this.twinkles.push({ x: random() * CONFIG.arena.width, y: random() * CONFIG.arena.height, size: 0.8 + random() * 1.2, phase: random() * TAU, speed: 0.6 + random() * 1.8 });
  }

  /** Impulse-only handle on the warp grid for modules that ripple space (FX, entities). */
  get ripples(): GridImpulse { return this.grid; }

  onEvent(event: GameEvent): void {
    if (event.type === 'reset') this.grid.reset();
  }

  /** Steps the grid. Runs before EntitiesView.update, whose ship wake impulse lands after this step. */
  update(dt: number, game: Game, reducedMotion: boolean): void {
    const phase = game.threats.phase;
    const baseWell = game.round >= CONFIG.gravity.fromRound ? 1.15 : 0.6;
    const chargeWell = game.castleAlive && phase.mode !== 'idle' ? 0.9 * (phase.elapsed / CONFIG.phaseBlob.warning) : 0;
    this.grid.setWell(game.castleAlive ? baseWell + reactorPhase(game.coreHealth) * 0.45 + chargeWell : 0.2);
    // Space continuously warps around the charging core and each traveling phase blob.
    if (game.castleAlive) {
      if (phase.mode !== 'idle' && !reducedMotion) {
        const p = phase.elapsed / CONFIG.phaseBlob.warning;
        this.grid.impulse(CONFIG.castle.x, CONFIG.castle.y, -48 * p, 190, GRID_MAGENTA);
      }
      for (const blob of game.threats.blobs) {
        const wobble = reducedMotion ? -28 : -68 - 26 * Math.sin(this.clock.time * 15 + blob.id);
        this.grid.impulse(blob.x, blob.y, wobble, 115, GRID_MAGENTA);
      }
    }
    this.grid.update(reducedMotion ? dt * 0.5 : dt, this.clock.time);
  }

  // Static deep-space backdrop, rendered once: a cool nebula wash around the
  // fortress, three depths of stars and a vignette that frames the arena.
  private buildBackground(): HTMLCanvasElement {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = CONFIG.arena.width * scale; canvas.height = CONFIG.arena.height * scale;
    const b = canvas.getContext('2d')!;
    b.scale(scale, scale);
    const W = CONFIG.arena.width; const H = CONFIG.arena.height;
    b.fillStyle = PALETTE.background; b.fillRect(0, 0, W, H);
    const wash = b.createRadialGradient(CONFIG.castle.x, CONFIG.castle.y, 0, CONFIG.castle.x, CONFIG.castle.y, 520);
    wash.addColorStop(0, 'rgba(40, 52, 92, 0.42)'); wash.addColorStop(0.45, 'rgba(24, 30, 60, 0.22)'); wash.addColorStop(1, 'rgba(8, 11, 18, 0)');
    b.fillStyle = wash; b.fillRect(0, 0, W, H);
    const random = mulberry(1980);
    for (const [x, y, r, color] of [[170, 140, 260, 'rgba(70, 40, 110, 0.10)'], [820, 600, 300, 'rgba(20, 80, 110, 0.09)'], [860, 110, 180, 'rgba(110, 50, 60, 0.06)']] as const) {
      const cloud = b.createRadialGradient(x, y, 0, x, y, r);
      cloud.addColorStop(0, color); cloud.addColorStop(1, 'rgba(0, 0, 0, 0)');
      b.fillStyle = cloud; b.fillRect(0, 0, W, H);
    }
    for (let i = 0; i < CONFIG.feedback.stars; i++) {
      const depth = random();
      const size = depth < 0.7 ? 0.6 : depth < 0.93 ? 1 : 1.5;
      b.globalAlpha = 0.18 + depth * 0.5;
      b.fillStyle = random() < 0.15 ? '#FFD9B8' : random() < 0.3 ? '#B8D8FF' : '#E6EEF8';
      b.fillRect(random() * W, random() * H, size, size);
    }
    b.globalAlpha = 1;
    const vignette = b.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.85);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)'); vignette.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
    b.fillStyle = vignette; b.fillRect(0, 0, W, H);
    return canvas;
  }

  /**
   * The backdrop is authored at 2x and used to be bilinearly resampled into the
   * arena every frame (~3.7 ms in a software canvas). Resample it once per
   * canvas transform into an opaque device-pixel cache that keeps the same
   * sub-pixel phase, so the per-frame draw is an unfiltered 1:1 copy of the
   * exact same pixels. Returns undefined for transforms it cannot cache.
   */
  private deviceBackground(base: DOMMatrix): HTMLCanvasElement | undefined {
    if (base.b !== 0 || base.c !== 0 || base.a <= 0 || base.d <= 0) return undefined;
    const key = this.backgroundTransform;
    if (this.backgroundDevice && key[0] === base.a && key[1] === base.d && key[2] === base.e && key[3] === base.f) return this.backgroundDevice;
    this.background ??= this.buildBackground();
    const x = base.e; const y = base.f + CONFIG.arena.hud * base.d;
    const fx = x - Math.floor(x); const fy = y - Math.floor(y);
    const canvas = this.backgroundDevice ?? document.createElement('canvas');
    canvas.width = Math.ceil(fx + CONFIG.arena.width * base.a);
    canvas.height = Math.ceil(fy + CONFIG.arena.height * base.d);
    const b = canvas.getContext('2d', { alpha: false });
    if (!b) return undefined;
    // Same backing colour and the same resampling transform as the old per-frame draw.
    b.fillStyle = PALETTE.background; b.fillRect(0, 0, canvas.width, canvas.height);
    b.setTransform(base.a, 0, 0, base.d, fx, fy);
    b.drawImage(this.background, 0, 0, CONFIG.arena.width, CONFIG.arena.height);
    key[0] = base.a; key[1] = base.d; key[2] = base.e; key[3] = base.f;
    this.backgroundDevice = canvas;
    return canvas;
  }

  /** Backdrop, twinkling stars and reactor glow. Arena space, before the camera shake/kick/zoom. */
  drawSpace(game: Game, reducedMotion: boolean, base: DOMMatrix): void {
    const c = this.ctx;
    const cached = this.deviceBackground(base);
    if (cached) {
      // Integer-aligned 1:1 copy; the arena clip set by Renderer.draw() still applies.
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(cached, Math.floor(base.e), Math.floor(base.f + CONFIG.arena.hud * base.d));
      c.restore();
    } else {
      this.background ??= this.buildBackground();
      c.drawImage(this.background, 0, 0, CONFIG.arena.width, CONFIG.arena.height);
    }
    c.fillStyle = '#E6EEF8';
    for (const star of this.twinkles) {
      c.globalAlpha = reducedMotion ? 0.45 : 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(this.clock.time * star.speed + star.phase));
      c.fillRect(star.x, star.y, star.size, star.size);
    }
    if (game.castleAlive) {
      const phase = reactorPhase(game.coreHealth);
      const beat = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(this.clock.time * (2.2 + phase * 3.2));
      const radius = phase === 2 ? 210 + beat * 24 : phase === 1 ? 165 + beat * 12 : 125;
      const glow = c.createRadialGradient(CONFIG.castle.x, CONFIG.castle.y, 0, CONFIG.castle.x, CONFIG.castle.y, radius);
      if (phase === 2) {
        glow.addColorStop(0, `rgba(255, 80, 48, ${0.36 + beat * 0.14})`);
        glow.addColorStop(0.45, `rgba(255, 130, 50, ${0.18 + beat * 0.08})`);
        glow.addColorStop(1, 'rgba(255, 60, 40, 0)');
      } else if (phase === 1) {
        glow.addColorStop(0, `rgba(255, 155, 68, ${0.26 + beat * 0.08})`);
        glow.addColorStop(0.5, `rgba(255, 110, 60, ${0.1 + beat * 0.04})`);
        glow.addColorStop(1, 'rgba(255, 110, 60, 0)');
      } else {
        glow.addColorStop(0, `rgba(255, 120, 79, ${0.16 + beat * 0.05})`);
        glow.addColorStop(1, 'rgba(255, 120, 79, 0)');
      }
      c.globalAlpha = 1; c.fillStyle = glow;
      // The gradient is fully transparent beyond `radius`, so only fill its bounds (same pixels, fewer of them).
      const extent = Math.min(250, radius);
      c.fillRect(CONFIG.castle.x - extent, CONFIG.castle.y - extent, extent * 2, extent * 2);
    }
    c.globalAlpha = 1;
  }

  /** Warp grid mesh and glow. `deviceScale` is device px per arena unit under the camera transform. */
  drawGrid(game: Game, deviceScale: number): void {
    this.grid.draw(this.ctx, '#4A62A8', game.castleAlive && reactorPhase(game.coreHealth) === 2 ? 0.2 : 0.13, deviceScale);
  }

  /** Round 2+ gravity well: contracting dashed orbits and inward chevrons around the core. */
  drawGravity(game: Game, reducedMotion: boolean): void {
    if (!game.castleAlive || game.round < CONFIG.gravity.fromRound) return;
    const c = this.ctx;
    const phase = reactorPhase(game.coreHealth);
    const innerR = CONFIG.gravity.innerRadius;
    const outerR = CONFIG.gravity.outerRadius;
    const span = outerR - innerR;
    c.save(); c.translate(CONFIG.castle.x, CONFIG.castle.y);

    // 4 concentric thin dashed cyan-violet orbital rings contracting inward on true deep void.
    c.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const flow = reducedMotion ? (i + 0.5) / 4 : ((i / 4 + this.clock.time * (0.14 + phase * 0.045)) % 1);
      const radius = outerR - flow * span;
      const edgeFade = Math.sin(flow * Math.PI);
      const ringAlpha = 0.14 + (0.10 + phase * 0.02) * edgeFade;
      c.strokeStyle = i % 2 === 0 ? '#66E3FF' : '#9B7BFF';
      c.globalAlpha = Math.min(0.28, ringAlpha);
      c.setLineDash(i % 2 === 0 ? GRAVITY_DASH_A : GRAVITY_DASH_B);
      c.lineDashOffset = reducedMotion ? 0 : (i % 2 === 0 ? 1 : -1) * this.clock.time * 18;
      c.beginPath(); c.arc(0, 0, radius, 0, TAU); c.stroke();
    }
    c.setLineDash(NO_DASH); c.lineDashOffset = 0;

    // 8 crisp inward-flowing gravity chevrons along the cardinal/diagonal radials.
    c.lineWidth = 1.5; c.lineCap = 'round';
    for (let r = 0; r < 8; r++) {
      const angle = r * TAU / 8;
      c.save(); c.rotate(angle);
      for (let k = 0; k < 2; k++) {
        const flow = reducedMotion
          ? (k * 0.5 + 0.25)
          : ((k * 0.5 + r * 0.08 + this.clock.time * (0.24 + phase * 0.06)) % 1);
        const dist = outerR - 14 - flow * (span - 28);
        const fade = Math.sin(flow * Math.PI);
        c.strokeStyle = (r + k) % 2 === 0 ? '#66E3FF' : '#9B7BFF';
        c.globalAlpha = (0.35 + phase * 0.075) * (0.35 + 0.65 * fade);
        c.beginPath();
        c.moveTo(dist + 7, -5);
        c.lineTo(dist, 0);
        c.lineTo(dist + 7, 5);
        c.stroke();
      }
      c.restore();
    }
    c.restore();
  }

  // Arena-only bloom: capture and blur strictly the playable arena slice so HUD
  // and footer text never bleed into the playfield or get hazed.
  // The glow is captured and filtered at quarter resolution. Drawing it back
  // with one 4x bilinear stretch over the whole arena was the costliest single
  // draw (~3.9 ms in a software canvas); instead it is bilinearly upscaled 2x
  // into a half-resolution buffer (a quarter of the pixels) and that buffer is
  // stretched unfiltered onto the arena. The glow is blurred over ~10 device
  // px, so the unfiltered stage shifts samples by at most 1/8 of a bloom texel
  // (measured: no pixel differs by more than 7/255), for ~40% of the cost.
  /** Device space. `boost` (0..1+) is the transient extra bloom FxView requests on big hits. */
  drawBloom(base: DOMMatrix, boost: number): void {
    const c = this.ctx; const canvas = c.canvas;
    const scale = base.a;
    const top = Math.round(CONFIG.arena.hud * scale);
    const arenaHeight = Math.round(CONFIG.arena.height * scale);
    const w = Math.max(1, Math.round(canvas.width / 4));
    const h = Math.max(1, Math.round(arenaHeight / 4));
    if (!this.bloom || this.bloom.width !== w || this.bloom.height !== h) {
      this.bloom = document.createElement('canvas'); this.bloom.width = w; this.bloom.height = h;
      this.bloomContext = this.bloom.getContext('2d');
      if (this.bloomContext && typeof this.bloomContext.filter !== 'string') this.bloomContext = null;
      this.bloomMid = document.createElement('canvas'); this.bloomMid.width = w * 2; this.bloomMid.height = h * 2;
      this.bloomMidContext = this.bloomMid.getContext('2d');
    }
    const b = this.bloomContext; if (!b) return;
    b.globalCompositeOperation = 'copy';
    b.filter = 'blur(2.5px) brightness(1.55) contrast(1.15)';
    b.drawImage(canvas, 0, top, canvas.width, arenaHeight, 0, 0, w, h);
    b.filter = 'none';
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, 0.55 + boost * 0.42);
    const m = this.bloomMidContext;
    if (m && this.bloomMid) {
      m.globalCompositeOperation = 'copy';
      m.drawImage(this.bloom, 0, 0, w, h, 0, 0, w * 2, h * 2);
      c.imageSmoothingEnabled = false;
      c.drawImage(this.bloomMid, 0, 0, w * 2, h * 2, 0, top, canvas.width, arenaHeight);
    } else {
      c.drawImage(this.bloom, 0, 0, w, h, 0, top, canvas.width, arenaHeight);
    }
    c.restore();
  }

  /** Empty slot: composition space, after the bloom, before telegraphs' danger vignette. */
  drawPostBloom(_game: Game, _reducedMotion: boolean): void { /* reserved for world/escalation visuals */ }

  /** HUD/footer divider rules and arena corner brackets. Composition space. */
  drawFrame(): void {
    const c = this.ctx;
    const W = CONFIG.arena.width;
    const top = CONFIG.arena.hud;
    const bottom = CONFIG.arena.hud + CONFIG.arena.height;
    c.save();
    // Crisp horizontal HUD & footer divider rules with subtle cyan edge accent.
    let rule = this.frameRule;
    if (!rule) {
      rule = this.frameRule = c.createLinearGradient(0, 0, W, 0);
      rule.addColorStop(0, 'rgba(102, 227, 255, 0.32)');
      rule.addColorStop(0.18, 'rgba(46, 68, 108, 0.72)');
      rule.addColorStop(0.5, 'rgba(102, 227, 255, 0.28)');
      rule.addColorStop(0.82, 'rgba(46, 68, 108, 0.72)');
      rule.addColorStop(1, 'rgba(102, 227, 255, 0.32)');
    }
    c.strokeStyle = rule; c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, top + 0.5); c.lineTo(W, top + 0.5);
    c.moveTo(0, bottom - 0.5); c.lineTo(W, bottom - 0.5);
    c.stroke();

    // Geometric arcade corner micro-brackets inside the arena perimeter.
    c.strokeStyle = 'rgba(102, 227, 255, 0.45)'; c.lineWidth = 1.5;
    const inset = 7; const arm = 12;
    c.beginPath();
    // Top-left
    c.moveTo(inset, top + inset + arm); c.lineTo(inset, top + inset); c.lineTo(inset + arm, top + inset);
    // Top-right
    c.moveTo(W - inset - arm, top + inset); c.lineTo(W - inset, top + inset); c.lineTo(W - inset, top + inset + arm);
    // Bottom-left
    c.moveTo(inset, bottom - inset - arm); c.lineTo(inset, bottom - inset); c.lineTo(inset + arm, bottom - inset);
    // Bottom-right
    c.moveTo(W - inset - arm, bottom - inset); c.lineTo(W - inset, bottom - inset); c.lineTo(W - inset, bottom - inset - arm);
    c.stroke();

    // Subtle HUD center-round flanking brackets & side micro-ticks.
    c.strokeStyle = 'rgba(102, 227, 255, 0.3)'; c.lineWidth = 1;
    c.beginPath();
    c.moveTo(418, 13); c.lineTo(412, 13); c.lineTo(412, 36); c.lineTo(418, 36);
    c.moveTo(542, 13); c.lineTo(548, 13); c.lineTo(548, 36); c.lineTo(542, 36);
    // Small divider notches along top & bottom rails.
    for (const tx of [240, 720]) {
      c.moveTo(tx, top + 0.5); c.lineTo(tx, top + 4.5);
      c.moveTo(tx, bottom - 0.5); c.lineTo(tx, bottom - 4.5);
    }
    c.stroke();
    c.restore();
  }
}
