// What the lens really covers on the ground: much less than a circle, so much less to draw.
import * as THREE from 'three';
import type { Frame } from './stage.ts';
export interface Footprint {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
const v = new THREE.Vector3();
/** Fills `o` with the ground box under the four corners of the screen, plus a margin for tall things and shadows. */
export function measureFootprint(frame: Frame, o: Footprint, margin = 150): Footprint {
  const c = frame.lens.position;
  const most = frame.camera.distance * 2.1;
  frame.lens.updateMatrixWorld();
  o.x0 = o.y0 = 1e9;
  o.x1 = o.y1 = -1e9;
  for (let i = 0; i < 4; i++) {
    v.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0.5)
      .unproject(frame.lens)
      .sub(c);
    const flat = Math.hypot(v.x, v.z) || 1;
    const t = v.y < -1e-4 ? Math.min(-c.y / v.y, most / flat) : most / flat;
    const x = c.x + v.x * t;
    const y = c.z + v.z * t;
    o.x0 = Math.min(o.x0, x);
    o.x1 = Math.max(o.x1, x);
    o.y0 = Math.min(o.y0, y);
    o.y1 = Math.max(o.y1, y);
  }
  o.x0 -= margin;
  o.x1 += margin;
  o.y0 -= margin;
  o.y1 += margin;
  return o;
}
export const isWithin = (o: Footprint, x: number, y: number, r = 0): boolean =>
  x > o.x0 - r && x < o.x1 + r && y > o.y0 - r && y < o.y1 + r;
