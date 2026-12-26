// What each land puts into the picture besides what all of them share: its look, its plants and hills, and its creatures.
import type * as THREE from 'three';
import type { World } from '../model/index.ts';
import type { PaintTexture } from './ground.ts';
import type { Look } from './materials.ts';
import type { Part } from './part.ts';

export interface Scenery {
  look: Look;
  parts(scene: THREE.Scene, paint: PaintTexture, world: World): Part[];
}
