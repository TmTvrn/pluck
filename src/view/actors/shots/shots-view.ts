// Everything in the air. Crystal in an ivory collar is yours to take; black glass is not; what you threw is heavy.
import type * as THREE from 'three';
import type { Shot } from '../../../model/index.ts';
import { Hoops, sharedCrystalTray } from '../../crystals/index.ts';
import type { InstancedDraw } from '../../geometry/index.ts';
import type { Frame } from '../../stage/index.ts';
import { GlassShards } from './glass-shards.ts';
import { GroundSwells } from './ground-swells.ts';
import { OfferedCrystals } from './offered-crystals.ts';
import { ThrownCrystals } from './thrown-crystals.ts';

/** How high above the ground things fly. */
const HEIGHT = 27;
/** How far past the edge of the picture they are still drawn. */
const MARGIN = 80;
const MOST_COLLARS = 90;

export class ShotsView {
  private readonly collars: Hoops;
  private readonly shards: GlassShards;
  private readonly swells: GroundSwells;
  private readonly offered: OfferedCrystals;
  private readonly thrown: ThrownCrystals;
  /** Everything here that is written afresh each frame. */
  private readonly pools: readonly InstancedDraw[];

  constructor(scene: THREE.Scene) {
    const tray = sharedCrystalTray(scene);
    const rubber = { surface: 'rubber', scale: 0.9, glow: '#ffffff', segments: 36 } as const;
    this.collars = new Hoops(scene, MOST_COLLARS, rubber);
    this.shards = new GlassShards(scene);
    this.swells = new GroundSwells(scene);
    this.pools = [this.collars, this.shards, this.swells];
    this.offered = new OfferedCrystals(tray, this.collars);
    this.thrown = new ThrownCrystals(tray, this.collars);
  }

  update(frame: Frame): void {
    for (const pool of this.pools) pool.begin();
    for (const shot of frame.world.shots) this.draw(shot, frame);
    for (const pool of this.pools) pool.end();
  }

  private draw(shot: Shot, frame: Frame): void {
    if (shot.ring) return this.swells.add(shot, shot.ring);
    const { visible } = frame;
    if (Math.hypot(shot.x - visible.x, shot.y - visible.y) > visible.r + MARGIN) return;
    const height = frame.ground(shot.x, shot.y) + HEIGHT;
    if (shot.fromPlayer) this.thrown.add(shot, height, frame);
    else if (shot.power) this.offered.add(shot, shot.power, height, frame);
    else this.shards.add(shot, height, frame);
  }
}
