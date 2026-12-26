// The shape of a heart, and a seam down it that can part.
import * as THREE from 'three';
import { smoothstep } from '../../../../math/index.ts';
import type { Bend } from '../../geometry/index.ts';
import { NORMAL_OF_FORM, grid } from '../../geometry/index.ts';

/** Where the seam wanders to, at a place between notch (-z) and tip (+z). */
export const seamAt = (z: number): number => 5 * Math.sin(z * 0.055 + 0.6);

/**
 * Where the skin of the heart is, for a turn about its long axis (0 is the top) and a place from notch (0) to
 * tip (1). Notch to -z, tip to +z.
 */
export function heartAt(turn: number, along: number, point: THREE.Vector3): THREE.Vector3 {
  const angle = along * Math.PI;
  const x = Math.sin(turn) * Math.sin(angle);
  const y = Math.cos(turn) * Math.sin(angle);
  const u = Math.cos(angle);
  const aside = Math.sqrt(x * x + 0.012) - 0.1;
  // One lobe is a little bigger than the other.
  const lobe = 1 + 0.09 * x;
  const towardNotch = u + 0.78 * aside ** 1.05 - 0.2;
  const thick = 0.66 + 0.2 * smoothstep(1 - along) + 0.1 * Math.min(1, Math.abs(x) * 1.6);
  return point.set(
    x * 60 * lobe * (1 + 0.1 * u),
    30 + y * (y > 0 ? 46 : 32) * thick,
    -towardNotch * 53 * lobe + 2,
  );
}

/** Its points crowd together along the seam, where the bending is. */
export function heartShape(): THREE.BufferGeometry {
  const around = 84;
  const along = 52;
  const place = (column: number, row: number, point: THREE.Vector3): void => {
    const fromSeam = (column / around) * 2 - 1;
    const turn = Math.sign(fromSeam) * Math.PI * Math.abs(fromSeam) ** 1.75;
    heartAt(turn, 0.004 + (0.992 * row) / along, point);
  };
  const geometry = grid(around, along, place, true);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The seam runs from the notch to the tip. Shut, it is a crease held by clasps. Open, it parts, and there is
 * a light inside.
 */
export const HEART: Omit<Bend, 'uniforms'> = {
  name: 'heart',
  vertex: /* glsl */ `
uniform float uSqueeze;
uniform float uPart;
varying float vFromSeam;
varying float vHeight;
float seamAt(float z) { return 5. * sin(z * .055 + .6); }
vec3 form(vec3 point) {
  float top = smoothstep(26., 44., point.y);
  float fromSeam = point.x - seamAt(point.z);
  float onSeam = smoothstep(-34., -16., point.z) * (1. - smoothstep(26., 52., point.z));
  float side = fromSeam / (abs(fromSeam) + .8);
  float parting = top * onSeam * uPart;
  float groove = 1. - smoothstep(1.2, 4.2, abs(fromSeam));
  vec3 p = point;
  p.x += side * (1. - groove) * parting * (13. + 3. * sin(point.z * .09)) * exp(-abs(fromSeam) * .022);
  p.y -= groove * top * onSeam * (3.4 + uPart * 26.);
  p.y += (1. - groove) * parting * 7. * exp(-abs(fromSeam) * .09);
  float folds = sin((point.x * .55 + point.z) * .115) * 1.5 + sin((point.x - point.z * .5) * .1 + 1.) * 1.;
  p += normalize(vec3(point.x, point.y - 22., point.z)) * folds * (1. - groove) * (1. - uSqueeze * .6);
  float swell = uSqueeze * (.105 + .05 * sin(point.z * .045));
  p.xz *= 1. + swell;
  p.y = 8. + (p.y - 8.) * (1. + swell * .7);
  return p;
}
${NORMAL_OF_FORM}
void bend(inout vec3 point, inout vec3 normal) {
  vFromSeam = abs(point.x - seamAt(point.z))
    + (1. - smoothstep(26., 44., point.y)) * 30.
    + smoothstep(-26., -38., point.z) * 30.
    + smoothstep(36., 52., point.z) * 30.;
  vHeight = point.y;
  vec3 before = normal;
  normal = normalOf(point, normal);
  if (dot(normal, before) < -.2) normal = -normal;
  point = form(point);
}
`,
  fragment: `varying float vFromSeam; varying float vHeight; uniform float uPart; uniform float uSqueeze; uniform vec3 uCore;`,
  paint: /* glsl */ `
{
  float inside = 1. - smoothstep(1.4, 3.4, vFromSeam);
  diffuseColor.rgb *= .62 + .5 * smoothstep(4., 58., vHeight);
  diffuseColor.rgb += vec3(.12, .035, .05) * smoothstep(40., 70., vHeight);
  diffuseColor.rgb *= 1. - .45 * exp(-vFromSeam * vFromSeam / 30.) * (1. - uPart);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * .35, uCore, uPart), inside);
  totalEmissiveRadiance += uCore * inside * uPart * (1.1 + .5 * uSqueeze)
    + uCore * .22 * uPart * exp(-vFromSeam * .12);
}`,
};
