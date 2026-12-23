// Puts the parts of the picture together.
import * as THREE from 'three';
import type { Camera, GameEvent, World } from '../model/index.ts';
import { ActorsView } from './actors/index.ts';
import { Effects } from './effects/index.ts';
import { groundAt } from './ground/index.ts';
import { HoldsView } from './holds/index.ts';
import { LandView } from './land/index.ts';
import type { Frame, ViewPart } from './stage/index.ts';
import { Stage } from './stage/index.ts';
import { TableView } from './table/index.ts';

export class View {
  readonly stage: Stage;
  readonly land: LandView;
  readonly table: TableView;
  readonly holds: HoldsView;
  readonly actors: ActorsView;
  readonly effects: Effects;
  /** The player asked for less motion. */
  calm = false;
  /** In the order they are updated: the actors close the tray of crystals that the Holds open. */
  private readonly parts: readonly ViewPart[];
  private time = 0;
  private readonly onScreen = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas);
    const { scene } = this.stage;
    this.land = new LandView(scene);
    this.table = new TableView(scene);
    this.holds = new HoldsView(scene);
    this.actors = new ActorsView(scene);
    this.effects = new Effects(scene);
    this.parts = [this.land, this.table, this.holds, this.actors, this.effects];
  }

  /** A new world: throw away what belonged to the last one. */
  reset(world: World): void {
    for (const part of this.parts) part.reset(world);
  }

  resize(): void {
    this.stage.resize();
  }

  /** Where a point of the world, `height` above the ground, is in the window, in pixels. */
  project = (x: number, y: number, height: number): { x: number; y: number } => {
    const at = this.onScreen.set(x, height, y).project(this.stage.lens);
    return { x: ((at.x + 1) / 2) * innerWidth, y: ((1 - at.y) / 2) * innerHeight };
  };

  draw(world: World, camera: Camera, events: readonly GameEvent[], dt: number): void {
    const { stage } = this;
    this.time += dt;
    stage.prepare(world, camera, dt, this.effects.shake);
    const frame: Frame = {
      world,
      camera,
      lens: stage.lens,
      scene: stage.scene,
      time: this.time,
      dt,
      calm: this.calm,
      quality: stage.quality,
      visible: { x: camera.x, y: camera.y, r: camera.distance * 0.75 * Math.max(1, stage.aspect) },
      ground: groundAt,
    };
    for (const part of this.parts) part.update(frame, events);
    stage.render();
  }
}
