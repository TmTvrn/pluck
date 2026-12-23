import type { Bend } from '../../geometry/index.ts';
import { NORMAL_OF_FORM } from '../../geometry/index.ts';

type BendCode = Omit<Bend, 'uniforms'>;

/** Flutes milled into the steel. At speed they melt into bands, as they do on a real top. */
export const FLUTED: BendCode = {
  name: 'fluted',
  vertex: /* glsl */ `
uniform float uFlutes;
varying vec3 vTop;
vec3 form(vec3 point) {
  float radius = length(point.xz);
  if (radius < .5) return point;
  float angle = atan(point.z, point.x);
  float onShoulder = smoothstep(11., 14., radius) * (1. - smoothstep(23., 27., radius));
  float flute = 1. - abs(sin(angle * 4.5));
  point.y -= uFlutes * onShoulder * 3.4 * pow(flute, 3.);
  point.xz *= 1. - uFlutes * .1 * step(point.y, 20.) * smoothstep(5., 9., radius) * pow(flute, 2.);
  return point;
}
${NORMAL_OF_FORM}
void bend(inout vec3 point, inout vec3 normal) {
  vTop = point;
  vec3 before = normal;
  normal = normalOf(point, normal);
  if (dot(normal, before) < 0.) normal = -normal;
  point = form(point);
}
`,
  fragment: 'varying vec3 vTop; uniform float uBlur;',
  paint: /* glsl */ `
float topRadius = length(vTop.xz);
diffuseColor.rgb *= 1. - uBlur * .55 * (.5 + .5 * sin(topRadius * 1.9)) * smoothstep(9., 13., topRadius);
roughnessFactor = mix(roughnessFactor, .3, uBlur * .6);`,
};

/**
 * Paint for each part, and lozenges let into the tyre. Slow, you can count them; fast, they are one pale mint
 * band.
 */
export const TYRE: BendCode = {
  name: 'tyre',
  grain: 'position',
  // hot: 1 on the tyre, 2 on the mint collar, 0 elsewhere.
  vertex: /* glsl */ `
attribute vec3 color;
attribute float hot;
varying vec3 vTone;
varying float vHot;
varying vec3 vTop;
void bend(inout vec3 point, inout vec3 normal) {
  vTop = point;
  vTone = color;
  vHot = hot;
}
`,
  fragment: /* glsl */ `
varying vec3 vTop;
varying vec3 vTone;
varying float vHot;
uniform float uBlur;
uniform float uSing;
uniform float uHurt;
`,
  paint: /* glsl */ `
diffuseColor.rgb = vTone;
{
  float angle = atan(vTop.z, vTop.x);
  float fromCrown = abs(length(vTop.xz) - 28.);
  float across = abs(fract(angle * 1.27324) - .5) * 2.;
  float lozenge = smoothstep(.40, .34, across + fromCrown * .055);
  float band = .42 * smoothstep(4., 2., fromCrown);
  float inlay = mix(lozenge, band, uBlur) * step(.5, vHot) * step(vHot, 1.5);
  vec3 mint = vec3(.018, .745, .434);
  diffuseColor.rgb = mix(diffuseColor.rgb, mint, inlay);
  totalEmissiveRadiance += mint * (inlay * (.12 + .5 * uSing) + step(1.5, vHot) * (.1 + .55 * uSing));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .09, .05), uHurt * .75);
  totalEmissiveRadiance += vec3(1., .05, .03) * uHurt * .5;
}`,
};

/**
 * Behind something? Then this shows through it. Depth is judged some way in front, so you never cover
 * yourself.
 */
export const GHOST_VERTEX = /* glsl */ `
void main() {
  vec4 seen = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * seen;
  vec4 inFront = projectionMatrix * (seen + vec4(0., 0., 74., 0.));
  gl_Position.z = inFront.z / inFront.w * gl_Position.w;
}`;

export const GHOST_FRAGMENT = 'uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, .85); }';
