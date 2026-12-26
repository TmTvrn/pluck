import * as THREE from 'three';
import type { Surface } from '../../theme/index.ts';
import { LIGHT_UNIFORMS } from './light-uniforms.ts';
import {
  MATTE_FRAGMENT_HEAD,
  MATTE_LIGHT,
  MATTE_ROUGHNESS,
  MATTE_TEXTURE,
  MATTE_VERTEX,
  MATTE_VERTEX_COLOR,
  MATTE_VERTEX_HEAD,
} from './matte.glsl.ts';
import { patchShader } from '../../../shaders/index.ts';
import { SURFACE_ID, TEXTURE_TILE } from './surface-textures.ts';
import { SURFACE_LIGHT, surfaceUniforms } from './surface.glsl.ts';

export interface MatteOptions {
  color: THREE.ColorRepresentation;
  /** What it is made of, to the touch. */
  surface?: Surface;
  /** Texture frequency per world unit: one tile covers 24 / scale. */
  scale?: number;
  /** Colour light takes at glancing angles, as if it soaked in. */
  glow?: THREE.ColorRepresentation;
  emissive?: THREE.ColorRepresentation;
  vertexColors?: boolean;
  /** The geometry was made by fuse(): each piece brings its own colour, surface and whether instanceColor tints it. */
  mixed?: boolean;
}

/** Soft-touch matte: diffuse, grained, with light that soaks round the edges like cast silicone. */
export function matte(options: MatteOptions): THREE.MeshPhysicalMaterial {
  const { surface = 'rubber', scale = 0.5, mixed = false } = options;
  const color = new THREE.Color(options.color);
  const glow = new THREE.Color(options.glow ?? color.clone().offsetHSL(0.02, 0.1, 0.18));
  const material = new THREE.MeshPhysicalMaterial({
    color,
    roughness: SURFACE_LIGHT[surface].roughness,
    metalness: 0,
    envMapIntensity: 0.6,
    vertexColors: options.vertexColors ?? mixed,
    emissive: new THREE.Color(options.emissive ?? 0),
  });
  if (mixed) material.defines = { ...material.defines, MIXED: '' };
  return patchShader(material, {
    name: 'matte',
    uniforms: {
      ...LIGHT_UNIFORMS,
      ...surfaceUniforms(),
      uGlow: { value: glow },
      uGrainScale: { value: scale / TEXTURE_TILE },
      uSurfaceId: { value: SURFACE_ID[surface] },
    },
    vertex: {
      after: { common: MATTE_VERTEX_HEAD, color_vertex: MATTE_VERTEX_COLOR, begin_vertex: MATTE_VERTEX },
    },
    fragment: {
      after: { common: MATTE_FRAGMENT_HEAD, normal_fragment_maps: MATTE_TEXTURE },
      instead: { roughnessmap_fragment: MATTE_ROUGHNESS },
      before: { opaque_fragment: MATTE_LIGHT },
    },
  });
}
