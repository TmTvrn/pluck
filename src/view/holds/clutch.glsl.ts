import type { Bend } from '../geometry/index.ts';
import { NORMAL_OF_FORM } from '../geometry/index.ts';

type BendCode = Omit<Bend, 'uniforms'>;

/** Broad straps over the palm. As it opens they go slack and slide off to the sides. */
export const STRAP: BendCode = {
  name: 'strap',
  vertex: /* glsl */ `
uniform float uSlack;
uniform float uTug;
varying float vAcross;
varying float vAlong;
vec3 form(vec3 point) {
  float along = point.z / 88.;
  float x = point.x + uSlack * (1. - along * along * .55) * 60.;
  float fromMiddle = length(vec2(x, point.z)) / 92.;
  float height = 9. + 37. * sqrt(max(0., 1. - fromMiddle * fromMiddle)) * (1. - uSlack * .45)
    + uTug * 3. * sin(point.z * .2);
  height = max(height, 4.);
  return vec3(x, height + point.y, point.z * (1. + uSlack * .03));
}
${NORMAL_OF_FORM}
void bend(inout vec3 point, inout vec3 normal) {
  vAcross = point.x;
  vAlong = point.z;
  normal = normalOf(point, normal);
  point = form(point);
}
`,
  fragment: 'varying float vAcross; varying float vAlong; uniform vec3 uStitch;',
  paint: /* glsl */ `
float stitch = smoothstep(1.3, .6, abs(abs(abs(vAcross) - 13.) - 7.)) * step(.42, fract(vAlong * .14));
diffuseColor.rgb = mix(diffuseColor.rgb, uStitch, stitch * .85);`,
};

/** Squeezes round its waist and wrings a little as it does. */
export const MUSCLE: BendCode = {
  name: 'muscle',
  vertex: /* glsl */ `
uniform float uSqueeze;
varying vec3 vAt;
vec3 form(vec3 point) {
  float up = clamp(point.y / 60., 0., 1.2);
  float waist = sin(up * 2.6);
  float swell = 1. + uSqueeze * .17 * waist;
  float wring = -uSqueeze * .28 * up;
  float c = cos(wring), s = sin(wring);
  vec3 p = vec3(
    (point.x * c - point.z * s) * swell,
    point.y * (1. - uSqueeze * .1),
    (point.x * s + point.z * c) * swell
  );
  float angle = atan(p.z, p.x);
  float radius = length(p.xz) + .01;
  float rib = sin(angle * 6. + point.y * .09) * (1.7 - uSqueeze * 1.3) * waist;
  p.xz *= 1. + rib / radius;
  return p;
}
${NORMAL_OF_FORM}
void bend(inout vec3 point, inout vec3 normal) {
  vAt = point;
  normal = normalOf(point, normal);
  point = form(point);
}
`,
  fragment: 'varying vec3 vAt; uniform float uSqueeze; uniform float uBare;',
  paint: /* glsl */ `
{
  float angle = atan(vAt.z, vAt.x);
  float line = abs(sin(angle * 2.5 + sin(vAt.y * .11 + angle) * 1.1));
  float vein = smoothstep(.13, .03, line) * smoothstep(4., 16., vAt.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.32, .25, .5), vein);
  totalEmissiveRadiance += diffuseColor.rgb
    * (.1 + .22 * max(0., uSqueeze) + .5 * max(0., uBare) * smoothstep(10., 50., vAt.y));
}`,
};
