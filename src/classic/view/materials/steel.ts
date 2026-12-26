import * as THREE from 'three';
import { LIGHT_UNIFORMS } from './light-uniforms.ts';
import { patchShader } from '../../../shaders/index.ts';
import { STUDIO_GLSL } from './studio.glsl.ts';

const REFLECT_STUDIO = /* glsl */ `
{
  vec3 toEye = normalize(vViewPosition);
  vec3 bounced = (vec4(reflect(-toEye, normal), 0.) * viewMatrix).xyz;
  vec3 mirrored = studioAt(bounced, uSoftness);
  float glancing = pow(1. - saturate(dot(normal, toEye)), 4.);
  mirrored = mirrored * .92 + .05;
  outgoingLight += mirrored * mix(diffuseColor.rgb, vec3(1.), glancing) + vLit * (uKey * .6);
}`;

/** Polished metal: reflects this land's own sky, horizon and ground, in crisp bands. */
export function steel(
  roughness = 0.16,
  color: THREE.ColorRepresentation = '#dfe3ea',
): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({
    color,
    roughness: Math.max(0.12, roughness),
    metalness: 1,
    envMapIntensity: 0,
  });
  return patchShader(material, {
    name: 'steel',
    uniforms: { ...LIGHT_UNIFORMS, uSoftness: { value: roughness * 0.5 } },
    vertex: {
      after: { common: 'attribute float aLit;\nvarying float vLit;', begin_vertex: 'vLit = aLit;' },
    },
    fragment: {
      after: { common: `uniform float uSoftness;\nvarying float vLit;\n${STUDIO_GLSL}` },
      before: { opaque_fragment: REFLECT_STUDIO },
    },
  });
}
