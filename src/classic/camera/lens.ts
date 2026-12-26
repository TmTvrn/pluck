// The lens: where things fall on screen, and how far back to sit to see them.
import type { Vec } from '../../math/index.ts';
import type { Camera } from '../model/index.ts';

/** Half the lens's height, as the stage builds it (30 degrees). */
export const LENS_TANGENT = Math.tan((15 * Math.PI) / 180);

/** Where the lens is and which way it points. */
export type Pose = Pick<Camera, 'x' | 'y' | 'distance' | 'tilt' | 'turn'>;

/** Where a point falls on screen: -1..1 both ways, y up. `depth` is its distance along the lens. */
export function onScreen(
  pose: Pose,
  aspect: number,
  point: Vec,
  height = 0,
): { x: number; y: number; depth: number } {
  const sinTurn = Math.sin(pose.turn);
  const cosTurn = Math.cos(pose.turn);
  const sinTilt = Math.sin(pose.tilt);
  const cosTilt = Math.cos(pose.tilt);
  const x = point.x - pose.x;
  const y = point.y - pose.y;
  const depth = pose.distance - x * sinTurn * sinTilt - height * cosTilt - y * cosTurn * sinTilt;
  return {
    x: (x * cosTurn - y * sinTurn) / (depth * LENS_TANGENT * aspect),
    y: (-x * sinTurn * cosTilt + height * sinTilt - y * cosTurn * cosTilt) / (depth * LENS_TANGENT),
    depth,
  };
}

/** Something to keep in the frame, with `r` room round it. */
export interface Subject extends Vec {
  r: number;
}

/** How far back to sit so that every subject stays within these shares of the frame. */
export function distanceToSee(
  subjects: readonly Subject[],
  { x: centreX, y: centreY, tilt, turn }: Pose,
  aspect: number,
  shareAcross: number,
  shareUp: number,
): number {
  const sinTurn = Math.sin(turn);
  const cosTurn = Math.cos(turn);
  const sinTilt = Math.sin(tilt);
  const cosTilt = Math.cos(tilt);
  let distance = 0;
  for (const subject of subjects) {
    const x = subject.x - centreX;
    const y = subject.y - centreY;
    const nearer = (x * sinTurn + y * cosTurn) * sinTilt;
    const across = Math.abs(x * cosTurn - y * sinTurn) + subject.r;
    const up = (Math.abs(x * sinTurn + y * cosTurn) + subject.r) * cosTilt;
    distance = Math.max(
      distance,
      across / (LENS_TANGENT * aspect * shareAcross) + nearer,
      up / (LENS_TANGENT * shareUp) + nearer,
    );
  }
  return distance;
}
