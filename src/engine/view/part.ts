// What every part of the picture has to offer. view.ts makes one of each and calls them in turn.
import type * as THREE from 'three';
import type { GameEvent, World } from '../model/index.ts';

export interface Frame {
  world: World;
  events: readonly GameEvent[];
  /** Seconds since the last frame, and since the picture began. Both run on through a hit stop. */
  dt: number;
  time: number;
  /** Where the camera is looking on the ground, for hiding what is far away. */
  focus: { x: number; y: number };
  lens: THREE.PerspectiveCamera;
  /** The player asked for less motion. */
  calm: boolean;
  /** 0 to 1 while you meet the creature for the first time: its moment to show what it is like. */
  greets?: number;
}

/** Whatever stands farther than this from where the camera looks cannot be in the picture. */
export const IN_SIGHT = 1700;

export interface Part {
  update(frame: Frame): void;
  /** Gives back what cannot be found by going through the scene: textures that only a shader knows of, and the like. */
  dispose?(): void;
  /** One of everything that only turns up later. Made ready while the land is still hidden, and not shown. */
  rehearse?(): Iterable<THREE.Object3D>;
}
