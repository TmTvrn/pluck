// Every surface in the white world, made from numbers: no image files. Ask for a material here, never build one elsewhere.
import * as THREE from 'three';
import { tilingNoise } from '../../math/index.ts';
import type { Tint } from '../model/index.ts';

/** The five sleeping colours. */
export const TINT_COLORS: Record<Tint, string> = {
  red: '#ff2f3d',
  gold: '#ffab0f',
  green: '#1fc75a',
  blue: '#1496f5',
  violet: '#8f4bf0',
};
export const PORCELAIN = '#f4eff2';
export const MINT = '#22c997';
export const INK = '#2a1a3a';

/** Seconds, shared by every shader that moves by itself. */
export const TIME = { value: 0 };

let glaze: { bump: THREE.Texture; rough: THREE.Texture } | undefined;
/** Fired glaze: a slow swell, a few pits, and polish worn uneven by handling. */
function glazeTextures(): { bump: THREE.Texture; rough: THREE.Texture } {
  if (glaze) return glaze;
  const size = 256;
  const make = (level: (u: number, v: number) => number): THREE.Texture => {
    const pixels = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      const value = Math.max(0, Math.min(255, 255 * level((i % size) / size, Math.floor(i / size) / size)));
      pixels.set([value, value, value, 255], i * 4);
    }
    const texture = new THREE.DataTexture(pixels, size, size);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  };
  const scuff = (u: number, v: number): number => Math.max(0, tilingNoise(u, v, 90, 14, 3) - 0.72) * 2.4;
  glaze = {
    bump: make(
      (u, v) => 0.6 * tilingNoise(u, v, 6, 6, 1) + 0.3 * tilingNoise(u, v, 40, 40, 2) - 0.2 * scuff(u, v),
    ),
    rough: make((u, v) => 0.45 + 0.3 * tilingNoise(u, v, 9, 9, 4) + 0.5 * scuff(u, v)),
  };
  return glaze;
}

/** Blank glazed porcelain, or any colour of it. */
export function porcelain(color: THREE.ColorRepresentation = PORCELAIN): THREE.MeshPhysicalMaterial {
  const { bump, rough } = glazeTextures();
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.62,
    roughnessMap: rough,
    bumpMap: bump,
    bumpScale: 0.6,
    clearcoat: 0.7,
    clearcoatRoughness: 0.18,
    sheen: 0.3,
    sheenColor: new THREE.Color('#ffd9e6'),
  });
}

/** Lit from inside. `strength` above 1 blooms. */
export function glow(color: THREE.ColorRepresentation, strength = 1.6): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(strength),
    toneMapped: false,
  });
}
