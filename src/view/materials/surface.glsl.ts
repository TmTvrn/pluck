// How each kind of surface takes the light, and the shader code that lays its texture on. Shared by matte() and the ground.
import * as THREE from 'three';
import type { Surface } from '../../theme/index.ts';
import { SURFACE_ID, bakeSurfaces } from './surface-textures.ts';

interface SurfaceLight {
  roughness: number;
  /** Light caught at the rim, and how tight that rim is. */
  rim: number;
  rimTightness: number;
  /** Light soaking past the edge of the shade. */
  soak: number;
  /** A wet coat over everything. */
  coat: number;
  /** How strongly the texture bends the light. */
  relief: number;
}

export const SURFACE_LIGHT: Record<Surface, SurfaceLight> = {
  rubber: { roughness: 0.5, rim: 0.34, rimTightness: 2.4, soak: 0.3, coat: 0, relief: 0.2 },
  flock: { roughness: 1, rim: 0.62, rimTightness: 1.5, soak: 0.16, coat: 0, relief: 0.5 },
  ribbed: { roughness: 0.46, rim: 0.4, rimTightness: 2.2, soak: 0.38, coat: 0, relief: 0.7 },
  pores: { roughness: 0.92, rim: 0.36, rimTightness: 2, soak: 0.3, coat: 0, relief: 0.7 },
  weave: { roughness: 0.8, rim: 0.34, rimTightness: 1.9, soak: 0.14, coat: 0, relief: 0.75 },
  plaster: { roughness: 0.95, rim: 0.16, rimTightness: 2.4, soak: 0.2, coat: 0, relief: 0.6 },
  glaze: { roughness: 0.3, rim: 0.2, rimTightness: 2.8, soak: 0.3, coat: 0.8, relief: 0.5 },
  hide: { roughness: 0.6, rim: 0.34, rimTightness: 2.1, soak: 0.26, coat: 0, relief: 0.55 },
};

const SURFACES = Object.keys(SURFACE_ID) as Surface[];
const COUNT = SURFACES.length;

const makeUniforms = () => ({
  uSurfaces: { value: bakeSurfaces() },
  // Roughness, rim, rim tightness, soak.
  uSurfaceLight: {
    value: SURFACES.map((name) => {
      const light = SURFACE_LIGHT[name];
      return new THREE.Vector4(light.roughness, light.rim, light.rimTightness, light.soak);
    }),
  },
  // Coat, relief.
  uSurfaceCoat: {
    value: SURFACES.map((name) => new THREE.Vector2(SURFACE_LIGHT[name].coat, SURFACE_LIGHT[name].relief)),
  },
});
let uniforms: ReturnType<typeof makeUniforms> | undefined;
/** What SURFACE_GLSL reads: one set, shared by every material. Made on first use, as the textures take a moment. */
export const surfaceUniforms = (): ReturnType<typeof makeUniforms> => (uniforms ??= makeUniforms());

export const SURFACE_GLSL = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uSurfaces;
uniform vec4 uSurfaceLight[${COUNT}];
uniform vec2 uSurfaceCoat[${COUNT}];

/* One texture: slope in xy, height in z, openness to the light in w. */
vec4 surfaceTexture(vec2 at, vec2 dx, vec2 dy, float id) {
  vec4 texel = textureGrad(uSurfaces, vec3(at, id), dx, dy);
  texel.xy = (texel.xy - .498) * 4.;
  return texel;
}

/* Lays texture 'id' over a solid from three sides. Gives the slope in object space, and height and openness in 'body'. */
void surfaceOnSolid(vec3 point, vec3 facing, float id, out vec3 slope, out vec2 body) {
  vec3 dx = dFdx(point), dy = dFdy(point);
  slope = vec3(0.);
  body = vec2(0.);
  vec3 share = facing * facing;
  share *= share;
  share /= share.x + share.y + share.z + 1e-5;

  /* Ribs run round the upright axis: rings on top, hoops up the sides. */
  if (id == ${SURFACE_ID.ribbed}.) {
    float radius = length(point.xz) + 1e-4;
    vec2 outward = point.xz / radius;
    float isTop = step(.55, share.y);
    share.y = max(isTop, smoothstep(.25, .75, share.y));
    share.xz = vec2(1. - share.y);
    vec2 radiusStep = vec2(dot(dx.xz, outward), dot(dy.xz, outward));
    if (share.y > .01) {
      vec4 texel = surfaceTexture(vec2(.5, radius), vec2(0., radiusStep.x), vec2(0., radiusStep.y), id);
      slope.xz += outward * texel.y * share.y;
      body += texel.zw * share.y;
    }
    if (share.y < .99) {
      vec4 texel = surfaceTexture(vec2(.5, point.y), vec2(0., dx.y), vec2(0., dy.y), id);
      slope.y += texel.y * share.x;
      body += texel.zw * share.x;
    }
    return;
  }

  if (share.y > .02) {
    vec4 texel = surfaceTexture(point.xz, dx.xz, dy.xz, id);
    slope.xz += texel.xy * share.y;
    body += texel.zw * share.y;
  }
  if (share.x > .02) {
    vec4 texel = surfaceTexture(point.zy, dx.zy, dy.zy, id);
    slope.zy += texel.xy * share.x;
    body += texel.zw * share.x;
  }
  if (share.z > .02) {
    vec4 texel = surfaceTexture(point.xy, dx.xy, dy.xy, id);
    slope.xy += texel.xy * share.z;
    body += texel.zw * share.z;
  }
}
`;
