// How things feel, baked once into one stack of tiling textures.
// Red and green hold the slope, blue the height, alpha how open the surface is to the light.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import type { Surface } from '../../theme/index.ts';
import { SURFACE_SHAPES } from './surface-heights.ts';

/** Which layer of the stack each surface is on. */
export const SURFACE_ID: Record<Surface, number> = {
  rubber: 0,
  flock: 1,
  ribbed: 2,
  pores: 3,
  weave: 4,
  plaster: 5,
  glaze: 6,
  hide: 7,
};
/** One tile covers this many texture units; its size in the world is TEXTURE_TILE / scale. */
export const TEXTURE_TILE = 24;
/** Pixels along one side of a tile. A power of two, so that `& WRAP` comes round at the edges. */
const SIZE = 256;
const WRAP = SIZE - 1;

let stack: THREE.DataArrayTexture | undefined;
/** The stack, one layer per surface. Baked on first use. */
export function bakeSurfaces(): THREE.DataArrayTexture {
  if (stack) return stack;
  const layers = Object.entries(SURFACE_ID) as [Surface, number][];
  const pixels = new Uint8Array(SIZE * SIZE * 4 * layers.length);
  for (const [surface, layer] of layers) {
    const start = layer * SIZE * SIZE * 4;
    bakeLayer(surface, pixels.subarray(start, start + SIZE * SIZE * 4));
  }
  stack = new THREE.DataArrayTexture(pixels, SIZE, SIZE, layers.length);
  stack.format = THREE.RGBAFormat;
  stack.type = THREE.UnsignedByteType;
  stack.wrapS = stack.wrapT = THREE.RepeatWrapping;
  stack.minFilter = THREE.LinearMipmapLinearFilter;
  stack.magFilter = THREE.LinearFilter;
  stack.generateMipmaps = true;
  stack.anisotropy = 4;
  stack.needsUpdate = true;
  return stack;
}

function bakeLayer(surface: Surface, pixels: Uint8Array): void {
  const { height, depth } = SURFACE_SHAPES[surface];
  const heights = new Float32Array(SIZE * SIZE);
  let sum = 0;
  for (let row = 0; row < SIZE; row++)
    for (let column = 0; column < SIZE; column++)
      sum += heights[row * SIZE + column] = height((column + 0.5) / SIZE, (row + 0.5) / SIZE);
  const mean = sum / (SIZE * SIZE);

  const heightAt = (column: number, row: number): number => heights[(row & WRAP) * SIZE + (column & WRAP)]!;
  const steepness = (SIZE / 2) * depth;
  let at = 0;
  for (let row = 0; row < SIZE; row++)
    for (let column = 0; column < SIZE; column++) {
      const here = heightAt(column, row);
      const around =
        (heightAt(column + 6, row) +
          heightAt(column - 6, row) +
          heightAt(column, row + 6) +
          heightAt(column, row - 6) +
          heightAt(column + 4, row + 4) +
          heightAt(column - 4, row + 4) +
          heightAt(column + 4, row - 4) +
          heightAt(column - 4, row - 4)) /
        8;
      const slopeX = (heightAt(column + 1, row) - heightAt(column - 1, row)) * steepness;
      const slopeY = (heightAt(column, row + 1) - heightAt(column, row - 1)) * steepness;
      pixels[at++] = 127.5 + 127.5 * clamp(slopeX, -1, 1);
      pixels[at++] = 127.5 + 127.5 * clamp(slopeY, -1, 1);
      pixels[at++] = 255 * clamp(0.5 + here - mean, 0, 1);
      pixels[at++] = 255 * clamp(0.7 + (here - around) * 1.6, 0, 1);
    }
}
