import * as THREE from 'three';
import { angleOf, clamp, smoothstep } from '../../../../math/index.ts';
import type { GameEvent, Hold } from '../../../model/index.ts';
import type { InstancedDraw } from '../../geometry/index.ts';
import type { MatteOptions } from '../../materials/index.ts';
import type { Frame } from '../../stage/index.ts';
import { CellBodies } from './cells.ts';
import { Feelings } from './feelings.ts';
import type { ToyShape } from './flesh-pool.ts';
import { FleshPool } from './flesh-pool.ts';
import type { FleshBend } from './flesh.ts';
import { addFlesh, makeMood } from './flesh.ts';
import type { Skin } from './skins.ts';
import { LAND_SKIN } from './skins.ts';

/** How much of a Hold is worth drawing. */
export interface Distance {
  /** Seen from far away: simpler, and only the big shapes cast shadows. */
  isFar: boolean;
  /** Further still: nothing of theirs is big enough to need a shadow. */
  isSpeck: boolean;
}

/**
 * What every Hold has in common to look at. A creature builds its organ, poses it each frame, and may react
 * to events.
 */
export abstract class HoldBody {
  protected readonly root = new THREE.Group();
  protected readonly skin: Skin;
  protected readonly mood = makeMood();
  protected readonly feelings: Feelings;
  protected readonly cells: CellBodies;
  /** How far from its middle anything of it can be seen. */
  protected readonly reach: number = 330;
  private readonly pools: InstancedDraw[] = [];
  private castsShadows = true;

  constructor(
    protected readonly hold: Hold,
    protected readonly scene: THREE.Scene,
  ) {
    this.skin = LAND_SKIN[hold.land];
    this.feelings = new Feelings(hold);
    this.root.position.set(hold.x, 0, hold.y);
    scene.add(this.root);
    this.cells = new CellBodies(scene, hold, this.skin, this.feelings, this.mood);
  }

  update(frame: Frame, events: readonly GameEvent[], distance: Distance): void {
    const isInView = this.isInView(frame);
    if (!isInView && !this.root.visible) return;
    this.root.visible = isInView;
    this.begin(distance);
    if (isInView) {
      this.feel(frame, events);
      this.pose(frame);
    }
    this.end(distance);
  }

  /** Everything that must go when the world does. */
  dispose(): void {
    for (const pool of [this.cells.slabs, this.cells.collars, ...this.pools]) {
      this.scene.remove(pool.mesh);
      pool.dispose();
    }
    this.scene.remove(this.root);
    this.root.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      part.geometry.dispose();
      (part.material as THREE.Material).dispose();
      part.customDepthMaterial?.dispose();
    });
  }

  /** Puts everything where it is this frame. */
  protected abstract pose(frame: Frame): void;

  /** Something happened to this Hold. */
  protected react(_event: GameEvent, _frame: Frame): void {}

  /** Something happened anywhere in the world. */
  protected hear(_event: GameEvent, _frame: Frame): void {}

  /** Hangs a piece of flesh on `parent`: the root, unless you say. */
  protected addFlesh(
    geometry: THREE.BufferGeometry,
    options: MatteOptions,
    bend?: FleshBend,
    parent: THREE.Object3D = this.root,
  ): THREE.Mesh {
    return addFlesh(parent, geometry, options, this.mood, bend);
  }

  /** Something drawn many times. The body begins, ends and disposes of it. */
  protected addPool<P extends InstancedDraw>(make: (scene: THREE.Scene) => P): P {
    const pool = make(this.scene);
    this.pools.push(pool);
    return pool;
  }

  /** Many of a toy made with fuse(). */
  protected addToys(capacity: number, shape: ToyShape, scale: number): FleshPool {
    const { glow, raw } = this.skin;
    const options = { color: '#ffffff', mixed: true, scale, glow };
    return this.addPool((scene) => new FleshPool(scene, capacity, shape, options, raw, this.mood));
  }

  /** Open enough to be hurt looks open; not enough looks shut. The rule turns over at 0.35. */
  protected parted(): number {
    return smoothstep((this.hold.organ.open - 0.18) / 0.4);
  }

  /** Where the player is from here. */
  protected bearingOfTop(frame: Frame): number {
    const { top } = frame.world;
    return angleOf(top.x - this.hold.x, top.y - this.hold.y);
  }

  private isInView({ visible }: Frame): boolean {
    return Math.hypot(this.hold.x - visible.x, this.hold.y - visible.y) < visible.r + this.reach;
  }

  private begin({ isFar, isSpeck }: Distance): void {
    this.cells.begin(isFar, isSpeck);
    for (const pool of this.pools) {
      pool.setDistant(isFar);
      pool.begin();
    }
    if (this.castsShadows === isSpeck) this.setShadows(!isSpeck);
  }

  private end({ isFar }: Distance): void {
    this.cells.end(isFar);
    for (const pool of this.pools) pool.end();
  }

  private feel(frame: Frame, events: readonly GameEvent[]): void {
    const { hold, feelings, mood } = this;
    feelings.tick(frame);
    for (const event of events) {
      this.hear(event, frame);
      if (!('holdId' in event) || event.holdId !== hold.id) continue;
      feelings.react(event);
      this.cells.react(event);
      this.react(event, frame);
    }
    feelings.settle();
    mood.uDust.value = feelings.freeFor ? 0 : feelings.asleep;
    mood.uFlash.value = clamp(hold.organ.hurt * hold.organ.hurt * 0.8, 0, 0.8);
    mood.uWindUp.value = feelings.windUp;
    mood.uClock.value = frame.calm ? frame.time * 0.3 : frame.time;
  }

  private setShadows(isCasting: boolean): void {
    this.castsShadows = isCasting;
    this.root.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      part.userData.casts ??= part.castShadow;
      part.castShadow = isCasting && Boolean(part.userData.casts);
    });
  }
}
