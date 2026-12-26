// What the ear is made of: the skin of its drum, the line its coil follows, and the hairs on that.
import * as THREE from 'three';
import { TAU, clamp, pointAt } from '../../../math/index.ts';
import type { Cell } from '../../model/index.ts';
import type { Bend } from '../geometry/index.ts';
import { NORMAL_OF_FORM, lathe } from '../geometry/index.ts';

export const DRUM_RADIUS = 43;

/** It ripples when it hears, and bulges when the ear is open. Points run out from a dimple in the middle. */
export const DRUM: Omit<Bend, 'uniforms'> = {
  name: 'drum',
  vertex: /* glsl */ `
uniform float uAmp;
uniform float uPush;
uniform float uClock;
varying float vOut;
vec3 form(vec3 point) {
  float outward = length(point.xz) / ${DRUM_RADIUS}.;
  float slack = 1. - outward * outward;
  float dimple = 7. * exp(-outward * outward * 40.);
  float ripple = slack * uAmp * 3.4 * sin(outward * 15. - uClock * 44.);
  return vec3(point.x, 30. + slack * (5. + uPush * 9.) - dimple + ripple, point.z);
}
${NORMAL_OF_FORM}
void bend(inout vec3 point, inout vec3 normal) {
  vOut = length(point.xz) / ${DRUM_RADIUS}.;
  normal = normalOf(point, normal);
  if (normal.y < 0.) normal = -normal;
  point = form(point);
}
`,
  fragment: 'varying float vOut;',
  paint: /* glsl */ `
diffuseColor.rgb *= .72 + .5 * smoothstep(1., .2, vOut);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .35, exp(-vOut * vOut * 60.));
diffuseColor.rgb *= 1. - .18 * smoothstep(.6, 1., abs(sin(vOut * 17.)));`,
};

/** A line through the middle of every cell, and a little beyond the first and the last. */
export function coilPath(cells: readonly Cell[]): THREE.Vector3[] {
  const points = 60;
  return Array.from({ length: points }, (_, i) => {
    const along = (i / (points - 1)) * (cells.length - 1 + 0.9) - 0.45;
    const before = clamp(Math.floor(along), 0, cells.length - 2);
    const share = along - before;
    const from = cells[before]!;
    const to = cells[before + 1]!;
    let angle = to.angle - from.angle;
    if (angle < 0) angle += TAU;
    const at = pointAt({ x: 0, y: 0 }, from.angle + angle * share, from.r + (to.r - from.r) * share);
    return new THREE.Vector3(at.x, 0, at.y);
  });
}

export const hair = (): THREE.BufferGeometry =>
  lathe(
    [
      [0, 0],
      [3.6, 0.4],
      [3.4, 5],
      [2.7, 10],
      [3.5, 13],
      [3.1, 16],
      [0, 17.4],
    ],
    0,
    10,
  );
