// How each common thief is built: a top, a rooted pod and a pear that peeps over its shield.
import * as THREE from 'three';
import { INK, awake, broken, glow } from '../materials.ts';
import { turned } from '../shapes/index.ts';
import type { Outline } from '../shapes/index.ts';
import type { BellyUniforms } from './belly.ts';
import { bellyStuff } from './belly.ts';
import type { Signs } from './signs.ts';
import { makeSigns } from './signs.ts';

export interface Figure extends Signs {
  group: THREE.Group;
  uniforms: BellyUniforms;
  belly: THREE.Mesh;
  /** Glows when it winds up. */
  hot: THREE.Mesh;
  /** The ring on the ground it drinks from. */
  slurp: THREE.Mesh;
  /** What goes round on a top. */
  spinning?: THREE.Object3D;
  /** A bearer's shield. */
  shield?: THREE.Mesh;
  /** What only this one wears. */
  crest?: THREE.Mesh;
  /** 1 just after a blow, then ringing out. */
  jolt: number;
}

const rivalGeo = (() => {
  const profile: Outline = [
    [0, 2],
    [9, 6],
    [23, 13],
    [29, 22],
    [28.5, 30],
    [22, 38],
    [12, 43],
    [9, 47],
    [0, 47],
  ];
  return turned(profile, 36);
})();
const podGeo = new THREE.SphereGeometry(30, 32, 22);
const mouthGeo = new THREE.TorusGeometry(12.5, 4.8, 12, 24);
const chipGeo = new THREE.DodecahedronGeometry(6.5, 0);
const hotGeo = new THREE.SphereGeometry(7.2, 16, 12);
/** A plump pear, tall enough to peep over its shield. */
const bearerGeo = turned(
  [
    [0, 2],
    [17, 4],
    [28, 15],
    [28, 30],
    [21, 46],
    [17, 58],
    [9, 67],
    [0, 69],
  ],
  32,
);
/** Paints a shape in rings: which colour goes with how far from its middle a corner lies. */
function painted(shape: THREE.BufferGeometry, pick: (away: number) => string): THREE.BufferGeometry {
  const flat = shape.toNonIndexed();
  flat.computeVertexNormals();
  const at = flat.getAttribute('position');
  const colours = new Float32Array(at.count * 3);
  const colour = new THREE.Color();
  for (let i = 0; i < at.count; i += 3) {
    let away = 0;
    for (let k = i; k < i + 3; k++) away += Math.hypot(at.getX(k), at.getZ(k)) / 3;
    colour.set(pick(away));
    for (let k = i; k < i + 3; k++) colour.toArray(colours, k * 3);
  }
  return flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}
/** One thick domed cell, facing +x: a violet rim, a cream face and a violet boss in the middle. */
const shieldGeo = painted(
  turned(
    [
      [0, -4],
      [34, -6],
      [43, -2],
      [44, 5],
      [38, 11],
      [32, 8],
      [31, 7],
      [14, 13],
      [13, 13],
      [11, 19],
      [0, 21],
    ],
    6,
  ),
  (away) => (away > 25.5 || away < 12 ? '#7b3ff2' : '#fff3dc'),
)
  .rotateY(Math.PI / 6)
  .rotateZ(-Math.PI / 2);

function shieldGlaze(): THREE.MeshPhysicalMaterial {
  const glaze = awake('#ffffff');
  glaze.vertexColors = true;
  return glaze;
}
const makeSpark = (): THREE.Mesh => new THREE.Mesh(hotGeo, glow('#ff6a28', 2.0));

const slurpGeo = new THREE.RingGeometry(24, 42, 32);

function makeSlurp(tint: THREE.Color): THREE.Mesh {
  const mesh = new THREE.Mesh(
    slurpGeo,
    new THREE.MeshBasicMaterial({
      color: tint,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 3;
  mesh.visible = false;
  return mesh;
}

export const FIGURES: Record<string, (tint: THREE.Color) => Figure> = {
  rival(tint) {
    const { material, uniforms } = bellyStuff(tint, 2, 42);
    const spinning = new THREE.Group();
    const belly = new THREE.Mesh(rivalGeo, material);
    belly.castShadow = true;
    belly.receiveShadow = true;
    // Small fresh chipped bisque notch on the shoulder so rivals read as cracked cold cousins.
    const chip = new THREE.Mesh(chipGeo, broken('#fff8ec'));
    chip.position.set(17, 29, 9);
    chip.scale.set(0.8, 0.5, 1.1);
    spinning.add(belly, chip);

    const hot = makeSpark();
    // The spark over its cork as it winds up.
    hot.position.set(0, 76, 0);
    const slurp = makeSlurp(tint);
    const group = new THREE.Group();
    const signs = makeSigns();
    group.add(spinning, hot, slurp, signs.mark, signs.stars);
    return { group, uniforms, belly, hot, slurp, spinning, ...signs, jolt: 0 };
  },
  pod(tint) {
    const { material, uniforms } = bellyStuff(tint, -30, 60);
    const belly = new THREE.Mesh(podGeo, material);
    belly.position.y = 24;
    belly.castShadow = true;
    belly.receiveShadow = true;
    const mouth = new THREE.Mesh(mouthGeo, awake(INK));
    mouth.rotation.y = Math.PI / 2;
    mouth.position.set(27, 30, 0);
    const hot = makeSpark();
    hot.position.set(27, 30, 0);
    const slurp = makeSlurp(tint);
    const group = new THREE.Group();
    const signs = makeSigns();
    group.add(belly, mouth, hot, slurp, signs.mark, signs.stars);
    return { group, uniforms, belly, hot, slurp, ...signs, jolt: 0 };
  },
  bearer(tint) {
    const { material, uniforms } = bellyStuff(tint, 2, 67);
    const belly = new THREE.Mesh(bearerGeo, material);
    const shield = new THREE.Mesh(shieldGeo, shieldGlaze());
    for (const part of [belly, shield]) part.castShadow = part.receiveShadow = true;
    const hot = makeSpark();
    hot.position.set(0, 97, 0);
    const slurp = makeSlurp(tint);
    const signs = makeSigns();
    const group = new THREE.Group();
    group.add(belly, shield, hot, slurp, signs.mark, signs.stars);
    return { group, uniforms, belly, hot, slurp, shield, ...signs, jolt: 0 };
  },
};
