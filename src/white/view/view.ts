// Puts the picture together. Each part owns its own file or folder; this only calls them in turn.
import * as THREE from 'three';
import type { GameEvent, World } from '../model/index.ts';
import { CameraRig } from './camera.ts';
import { Critters } from './critters.ts';
import { Drift } from './drift.ts';
import { Drops } from './drops.ts';
import { Coins } from './coins.ts';
import { Effects } from './effects.ts';
import { Foes } from './foes.ts';
import { Ground, PaintTexture } from './ground.ts';
import { Hero } from './hero.ts';
import { FinalLens } from './lens/index.ts';
import { Light } from './light.ts';
import { TIME } from './materials.ts';
import { Mounds } from './mounds.ts';
import type { Frame, Part } from './part.ts';
import { Plants } from './plants.ts';
import { Relics } from './relics.ts';
import { Shield } from './shield.ts';
import { Springs } from './springs.ts';
import { Shots } from './shots.ts';
import { Still } from './still.ts';
import { Streams } from './streams.ts';
import { Warnings } from './warnings.ts';
import { Water } from './water.ts';

export class View {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly rig = new CameraRig();
  private readonly parts: Part[];
  private readonly lens: FinalLens;
  private time = 0;

  /** `creature` puts something else where the Still and its land's thieves would be. */
  constructor(
    canvas: HTMLCanvasElement,
    world: World,
    creature: (scene: THREE.Scene) => Part[] = (scene) => [
      new Still(scene),
      new Shield(scene),
      new Foes(scene),
    ],
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.lens = new FinalLens(this.renderer);
    const { scene } = this;
    const paint = new PaintTexture(world);
    this.parts = [
      new Light(scene, this.renderer),
      paint,
      new Ground(scene, paint),
      new Plants(scene, paint, world),
      new Relics(scene, paint),
      new Mounds(scene, paint),
      new Water(scene, paint),
      new Drift(scene, paint),
      new Drops(scene),
      new Springs(scene),
      ...creature(scene),
      new Critters(scene),
      new Hero(scene),
      new Shots(scene),
      new Warnings(scene),
      new Streams(scene),
      new Effects(scene),
      new Coins(scene),
    ];
    this.resize();
  }

  /** Moves the picture on. Drawing it is separate, so that tests can skip it. */
  update(world: World, events: readonly GameEvent[], dt: number, calm: boolean): void {
    this.time += dt;
    TIME.value = this.time;
    this.rig.update(world, events, dt, this.time, calm);
    const { focus, lens } = this.rig;
    const frame: Frame = { world, events, dt, time: this.time, focus, lens, calm };
    for (const part of this.parts) part.update(frame);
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
