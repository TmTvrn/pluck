import * as THREE from 'three';

/**
 * Spins a profile of [radius, height] corners about y (list it bottom to top along the outside), rounding
 * each corner by up to `rounding`, or by a third value given with that corner.
 */
export function lathe(
  profile: readonly (readonly number[])[],
  rounding = 3,
  segments = 40,
): THREE.LatheGeometry {
  const corners = profile.map(([radius, height]) => new THREE.Vector2(radius!, height!));
  const line = corners.flatMap((corner, i) => {
    const before = corners[i - 1];
    const after = corners[i + 1];
    const radius = profile[i]![2] ?? rounding;
    return before && after && radius > 0 ? roundedCorner(before, corner, after, radius) : [corner];
  });
  return new THREE.LatheGeometry(line, segments);
}

/** A curve that cuts the corner, starting and ending `radius` away from it if its neighbours leave room. */
function roundedCorner(
  before: THREE.Vector2,
  corner: THREE.Vector2,
  after: THREE.Vector2,
  radius: number,
): THREE.Vector2[] {
  const toBefore = before.clone().sub(corner);
  const toAfter = after.clone().sub(corner);
  const reach = Math.min(radius, toBefore.length() * 0.48);
  const start = corner.clone().addScaledVector(toBefore.clone().normalize(), reach);
  const end = corner
    .clone()
    .addScaledVector(toAfter.clone().normalize(), Math.min(radius, toAfter.length() * 0.48));
  const steps = reach > 5 ? 4 : radius > 2.5 ? 3 : 2;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const along = (a: number, b: number, c: number): number =>
      (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c;
    return new THREE.Vector2(along(start.x, corner.x, end.x), along(start.y, corner.y, end.y));
  });
}
