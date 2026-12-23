// The contract between view.ts and the parts of the picture.
import type * as THREE from 'three';
import type { Camera, GameEvent, World } from '../../model/index.ts';

/** Everything a part of the picture is told about the moment to be drawn. */
export interface Frame {
  world: World;
  /** Where we look at the flat world from. `lens` is the same thing as three.js sees it. */
  camera: Camera;
  lens: THREE.PerspectiveCamera;
  scene: THREE.Scene;
  /** Seconds the view has been running, and since the last frame. Not the world's clock: it runs on through a hit stop. */
  time: number;
  dt: number;
  /** The player asked for less motion. */
  calm: boolean;
  /** 1 on a fast machine, down to 0.5 on a slow one. */
  quality: number;
  /** A circle on the ground that covers about what is on screen. */
  visible: { x: number; y: number; r: number };
  /** Height of the ground under a point. */
  ground: (x: number, y: number) => number;
}

/** A part of the picture: the land, the table, the Holds... */
export interface ViewPart {
  /** A new world has begun: forget what belonged to the last one. */
  reset(world: World): void;
  /** Called once a frame, with everything that happened since the last. */
  update(frame: Frame, events: readonly GameEvent[]): void;
}
