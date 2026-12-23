// The Holds as creatures. One file per kind here; this one makes, updates and lets them go.
import type * as THREE from 'three';
import type { GameEvent, Hold, HoldKind, World } from '../../model/index.ts';
import { sharedCrystalTray } from '../crystals/index.ts';
import type { Frame, ViewPart } from '../stage/index.ts';
import type { Distance, HoldBody } from './body/index.ts';
import { Clutch } from './clutch.ts';
import { Gulper } from './gulper.ts';
import { Listener } from './listener.ts';
import { Looker } from './looker.ts';
import { Still } from './still.ts';
import { Throb } from './throb.ts';

const CREATURES: Record<HoldKind, new (hold: Hold, scene: THREE.Scene) => HoldBody> = {
  looker: Looker,
  listener: Listener,
  gulper: Gulper,
  throb: Throb,
  clutch: Clutch,
  still: Still,
};

/**
 * Camera distances. Going far takes a little more than coming back, so that the picture does not flicker
 * between.
 */
const FAR = 1900;
const NEAR_AGAIN = 1780;
const SPECK = 3000;

export class HoldsView implements ViewPart {
  private creatures: HoldBody[] = [];
  private readonly distance: Distance = { isFar: false, isSpeck: false };

  constructor(private readonly scene: THREE.Scene) {}

  reset(world: World): void {
    for (const creature of this.creatures) creature.dispose();
    this.creatures = world.holds.map((hold) => new CREATURES[hold.kind](hold, this.scene));
  }

  /** Runs before the actors, who close the tray of crystals; this opens it. */
  update(frame: Frame, events: readonly GameEvent[]): void {
    const { distance } = frame.camera;
    this.distance.isFar = distance > (this.distance.isFar ? NEAR_AGAIN : FAR);
    this.distance.isSpeck = distance > SPECK;
    sharedCrystalTray(this.scene).begin(this.distance.isFar);
    for (const creature of this.creatures) creature.update(frame, events, this.distance);
  }
}
