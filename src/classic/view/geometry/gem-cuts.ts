// The five cuts, about 30 units across, centred on the origin.
import type * as THREE from 'three';
import type { Power } from '../../model/index.ts';
import { facet } from './facets.ts';
import type { Ring } from './loft.ts';
import { loft, ring } from './loft.ts';

const CUTS: Record<Power, () => THREE.BufferGeometry> = {
  push: steppedSquare,
  split: plumpTriangle,
  bore: longBlade,
  burst: starredRound,
  mend: clover,
};
const cut = new Map<Power, THREE.BufferGeometry>();

/** The stone of a power. Shared: do not dispose. */
export function gemShape(power: Power): THREE.BufferGeometry {
  let stone = cut.get(power);
  if (!stone) {
    stone = facet(CUTS[power]());
    stone.computeBoundingSphere();
    cut.set(power, stone);
  }
  return stone;
}

function steppedSquare(): THREE.BufferGeometry {
  const step = (height: number, half: number, corner: number): Ring => [
    [-corner, height, -half],
    [-half, height, -corner],
    [-half, height, corner],
    [-corner, height, half],
    [corner, height, half],
    [half, height, corner],
    [half, height, -corner],
    [corner, height, -half],
  ];
  return loft([step(12, 7.5, 6), step(8.5, 11.5, 9.6), step(5, 14, 12), step(-6, 14, 12), step(-11, 10, 8)]);
}

function plumpTriangle(): THREE.BufferGeometry {
  const step = (height: number, radius: number, softness: number): Ring =>
    ring(12, height, (angle) => {
      const towardCorner = Math.cos(3 * angle);
      return radius * (1 + 0.24 * towardCorner - softness * (1 - towardCorner) * 0.06);
    });
  return loft([
    step(8.5, 7.5, 0),
    step(5.5, 11.5, 0.6),
    step(1, 15.5, 1),
    step(-1.6, 15.5, 1),
    step(-10, 4, 0),
  ]);
}

/** Points to angle 0. */
function longBlade(): THREE.BufferGeometry {
  const step = (along: number, radius: number): Ring =>
    Array.from({ length: 6 }, (_, i) => {
      const angle = ((i + 0.5) / 6) * Math.PI * 2;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius * 1.05, along] as const;
    });
  return loft([step(25, 0.8), step(17, 6), step(3, 8.2), step(-9, 7.4), step(-30, 0.5)]);
}

/** Many-sided, with a star on top. */
function starredRound(): THREE.BufferGeometry {
  const isMainPoint = (angle: number): boolean => Math.abs(Math.sin(4 * angle)) < 0.1;
  return loft([
    ring(16, 9.5, (angle) => (isMainPoint(angle) ? 7.6 : 7.6 * Math.cos(Math.PI / 8))),
    ring(16, 6.6, (angle) => (isMainPoint(angle) ? 11 : 12)),
    ring(16, 1.6, 15.5, 0.5),
    ring(16, -1, 15.5, 0.5),
    ring(16, -12, 2),
  ]);
}

/** Four lobes. */
function clover(): THREE.BufferGeometry {
  const step = (height: number, radius: number, lobes: number): Ring =>
    ring(24, height, (angle) => radius * (1 - lobes + lobes * Math.abs(Math.cos(2 * angle)) ** 0.7));
  return loft([
    step(8.5, 8, 0.4),
    step(6, 13, 0.42),
    step(1.5, 17, 0.42),
    step(-3, 16.4, 0.42),
    step(-9, 8, 0.3),
  ]);
}
