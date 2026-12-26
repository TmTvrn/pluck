// One petal, bent in the shader. A vertex says where it is on the petal; how far the petal is open decides the rest.
// Flat on the floor it covers exactly what `petalOver` in the rules says it covers.
import * as THREE from 'three';
import { BUD, petalWidth } from '../sim/index.ts';

const ALONG = 18;
const ACROSS = 12;

/** position: along 0..1, across -1..1 of the width there, and which face: 1 on top, -1 below. */
export function petalGeometry(place: number, faces: readonly number[] = [1, -1]): THREE.BufferGeometry {
  const { r, long, petals } = BUD.layers[place]!;
  const at: number[] = [];
  const wide: number[] = [];
  const index: number[] = [];
  for (const face of faces) {
    const first = at.length / 3;
    for (let i = 0; i <= ALONG; i++)
      for (let j = 0; j <= ACROSS; j++) {
        // Closer together toward the tip, where it is round.
        const along = 1 - (1 - i / ALONG) ** 1.5;
        at.push(along, (j / ACROSS) * 2 - 1, face);
        // Never quite a point, or the light would not know which way it faces.
        wide.push((Math.max(0.05, petalWidth(along)) * Math.PI * 0.965) / petals);
      }
    for (let i = 0; i < ALONG; i++)
      for (let j = 0; j < ACROSS; j++) {
        const a = first + i * (ACROSS + 1) + j;
        const b = a + ACROSS + 1;
        if (face > 0) index.push(a, a + 1, b, a + 1, b + 1, b);
        else index.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(at.length), 3));
  geometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(
      at.flatMap((_, i) => (i % 3 === 0 ? [(at[i]! * long) / 150, (at[i + 1]! * r) / 260] : [])),
      2,
    ),
  );
  geometry.setAttribute('aWide', new THREE.Float32BufferAttribute(wide, 1));
  geometry.setIndex(index);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r + long);
  return geometry;
}

export const PETAL_GLSL = /* glsl */ `
attribute float aWide;
/* open 0..1, grown 0..1, how much it is swollen, and how cracked. */
attribute vec4 aState;
uniform vec2 uHinge;
vec3 petalPoint(float along, float across) {
  float open = aState.x;
  float long_ = uHinge.y * aState.y;
  // Shut it stands up and curls inward over the heart. Open it lies down, with its tip lifted just off the floor.
  float lean = mix(1.50, -.02, open);
  float curl = mix(1.15, .16, open) + .5 * sin(open * 3.1416);
  float s = along;
  float out_ = (sin(lean + curl * s) - sin(lean)) / curl;
  float up = (cos(lean) - cos(lean + curl * s)) / curl;
  float angle = across * aWide;
  // A pillow of clay: thick in the middle, rounded at the rim, with a raised spine.
  float rim = (1. - pow(abs(across), 3.5)) * (1. - pow(along, 9.));
  float thick = (13. + 9. * aState.z) * sqrt(max(rim, 0.)) + 4. * exp(-across * across * 26.) * (1. - along);
  float pitch = lean + curl * s;
  // The rims of a lying petal turn up a little, like a dish.
  float dish = across * across * along * 9. * open;
  float r = uHinge.x + out_ * long_ - sin(pitch) * thick * position.z;
  float h = 11. + up * long_ + cos(pitch) * thick * position.z + dish;
  return vec3(cos(angle) * r, h * smoothstep(0., .25, aState.y), sin(angle) * r);
}`;

export const PETAL_NORMAL = /* glsl */ `
  float e = .012;
  float s0 = min(position.x, .985), c0 = clamp(position.y, -.985, .985);
  vec3 alongIt = petalPoint(s0 + e, c0) - petalPoint(s0 - e, c0);
  vec3 acrossIt = petalPoint(s0, c0 + e) - petalPoint(s0, c0 - e);
  objectNormal = normalize(cross(acrossIt, alongIt)) * position.z;`;
