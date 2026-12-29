// Soft noise for shaders. Worked out by hand it takes four sines and three blends a time, and a floor that fills the screen
// asks for it seven times for every pixel. Here the card reads it from a small picture of luck, once, already blended.
import * as THREE from 'three';
import { seededRandom } from '../math/index.ts';

/** So many cells until it repeats: with cells of 7 units and more nobody walks that far in a straight line. */
const SIDE = 256;

function luck(): THREE.DataTexture {
  const random = seededRandom(1311);
  const pixels = Uint8Array.from({ length: SIDE * SIDE }, () => random() * 256);
  const texture = new THREE.DataTexture(pixels, SIDE, SIDE, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** The same 64 kB for every land, kept for as long as the page lives. */
export const NOISE = { tNoise: { value: luck() } };

/** `noise(p)`: 0 to 1, one value for each whole number of p and smooth between them. Needs the uniforms of NOISE. */
export const NOISE_GLSL = /* glsl */ `
uniform sampler2D tNoise;
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  return textureLod(tNoise, (i + f * f * (3. - 2. * f) + .5) / ${SIDE}., 0.).r;
}
`;
