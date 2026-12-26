// Cut gems: a silhouette, a flat table facet, and light from the upper left.
import { TAU } from '../../../math/index.ts';
import type { Power } from '../../model/index.ts';
import { POWERS } from '../../model/index.ts';
import { POWER_COLOR } from '../../theme/index.ts';

type Point = readonly [x: number, y: number];

/** Corners of the silhouette, and of the table inside it, one for one. */
interface Cut {
  outer: readonly Point[];
  inner: readonly Point[];
  /** Where it sits in the picture, if not in the middle. */
  middle?: Point;
}

/** What a facet fades toward as it turns away from the light, and toward it. */
const SHADOW: readonly number[] = [26, 8, 40];
const HIGHLIGHT: readonly number[] = [255, 255, 255];

const polygon = (corners: number, radius: number, turn = 0): Point[] =>
  Array.from({ length: corners }, (_, i) => {
    const angle = turn + (i / corners) * TAU;
    return [Math.sin(angle) * radius, -Math.cos(angle) * radius];
  });

/** A triangle with its corners cut off, sitting a little low. */
const bluntTriangle = (): Cut => ({
  outer: polygon(3, 27).flatMap(([x, y]): Point[] => {
    const angle = Math.atan2(y, x);
    return [angle - 0.22, angle + 0.22].map((side) => [Math.cos(side) * 25, Math.sin(side) * 25 + 3]);
  }),
  inner: polygon(3, 13).flatMap(([x, y]): Point[] => [
    [x, y + 3],
    [x, y + 3],
  ]),
});

const splinter: Cut = {
  outer: [
    [0, -29],
    [12, -13],
    [12, 14],
    [0, 29],
    [-12, 14],
    [-12, -13],
  ],
  inner: [
    [1, -17],
    [5, -9],
    [5, 9],
    [1, 18],
    [-4, 9],
    [-4, -9],
  ],
};

/** One of three small round stones that make a single gem together. */
const pebble = (x: number, y: number): Cut => ({
  outer: polygon(7, 13.5, 0.3),
  inner: polygon(7, 7, 0.75),
  middle: [x, y],
});

const CUTS: Record<Power, readonly Cut[]> = {
  push: [{ outer: polygon(4, 25, Math.PI / 4), inner: polygon(4, 14, Math.PI / 4) }],
  split: [bluntTriangle()],
  bore: [splinter],
  burst: [{ outer: polygon(10, 24), inner: polygon(10, 13, Math.PI / 10) }],
  mend: [pebble(-10, -9), pebble(10, -9), pebble(0, 10)],
};

export const GEM_PICTURES = Object.fromEntries(
  POWERS.map((power) => {
    const facets = CUTS[power].map((cut) => drawCut(cut, POWER_COLOR[power])).join('');
    return [power, `<svg viewBox="-32 -32 64 64" aria-hidden="true">${facets}</svg>`];
  }),
) as Record<Power, string>;

function drawCut({ outer, inner, middle = [0, 0] }: Cut, color: string): string {
  const points = (...corners: Point[]): string =>
    corners.map(([x, y]) => `${(x + middle[0]).toFixed(1)},${(y + middle[1]).toFixed(1)}`).join(' ');
  const sides = outer.map((corner, i) => {
    const next = (i + 1) % outer.length;
    const facet = points(corner, outer[next]!, inner[next]!, inner[i]!);
    return `<polygon points="${facet}" fill="${tint(color, facetLight(corner, outer[next]!))}"/>`;
  });
  const glint = points(inner[0]!, inner[1]!, inner[Math.floor(inner.length / 2)]!);
  return `${sides.join('')}<polygon points="${points(...inner)}" fill="${tint(color, 0.3)}"/><polygon points="${glint}" fill="#fff" opacity=".28"/>`;
}

/** How brightly the facet between two outer corners is lit: -0.5 dark, 0.34 bright. */
function facetLight(a: Point, b: Point): number {
  const x = (a[0] + b[0]) / 2;
  const y = (a[1] + b[1]) / 2;
  const facingLight = -(x * 0.6 + y * 0.8) / (Math.hypot(x, y) || 1);
  return facingLight * 0.42 - 0.08;
}

/** Mixes a #rrggbb colour with shadow (below 0) or highlight (above 0). */
function tint(hex: string, light: number): string {
  const color = parseInt(hex.slice(1), 16);
  const target = light < 0 ? SHADOW : HIGHLIGHT;
  const share = Math.abs(light);
  const channels = [16, 8, 0].map((shift, i) =>
    Math.round(((color >> shift) & 255) * (1 - share) + target[i]! * share),
  );
  return `rgb(${channels.join()})`;
}
