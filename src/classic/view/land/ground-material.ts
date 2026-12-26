import * as THREE from 'three';
import type { LandId } from '../../model/index.ts';
import type { Surface } from '../../theme/index.ts';
import { LAND_LOOK } from '../../theme/index.ts';
import { AWAKENING_UNIFORMS, LAND_IDS, withRipples } from '../ground/index.ts';
import { LIGHT_UNIFORMS, SURFACE_ID, patchShader, surfaceUniforms } from '../materials/index.ts';
import { POURED_PAINT } from './ground-colors.ts';
import {
  GROUND_COLOR,
  GROUND_FRAGMENT_HEAD,
  GROUND_LIGHT,
  GROUND_ROUGHNESS,
  GROUND_TEXTURE,
  GROUND_VERTEX_HEAD,
  HEAVE,
} from './ground-material.glsl.ts';

interface GroundFeel {
  /** What the ground is made of, and what the pattern of ridges over it is made of. */
  base: Surface;
  pattern: Surface;
  /** How wet it looks. Satin at most. */
  coat: number;
  /** How strongly its texture shows. */
  grain: number;
}
const GROUND_FEEL: Record<LandId, GroundFeel> = {
  suede: { base: 'flock', pattern: 'flock', coat: 0, grain: 1 },
  gill: { base: 'ribbed', pattern: 'rubber', coat: 0.16, grain: 1 },
  pith: { base: 'pores', pattern: 'pores', coat: 0, grain: 0.42 },
  marrow: { base: 'rubber', pattern: 'plaster', coat: 0.24, grain: 0.7 },
  tendon: { base: 'hide', pattern: 'weave', coat: 0, grain: 0.5 },
  plaster: { base: 'plaster', pattern: 'plaster', coat: 0, grain: 0.7 },
};
/** Along the seams the ground is hemmed in its own colour, this much darker. */
const HEM_SHADE = 0.8;

const perLand = <T>(value: (land: LandId) => T): { value: T[] } => ({ value: LAND_IDS.map(value) });

export function groundMaterial(): THREE.Material {
  const material = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.9,
    envMapIntensity: 0.55,
    vertexColors: true,
  });
  patchShader(material, {
    name: 'ground',
    uniforms: {
      ...LIGHT_UNIFORMS,
      ...surfaceUniforms(),
      ...AWAKENING_UNIFORMS,
      uGlow: perLand((land) => new THREE.Color(LAND_LOOK[land].glow)),
      uGrain: perLand((land) => GROUND_FEEL[land].grain),
      uLandCoat: perLand((land) => GROUND_FEEL[land].coat),
      uHem: perLand((land) => new THREE.Color(LAND_LOOK[land].mid).multiplyScalar(HEM_SHADE)),
      uPouredHem: { value: POURED_PAINT.map((paint) => paint.mid.clone().multiplyScalar(HEM_SHADE)) },
      uLandSurfaces: perLand((land) => {
        const { base, pattern } = GROUND_FEEL[land];
        return new THREE.Vector2(SURFACE_ID[base], SURFACE_ID[pattern]);
      }),
    },
    vertex: { after: { common: GROUND_VERTEX_HEAD }, before: { project_vertex: HEAVE } },
    fragment: {
      after: {
        common: GROUND_FRAGMENT_HEAD,
        color_fragment: GROUND_COLOR,
        normal_fragment_maps: GROUND_TEXTURE,
      },
      instead: { roughnessmap_fragment: GROUND_ROUGHNESS },
      before: { opaque_fragment: GROUND_LIGHT },
    },
  });
  return withRipples(material);
}
