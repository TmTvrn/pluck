// OWNER: Coordinator. The frame, the camera transform, and the order of layers.
import { GROUND, mix } from '../color.ts';
import type { Ground } from '../color.ts';
import type { Camera, GameEvent, World } from '../types.ts';
import { Actors } from './actors.ts'; import { CastleView } from './castle.ts'; import { Fx } from './fx.ts'; import { Sky } from './sky.ts';
import type { Frame } from './kit.ts';
export class View {
  readonly fx = new Fx(); readonly sky = new Sky(); readonly castles = new CastleView(); readonly actors = new Actors(); calm = false;
  private c: CanvasRenderingContext2D; private t = 0; private scale = 1;
  /** Backing resolution, as a share of the screen's. Eases down on slow machines and never thrashes back up. */
  private quality = 1; private slow = 0; private settled = 0;
  constructor(private canvas: HTMLCanvasElement) { const c = canvas.getContext('2d', { alpha: false }); if (!c) throw new Error('Canvas 2D is unavailable.'); this.c = c; }
  resize(): void { const d = Math.min(2, devicePixelRatio || 1) * this.quality; this.canvas.width = Math.max(1, Math.round(innerWidth * d)); this.canvas.height = Math.max(1, Math.round(innerHeight * d)); this.scale = Math.min(this.canvas.width / 1100, this.canvas.height / 800); if (this.canvas.width < this.canvas.height) this.scale = this.canvas.width / 760; this.sky.resize(this.canvas.width, this.canvas.height); }
  /** Told how long real frames take. Sustained slowness trades sharpness for smoothness, one step at a time. */
  pacing(seconds: number): void {
    if (seconds > 0.09) return; // a hitch or a hidden tab, not a trend
    this.settled += seconds; this.slow += (seconds - this.slow) * 0.03;
    if (this.settled < 2.5 || this.slow < 0.024 || this.quality <= 0.5) return;
    this.quality = Math.max(0.5, this.quality * 0.8); this.settled = 0; this.slow = 0.016; this.resize();
  }
  private ground(w: World, cam: Camera): Ground {
    const near = w.regions.map((r) => ({ g: GROUND[r.id], k: 1 / Math.max(60, Math.hypot(r.x - cam.x, r.y - cam.y) - r.r * 0.6) ** 3 })); const sum = near.reduce((n, q) => n + q.k, 0);
    const out = { ...near[0]!.g }; let had = near[0]!.k; for (const q of near.slice(1)) { had += q.k; if (q.k / sum < 0.004) continue; for (const key of Object.keys(out) as (keyof Ground)[]) out[key] = mix(out[key], q.g[key], q.k / had); } return out;
  }
  draw(w: World, cam: Camera, events: readonly GameEvent[], dt: number): void {
    this.t += dt; const c = this.c; const W = this.canvas.width; const H = this.canvas.height; const s = this.fx.shake; const z = this.scale * cam.zoom * (1 + s.zoom);
    const f: Frame = { c, w, cam, g: this.ground(w, cam), t: this.t, dt, calm: this.calm, px: 1 / z, view: { x0: cam.x - W / 2 / z, y0: cam.y - H / 2 / z, x1: cam.x + W / 2 / z, y1: cam.y + H / 2 / z } };
    this.fx.update(f, events); this.sky.update(f, events); this.castles.update(f, events); this.actors.update(f, events);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = f.g.far; c.fillRect(0, 0, W, H);
    c.setTransform(z, 0, 0, z, W / 2 - cam.x * z + s.x * this.scale, H / 2 - cam.y * z + s.y * this.scale); c.lineCap = 'round'; c.lineJoin = 'round';
    this.sky.behind(f); this.actors.warnings(f); this.fx.under(f); this.castles.draw(f); this.actors.draw(f); this.fx.over(f); this.sky.front(f);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; this.fx.screen(c, W, H, f);
  }
}
