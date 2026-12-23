// OWNER: Coordinator. Puts the views together.
import * as THREE from 'three';
import type { Camera, GameEvent, World } from '../types.ts';
import { ActorsView } from './actors.ts';
import { Fx } from './fx.ts';
import { HoldsView } from './holds/index.ts';
import { LandView, groundAt } from './land.ts';
import { PartsView } from './parts.ts';
import { Stage } from './stage.ts';
import type { Frame } from './stage.ts';
export class View {
  readonly stage: Stage;
  readonly fx: Fx;
  readonly land: LandView;
  readonly parts: PartsView;
  readonly holds: HoldsView;
  readonly actors: ActorsView;
  calm = false;
  private t = 0;
  private p = new THREE.Vector3();
  constructor(canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas);
    const s = this.stage.scene;
    this.land = new LandView(s);
    this.parts = new PartsView(s);
    this.holds = new HoldsView(s);
    this.actors = new ActorsView(s);
    this.fx = new Fx(s);
  }
  /** A new world: throw away what belonged to the last one. */
  reset(w: World): void {
    for (const v of [this.land, this.parts, this.holds, this.actors, this.fx]) v.reset(w);
  }
  resize(): void {
    this.stage.resize();
  }
  project = (x: number, y: number, h: number): { x: number; y: number } => {
    this.p.set(x, h, y).project(this.stage.lens);
    return { x: ((this.p.x + 1) / 2) * innerWidth, y: ((1 - this.p.y) / 2) * innerHeight };
  };
  draw(w: World, cam: Camera, e: readonly GameEvent[], dt: number): void {
    this.t += dt;
    this.stage.frame(w, cam, e, dt, this.fx.shake);
    const f: Frame = {
      world: w,
      camera: cam,
      time: this.t,
      dt,
      calm: this.calm,
      scene: this.stage.scene,
      lens: this.stage.lens,
      ground: groundAt,
      visible: { x: cam.x, y: cam.y, r: cam.distance * 0.75 * Math.max(1, this.stage.aspect) },
      quality: this.stage.quality,
    };
    for (const v of [this.land, this.parts, this.holds, this.actors, this.fx]) v.update(f, e);
    this.stage.render();
  }
}
