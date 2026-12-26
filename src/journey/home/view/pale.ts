// How much of its colour each slice of the island has lost: 0 none, 1 all of it. Only the story of how it began uses it.
// The seventh is the middle and the beach.
import type * as THREE from 'three';
import { patchShader } from '../../../view/materials/index.ts';
import { APART, FROM } from '../land.ts';

export const PALE = { value: [0, 0, 0, 0, 0, 0, 0] };

/** `paled` leaves only a hint of light and dark in a colour. */
export const PALE_GLSL = /* glsl */ `
uniform float uPale[7];
float paleOf(vec2 p) {
  float slice = mod(atan(p.y, p.x) - ${((FROM - APART / 2) * (Math.PI / 180)).toFixed(5)}, 6.2831853) / ${(APART * (Math.PI / 180)).toFixed(5)};
  int i = slice > 6. || length(p) < 400. || length(p) > 960. ? 6 : int(slice);
  return uPale[i];
}
vec3 paled(vec3 c, float pale) {
  float light = dot(c, vec3(.3, .59, .11));
  return mix(c, vec3(.93, .90, .86) * mix(.5, 1., smoothstep(.0, .3, light)), pale);
}
`;

/** Patched first, it comes last, over everything else that colours the thing. */
export function pales<M extends THREE.Material>(material: M): M {
  return patchShader(material, {
    name: 'home-pale',
    uniforms: { uPale: PALE },
    vertex: {
      after: {
        common: 'varying vec2 vPaleAt;',
        project_vertex: `
  { vec4 spot = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      spot = instanceMatrix * spot;
    #endif
    vPaleAt = (modelMatrix * spot).xz; }`,
      },
    },
    fragment: {
      after: {
        common: `varying vec2 vPaleAt;${PALE_GLSL}`,
        color_fragment: 'diffuseColor.rgb = paled(diffuseColor.rgb, paleOf(vPaleAt));',
      },
    },
  });
}
