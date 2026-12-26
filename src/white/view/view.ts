// Puts the picture together. Each part owns its own file or folder; this only calls them in turn.
import * as THREE from 'three';
import type { GameEvent, World } from '../model/index.ts';
import { CameraRig } from './camera.ts';
import { Carried, Gifts } from './charms/index.ts';
import { Drift } from './drift.ts';
import { Drops } from './drops.ts';
import { Coins } from './coins.ts';
import { Effects } from './effects.ts';
import { Fountain } from './fountain.ts';
import { Ground, PaintTexture } from './ground.ts';
import { Hero } from './hero.ts';
import { FinalLens } from './lens/index.ts';
import { Light } from './light.ts';
import { TIME } from './materials.ts';
import type { Scenery } from './scenery.ts';
import { WHITE_SCENERY } from './scenery.ts';
import type { Frame, Part } from './part.ts';
import { Springs } from './springs.ts';
import { Shots } from './shots.ts';
import { Streams } from './streams.ts';
import { Warnings } from './warnings.ts';

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  private readonly parts: Part[];
  private readonly lens: FinalLens;
  private time = 0;
  /** 0 to 1 while you meet the creature for the first time. */
  greets?: number | undefined;

  constructor(canvas: HTMLCanvasElement, world: World, scenery: Scenery = WHITE_SCENERY) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    // Asking the driver about every shader makes it wait for each. Only while we build the game is that worth it.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.shadowMap.enabled = true;
    this.lens = new FinalLens(this.renderer);
    const { scene } = this;
    const paint = new PaintTexture(world);
    this.parts = [
      new Light(scene, this.renderer, scenery.look),
      paint,
      new Ground(scene, paint, scenery.look),
      new Drift(scene, paint, scenery.look.floats),
      new Drops(scene),
      new Springs(scene),
      new Gifts(scene),
      ...scenery.parts(scene, paint, world),
      new Hero(scene),
      new Carried(scene),
      new Shots(scene),
      new Warnings(scene),
      new Streams(scene),
      new Effects(scene),
      new Coins(scene),
      new Fountain(scene),
    ];
    this.resize();
  }

  /** Moves the picture on. Drawing it is separate, so that tests can skip it. */
  update(world: World, events: readonly GameEvent[], dt: number, calm: boolean): void {
    this.time += dt;
    TIME.value = this.time;
    this.rig.update(world, events, dt, this.time, calm);
    const { sees: focus, lens } = this.rig;
    const frame: Frame = { world, events, dt, time: this.time, focus, lens, calm };
    if (this.greets !== undefined) frame.greets = this.greets;
    for (const part of this.parts) part.update(frame);
  }

  /** One more part, drawn after all the others. */
  add(part: Part): void {
    this.parts.push(part);
  }

  /** Gives back everything it has put on the graphics card. */
  dispose(): void {
    this.scene.traverse((it) => {
      if (!(it instanceof THREE.Mesh || it instanceof THREE.Points || it instanceof THREE.Line)) return;
      it.geometry.dispose();
      for (const material of [it.material].flat()) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
        material.dispose();
      }
      if (it instanceof THREE.InstancedMesh) it.dispose();
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }

  draw(): void {
    this.lens.draw(this.scene, this.rig.lens);
  }

  resize(): void {
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.lens.resize();
    this.rig.resize(innerWidth / Math.max(1, innerHeight));
  }
}
