import * as THREE from 'three';
import {
  CRYSTAL_FRAGMENT,
  CRYSTAL_FRAGMENT_HEAD,
  CRYSTAL_VERTEX,
  CRYSTAL_VERTEX_HEAD,
} from './crystal.glsl.ts';
import { LIGHT_UNIFORMS } from './light-uniforms.ts';
import { patchShader } from '../../../shaders/index.ts';

export interface CrystalOptions {
  color: THREE.ColorRepresentation;
  /** What its depths look like. Left out, a darker neighbour of `color`. */
  deep?: THREE.ColorRepresentation;
  /** Lit from inside, 0..1. */
  lit?: number;
  /** Radius of the stone, so its inside is cut in proportion. */
  size?: number;
}

/** Darker, and turned a little further round the colour wheel: warm colours toward red, cool ones toward blue. */
function depthsOf(color: THREE.Color): THREE.Color {
  const { h, s, l } = color.getHSL({ h: 0, s: 0, l: 0 });
  const isWarm = h < 0.17 || h > 0.8;
  return new THREE.Color().setHSL(h + (isWarm ? -0.045 : 0.045) + 1, Math.min(1, s), l * 0.4);
}

/** Cut crystal without a refraction pass. A ray bends in at each facet, bounces between planes hidden inside, and finds the studio; red and blue bend a little differently. */
export function crystal(options: CrystalOptions): THREE.MeshPhysicalMaterial {
  const color = new THREE.Color(options.color);
  const deep = options.deep === undefined ? depthsOf(color) : new THREE.Color(options.deep);
  const material = new THREE.MeshPhysicalMaterial({
    color: '#0a0a0a',
    roughness: 0.12,
    metalness: 0,
    flatShading: true,
    envMapIntensity: 0,
  });
  return patchShader(material, {
    name: 'crystal',
    uniforms: {
      ...LIGHT_UNIFORMS,
      uTint: { value: color },
      uDeep: { value: deep },
      uLit: { value: options.lit ?? 0 },
      uInverseSize: { value: 1 / (options.size ?? 18) },
    },
    vertex: { after: { common: CRYSTAL_VERTEX_HEAD, begin_vertex: CRYSTAL_VERTEX } },
    fragment: {
      after: { common: CRYSTAL_FRAGMENT_HEAD },
      before: { opaque_fragment: CRYSTAL_FRAGMENT },
    },
  });
}
