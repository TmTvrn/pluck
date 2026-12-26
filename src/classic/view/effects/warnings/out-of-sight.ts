// Danger beyond the edge of the picture: a red-hot splinter stands at the rim, on the side it comes from.
import * as THREE from 'three';
import type { Vec } from '../../../../math/index.ts';
import { angleOf } from '../../../../math/index.ts';
import type { Shot, World } from '../../../model/index.ts';
import type { WarningPen } from './pen.ts';
import { HEAT, clamp01 } from './pen.ts';

const MOST_SPLINTERS = 3;
/** Shots that take longer than this to arrive are not announced, in seconds. */
const FURTHEST_AHEAD = 1.6;
/** Shots that will pass further away than this are none of your business, in units. */
const NEAREST_PASS = 90;
/** The picture runs from -1 to 1. Splinters stand at `RIM`; things within `SEEN` need none. */
const RIM = 0.9;
const SEEN = 0.98;

export interface Threat extends Vec {
  /** Seconds until it arrives. */
  eta: number;
}

const onScreen = new THREE.Vector3();
const ray = new THREE.Vector3();

/** The shot as a threat, if it is one. */
export function threatOf(shot: Shot, { top }: World): Threat | undefined {
  const { x, y, ring } = shot;
  const dx = top.x - x;
  const dy = top.y - y;
  if (ring) {
    const gap = Math.hypot(dx, dy) - shot.r;
    return gap > 0 ? { x, y, eta: gap / ring.speed } : undefined;
  }
  if (shot.power) return undefined;
  const vx = shot.vx - top.vx;
  const vy = shot.vy - top.vy;
  const speedSquared = vx * vx + vy * vy;
  if (speedSquared < 1) return undefined;
  const eta = (dx * vx + dy * vy) / speedSquared;
  if (eta < 0 || eta > FURTHEST_AHEAD) return undefined;
  return Math.hypot(dx - vx * eta, dy - vy * eta) < NEAREST_PASS ? { x, y, eta } : undefined;
}

/** Marks the most urgent threats that cannot be seen. */
export function markOutOfSight(pen: WarningPen, threats: Threat[]): void {
  threats.sort((a, b) => a.eta - b.eta);
  let marked = 0;
  for (const threat of threats) {
    if (marked >= MOST_SPLINTERS) break;
    if (markAtRim(pen, threat)) marked++;
  }
}

/** Finds the ground under the rim of the picture on the threat's side. False if the threat is in plain sight. */
function markAtRim(pen: WarningPen, threat: Threat): boolean {
  const { lens, world, camera } = pen.frame;
  onScreen.set(threat.x, pen.groundAt(threat) + 10, threat.y).project(lens);
  const isBehind = onScreen.z > 1;
  if (!isBehind && Math.abs(onScreen.x) < SEEN && Math.abs(onScreen.y) < SEEN) return false;
  const toRim = RIM / Math.max(Math.abs(onScreen.x), Math.abs(onScreen.y), 0.01);
  const scale = isBehind ? -toRim : toRim;
  ray
    .set(onScreen.x * scale, onScreen.y * scale, 0.5)
    .unproject(lens)
    .sub(lens.position);
  const height = pen.groundAt(world.top) + 24;
  const steps = (height - lens.position.y) / (ray.y || -1);
  if (steps <= 0) return false;
  const x = lens.position.x + ray.x * steps;
  const y = lens.position.z + ray.z * steps;
  const size = camera.distance * 0.0125 * (1 + 0.5 * clamp01(1 - threat.eta / 1.5));
  pen.splinters.put(x, height, y, angleOf(threat.x - x, threat.y - y), size, size, size, HEAT, 0.7);
  return true;
}
