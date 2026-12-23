// What the lens really covers on the ground: much less than a circle, so much less to draw.
import * as THREE from 'three';
import type { Frame } from './frame.ts';

/** A box on the ground. */
export interface Footprint {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
export const makeFootprint = (): Footprint => ({ x0: 0, x1: 0, y0: 0, y1: 0 });

const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;
const ray = new THREE.Vector3();

/** Fills `footprint` with the ground under the four corners of the screen, plus a margin for tall things and shadows. */
export function measureFootprint({ lens, camera }: Frame, footprint: Footprint, margin = 150): Footprint {
  const eye = lens.position;
  const farthest = camera.distance * 2.1;
  lens.updateMatrixWorld();
  footprint.x0 = footprint.y0 = 1e9;
  footprint.x1 = footprint.y1 = -1e9;
  for (const [across, up] of CORNERS) {
    ray.set(across, up, 0.5).unproject(lens).sub(eye);
    const sideways = Math.hypot(ray.x, ray.z) || 1;
    const looksDown = ray.y < -1e-4;
    const reach = looksDown ? Math.min(-eye.y / ray.y, farthest / sideways) : farthest / sideways;
    const x = eye.x + ray.x * reach;
    const y = eye.z + ray.z * reach;
    footprint.x0 = Math.min(footprint.x0, x);
    footprint.x1 = Math.max(footprint.x1, x);
    footprint.y0 = Math.min(footprint.y0, y);
    footprint.y1 = Math.max(footprint.y1, y);
  }
  footprint.x0 -= margin;
  footprint.x1 += margin;
  footprint.y0 -= margin;
  footprint.y1 += margin;
  return footprint;
}

/** Whether a circle at (x, y) touches the footprint's box. */
export const isWithin = (footprint: Footprint, x: number, y: number, radius = 0): boolean =>
  x > footprint.x0 - radius &&
  x < footprint.x1 + radius &&
  y > footprint.y0 - radius &&
  y < footprint.y1 + radius;
