// You, everything in the air, and the minions.
import type * as THREE from 'three';
import type { GameEvent, World } from '../../model/index.ts';
import type { CrystalTray } from '../crystals/index.ts';
import { glassPulse, sharedCrystalTray } from '../crystals/index.ts';
import type { Frame, ViewPart } from '../stage/index.ts';
import { MinionsView } from './minions/index.ts';
import { ShotsView } from './shots/index.ts';
import { TopView } from './top/index.ts';

/** How fast everything hot beats, in radians a second. */
const PULSE = 17;

export class ActorsView implements ViewPart {
  private readonly tray: CrystalTray;
  private readonly top: TopView;
  private readonly shots: ShotsView;
  private readonly minions: MinionsView;

  constructor(scene: THREE.Scene) {
    this.tray = sharedCrystalTray(scene);
    this.top = new TopView(scene);
    this.shots = new ShotsView(scene);
    this.minions = new MinionsView(scene);
  }

  reset(world: World): void {
    this.top.reset(world);
    this.minions.reset();
  }

  /** Runs after the Holds, who opened the tray of crystals; this closes it. */
  update(frame: Frame, events: readonly GameEvent[]): void {
    glassPulse.value = frame.calm ? 0.5 : 0.5 + 0.5 * Math.sin(frame.time * PULSE);
    this.top.update(frame, events);
    this.shots.update(frame);
    this.minions.update(frame);
    this.tray.end();
  }
}
