// What debris is made of. All but crystal are white, and take their colour from each piece.
import * as THREE from 'three';
import { crystal, matte, steel } from '../../materials/index.ts';
import { FRAGMENT_SIZE } from './debris-shapes.ts';

export const crystalStuff = (color: string, lit: number, size = FRAGMENT_SIZE): THREE.Material =>
  crystal({ color, lit, size });

export const rubberStuff = (): THREE.Material =>
  matte({ color: '#ffffff', surface: 'rubber', scale: 1.4, glow: '#c9a08c' });

export const flockStuff = (): THREE.Material =>
  matte({ color: '#ffffff', surface: 'flock', scale: 1.6, glow: '#d8b8b0' });

export function hotSteelStuff(): THREE.Material {
  const material = steel(0.12);
  material.emissive = new THREE.Color('#ff9a4a');
  material.emissiveIntensity = 0.35;
  return material;
}
