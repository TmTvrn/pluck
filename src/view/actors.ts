// OWNER: Sculptor. You, everything thrown, and the minions.
import type * as THREE from 'three';
import type { GameEvent, World } from '../types.ts';
import type { Frame } from './stage.ts';
import { trayOf } from './holds/clay.ts';
import type { Tray } from './holds/clay.ts';
import { MinionsView } from './actors/minions.ts';
import { ShotsView } from './actors/shots.ts';
import { TopView } from './actors/top.ts';
export class ActorsView {
  private top: TopView;
  private shots: ShotsView;
  private minions: MinionsView;
  private tray: Tray;
  constructor(scene: THREE.Scene) {
    this.tray = trayOf(scene);
    this.top = new TopView(scene);
    this.shots = new ShotsView(scene);
    this.minions = new MinionsView(scene);
  }
  reset(w: World): void {
    this.top.reset(w);
    this.minions.reset(w);
  }
  /** Runs after the Holds, who opened the tray of gems; this closes it. */
  update(f: Frame, e: readonly GameEvent[]): void {
    this.top.update(f, e);
    this.shots.update(f);
    this.minions.update(f);
    this.tray.end();
  }
}
