// The stuff of Holds: matte that swells, cracks, gathers dust and lights up, all of a Hold at once.
import type * as THREE from 'three';
import type { Bend } from '../../geometry/index.ts';
import { addSolid, bendMaterial } from '../../geometry/index.ts';
import type { MatteOptions } from '../../materials/index.ts';
import { matte } from '../../materials/index.ts';
import { DUST_AND_FLASH, FLAKING, FLESH_HEAD } from './flesh.glsl.ts';

/** What a whole Hold shares. */
export interface Mood {
  /** How dusty with sleep, 0..1. */
  uDust: { value: number };
  /** How a blow lights it. */
  uFlash: { value: number };
  /** How far it has wound up to strike, 0..1. */
  uWindUp: { value: number };
  /** Seconds. */
  uClock: { value: number };
  /** How far its plaster has come away, and shown what was under it. */
  uLoose: { value: number };
}

export const makeMood = (): Mood => ({
  uDust: { value: 1 },
  uFlash: { value: 0 },
  uWindUp: { value: 0 },
  uClock: { value: 0 },
  uLoose: { value: 0 },
});

export interface FleshBend extends Bend {
  /** Painted over the flaking plaster. */
  paintOver?: string;
}

const AS_IT_IS: Bend = { name: 'still', vertex: 'void bend(inout vec3 point, inout vec3 normal) {}' };

/** Matte flesh that shares its Hold's mood, bent if you say how. */
export const flesh = (
  options: MatteOptions,
  mood: Mood,
  bend: FleshBend = AS_IT_IS,
): THREE.MeshPhysicalMaterial =>
  bendMaterial(matte(options), {
    // Unless told otherwise its grain rides on the shape, and does not swim as that moves.
    grain: 'position',
    ...bend,
    name: `${bend.name}~`,
    fragment: `${FLESH_HEAD}\n${bend.fragment ?? ''}`,
    uniforms: { ...bend.uniforms, ...mood },
    paint: `${bend.paint ?? ''}${FLAKING}${bend.paintOver ?? ''}${DUST_AND_FLASH}`,
  });

/** A piece of flesh, made and hung on `parent`. */
export const addFlesh = (
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  options: MatteOptions,
  mood: Mood,
  bend?: FleshBend,
): THREE.Mesh => addSolid(parent, geometry, flesh(options, mood, bend), bend);
