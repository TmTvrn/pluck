// What each land puts into the picture besides what all of them share: its look, its plants and hills, and its creatures.
import type * as THREE from 'three';
import type { World } from '../model/index.ts';
import { CHINA } from './china.ts';
import { Critters } from './critters.ts';
import { Far } from './far/index.ts';
import { Foes } from './foes/foes.ts';
import type { PaintTexture } from './ground.ts';
import type { Look } from './materials.ts';
import { WHITE_LOOK } from './materials.ts';
import { Mounds } from './mounds.ts';
import type { Part } from './part.ts';
import { Plants } from './plants/plants.ts';
import { Relics } from './relics.ts';
import { Shield } from './shield.ts';
import { Still } from './still.ts';
import { Water } from './water.ts';

export interface Scenery {
  look: Look;
  parts(scene: THREE.Scene, paint: PaintTexture, world: World): Part[];
}

export const WHITE_SCENERY: Scenery = {
  look: { ...WHITE_LOOK, pattern: CHINA },
  parts: (scene, paint, world) => [
    new Plants(scene, paint, world),
    new Relics(scene, paint),
    new Mounds(scene, paint),
    new Water(scene, paint),
    new Still(scene),
    new Shield(scene),
    new Foes(scene),
    new Critters(scene),
    new Far(scene),
  ],
};
