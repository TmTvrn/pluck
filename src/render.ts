import { CONFIG, PALETTE } from './config';
import type { Action } from './config';
import type { Game, GameEvent } from './game';
import type { Input } from './input';
import { EntitiesView } from './view/entities';
import { FxView } from './view/fx';
import { HudView } from './view/hud';
import { TelegraphsView } from './view/telegraphs';
import { WorldView } from './view/world';

/**
 * Thin orchestrator over the view modules in src/view/. It owns the shared
 * presentation clock, the frame scaffolding (clear, arena clip, HUD offset,
 * camera) and, above all, the order of everything: which module draws in
 * which layer, and in which order modules see updates and events.
 *
 * Cosmetic particles use the global Math.random (seeded by the capture
 * harness), so the module order in consume() and update() is load-bearing:
 * Math.random calls must keep their exact sequence across the whole frame.
 */
export class Renderer {
  // The only writable reference to the shared presentation clock.
  private readonly clock = { time: 0 };
  // Widescreen side-panel width in logical units, set by main.ts on resize.
  private readonly layout = { side: 0 };
  private readonly world: WorldView;
  private readonly entities: EntitiesView;
  private readonly telegraphs: TelegraphsView;
  private readonly fx: FxView;
  private readonly hud: HudView;

  constructor(private readonly ctx: CanvasRenderingContext2D) {
    this.world = new WorldView(ctx, this.clock);
    this.entities = new EntitiesView(ctx, this.clock, this.world.ripples);
    this.telegraphs = new TelegraphsView(ctx, this.clock);
    this.fx = new FxView(ctx, this.world.ripples);
    this.hud = new HudView(ctx, this.clock, this.layout);
  }

  /** Logical units of side-panel space left and right of the arena (0 on narrow viewports). */
  setSideWidth(side: number): void { this.layout.side = Math.max(0, side); }
  /** QA bridge only: align presentation with a staged mid-game state (controls demo already seen). */
  syncForQA(game: Game, clearBanner = true): void { this.hud.syncForQA(game, clearBanner, true); }
  replayHint(): void { this.hud.replayHint(); }
  muteChanged(): void { this.hud.muteChanged(); }
  keyPressed(action: Action): void { this.hud.keyPressed(action); }
  suspend(): void {
    this.hud.suspend(); this.fx.suspend(); this.entities.suspend();
  }

  /**
   * Events are dispatched one at a time to every module, so per-event side
   * effects keep their original order. HUD runs before FX: a core hit's label
   * jitter draws from Math.random before FX's sparks do. World runs first so
   * a reset clears the grid before anything ripples it.
   */
  consume(events: readonly GameEvent[], game?: Game): void {
    for (const event of events) {
      this.world.onEvent(event);
      this.entities.onEvent(event);
      this.telegraphs.onEvent(event);
      this.hud.onEvent(event, game);
      this.fx.onEvent(event, game);
    }
  }

  /**
   * World steps the grid before entities add the ship's wake impulse to it.
   * FX goes last: it is the only module that draws from Math.random here.
   */
  update(dt: number, game: Game, input: Input, reducedMotion: boolean): void {
    this.clock.time += dt;
    this.world.update(dt, game, reducedMotion);
    this.entities.update(dt, game, reducedMotion);
    this.telegraphs.update(dt);
    this.hud.update(dt, game, input, reducedMotion);
    this.fx.update(dt, game, reducedMotion);
  }

  draw(game: Game, input: Input, alpha: number, muted: boolean, reducedMotion: boolean): void {
    const c = this.ctx;
    // Read the base (resize) transform once per frame for the device-pixel caches.
    const base = c.getTransform();
    const baseScale = Math.max(Math.hypot(base.a, base.b), Math.hypot(base.c, base.d));
    c.globalAlpha = 1;
    c.fillStyle = PALETTE.background;
    c.fillRect(-this.layout.side, 0, CONFIG.arena.width + 2 * this.layout.side, CONFIG.arena.compositionHeight);

    // Arena layers: clipped to the arena, origin at the arena's top-left.
    c.save();
    this.clipArena(base);
    c.translate(0, CONFIG.arena.hud);
    this.world.drawSpace(game, reducedMotion, base);
    // Camera space from here on: shake, recoil kick and zoom punch.
    const zoom = this.fx.applyCamera(reducedMotion);
    this.world.drawGrid(game, baseScale * zoom);
    this.world.drawGravity(game, reducedMotion);
    this.telegraphs.drawUnderEntities(game, alpha, reducedMotion);
    this.entities.drawCastle(game, alpha, reducedMotion, this.telegraphs);
    this.fx.drawEffects(reducedMotion);
    this.entities.drawThreats(game, alpha, reducedMotion, this.telegraphs);
    this.entities.drawPhaseBlobs(game, alpha, reducedMotion);
    this.entities.drawShots(game, alpha);
    this.entities.drawShipTrail();
    this.entities.drawShip(game, alpha, reducedMotion, this.telegraphs);
    this.telegraphs.drawWorld(game, alpha, reducedMotion);
    this.fx.drawOverEntities(game, alpha, reducedMotion);
    this.hud.drawFloats();
    c.restore();

    // Composition layers: full canvas, origin at the top-left of the HUD bar.
    this.world.drawBloom(base, this.fx.bloomBoost);
    this.world.drawPostBloom(game, reducedMotion);
    this.telegraphs.drawDanger(game, reducedMotion);
    this.fx.drawFlash(reducedMotion);
    this.fx.drawScreenOverlay(game, reducedMotion);
    this.world.drawFrame();
    this.hud.drawBanner(reducedMotion);
    this.hud.drawHud(game, input, muted, reducedMotion);
  }

  /**
   * Clip to the arena on whole device pixels. At most window sizes the arena's
   * top edge (hud * scale) lands mid-pixel, which makes Skia build an
   * anti-aliased clip mask and route every arena draw through its slower
   * masked blitters (~25-40% extra raster time in a software canvas). Rounding
   * the edges moves the clip by under half a pixel, under the frame rules.
   */
  private clipArena(base: DOMMatrix): void {
    const c = this.ctx;
    c.beginPath();
    if (base.b === 0 && base.c === 0) {
      const left = Math.round(base.e); const right = Math.round(base.e + CONFIG.arena.width * base.a);
      const top = Math.round(base.f + CONFIG.arena.hud * base.d);
      const bottom = Math.round(base.f + (CONFIG.arena.hud + CONFIG.arena.height) * base.d);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.rect(left, top, right - left, bottom - top);
      c.clip();
      c.setTransform(base);
    } else {
      c.rect(0, CONFIG.arena.hud, CONFIG.arena.width, CONFIG.arena.height); c.clip();
    }
  }
}
