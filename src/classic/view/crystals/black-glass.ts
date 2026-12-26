// The opposite of crystal: black splinters that glow where they were broken off. Not to be touched.
import * as THREE from 'three';
import { ROLE_COLOR } from '../../theme/index.ts';
import type { Bend } from '../geometry/index.ts';
import { bendMaterial, painted } from '../geometry/index.ts';

/** 0..1, beating. Everything hot in the world beats together. */
export const glassPulse = { value: 0 };

const GLASS: Bend = {
  name: 'glass',
  uniforms: { uBeat: glassPulse },
  vertex: /* glsl */ `
attribute float hot;
varying float vHot;
void bend(inout vec3 point, inout vec3 normal) { vHot = hot; }
`,
  fragment: 'varying float vHot; uniform float uBeat;',
  paint: /* glsl */ `
{
  vec3 ember = mix(vec3(1., .02, .01), vec3(1., .42, .12), smoothstep(.75, 1., vHot));
  totalEmissiveRadiance += ember * pow(vHot, 1.6) * (2.1 + uBeat * .7);
}`,
};

export const blackGlass = (): THREE.MeshPhysicalMaterial =>
  bendMaterial(
    new THREE.MeshPhysicalMaterial({
      color: ROLE_COLOR.glass,
      roughness: 0.09,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.7,
      flatShading: true,
    }),
    GLASS,
  );

export interface Splinter {
  /** Which way it points. Its length moves its root out by `root` of itself. */
  direction: readonly [x: number, y: number, z: number];
  length: number;
  width: number;
  /** Turns it about its own length, and leans its tip. */
  twist: number;
  root: number;
}

/** One jagged splinter: black at the point, glowing where it was broken off. */
export function splinter({ direction, length, width, twist, root }: Splinter): THREE.BufferGeometry {
  const cone = new THREE.ConeGeometry(width, length, 4, 2).translate(0, length / 2, 0).rotateY(twist);
  const geometry = painted(cone, '#000');
  const position = geometry.attributes.position!;
  const hot = geometry.attributes.hot!;
  for (let i = 0; i < position.count; i++) {
    const along = position.getY(i) / length;
    hot.setX(i, Math.max(0, 1 - along * 2.4) ** 1.4);
    position.setX(i, position.getX(i) + along * along * width * 0.5 * Math.sin(twist * 3));
  }
  const [x, y, z] = direction;
  const turn = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(x, y, z).normalize(),
  );
  geometry.applyQuaternion(turn).translate(x * root, y * root, z * root);
  geometry.computeVertexNormals();
  return geometry;
}
