// Puts the views together.
import * as THREE from 'three';
import type { Camera, GameEvent, World } from '../model/index.ts';
import { ActorsView } from './actors/index.ts';
import { Fx } from './effects/index.ts';
import { HoldsView } from './holds/index.ts';
import { LandView, groundAt } from './land/index.ts';
import type { Frame } from './stage/index.ts';
import { Stage } from './stage/index.ts';
import { PartsView } from './table/index.ts';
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
    const scene = this.stage.scene;
    this.land = new LandView(scene);
    this.parts = new PartsView(scene);
    this.holds = new HoldsView(scene);
    this.actors = new ActorsView(scene);
    this.fx = new Fx(scene);
  }
  /** A new world: throw away what belonged to the last one. */
  reset(world: World): void {
    for (const v of [this.land, this.parts, this.holds, this.actors, this.fx]) v.reset(world);
  }
  resize(): void {
    this.stage.resize();
  }
  project = (x: number, y: number, h: number): { x: number; y: number } => {
    this.p.set(x, h, y).project(this.stage.lens);
    return { x: ((this.p.x + 1) / 2) * innerWidth, y: ((1 - this.p.y) / 2) * innerHeight };
  };
  draw(world: World, camera: Camera, e: readonly GameEvent[], dt: number): void {
    this.t += dt;
    this.stage.frame(world, camera, e, dt, this.fx.shake);
    const frame: Frame = {
      world: world,
      camera: camera,
      time: this.t,
      dt,
      calm: this.calm,
      scene: this.stage.scene,
      lens: this.stage.lens,
      ground: groundAt,
      visible: { x: camera.x, y: camera.y, r: camera.distance * 0.75 * Math.max(1, this.stage.aspect) },
      quality: this.stage.quality,
    };
    for (const v of [this.land, this.parts, this.holds, this.actors, this.fx]) v.update(frame, e);
    this.stage.render();
  }
}
