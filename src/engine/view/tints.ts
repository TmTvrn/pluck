// Which of the land's five colours belongs to a place.
import * as THREE from 'three';
import { TINTS, tintAt } from '../model/index.ts';
import { TINT_COLORS, TINT_VIAS } from './materials.ts';

/** The colour of a place, mixed the clean way round where two of them meet. */
export function tintColor(x: number, y: number): THREE.Color {
  const at = tintAt(x, y);
  const low = Math.min(3, Math.floor(at));
  const share = (at - low) * 2;
  const via = new THREE.Color(TINT_VIAS[low]!);
  return share < 1
    ? new THREE.Color(TINT_COLORS[TINTS[low]!]).lerp(via, share)
    : via.lerp(new THREE.Color(TINT_COLORS[TINTS[low + 1]!]), share - 1);
}

/** One of the five as it is, never mixed. Where two of them meet, chance picks, more often the nearer one. */
export function pureTint(x: number, y: number): THREE.Color {
  const at = tintAt(x, y);
  const low = Math.floor(at);
  const pick = Math.random() < at - low ? Math.min(TINTS.length - 1, low + 1) : low;
  return new THREE.Color(TINT_COLORS[TINTS[pick]!]);
}
