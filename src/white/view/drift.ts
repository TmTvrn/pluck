// What floats in the air: falling petals, small winged things and specks of light. Everything moves in the shaders. All of it
// belongs to waking land: over blank ground the air is still, and the winged things sleep folded on the banks.
import * as THREE from 'three';
import { TAU, seededRandom } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import { BOUNDS, TINTS, heightAt, outside, tintAt } from '../model/index.ts';
import type { PaintTexture } from './ground.ts';
import { PAINT_GLSL } from './ground.ts';
import type { Look } from './materials.ts';
import { FILM, INK, TINT_COLORS, awake } from './materials.ts';
import type { Frame, Part } from './part.ts';

const PETALS = 2000;
const WINGS = 230;
const SPECKS = 700;
/** The floor round the Still stays clear until it is free, so that nothing in the air looks like a threat. */
const QUIET = 780;

const DRIFT_GLSL = /* glsl */ `
${PAINT_GLSL}
uniform float uClock;
uniform float uFreed;
uniform vec3 uTop;
/* How far something at a place is blown aside by the top, which carries its speed in y. */
vec3 blown(vec3 at) {
  vec2 away = at.xz - uTop.xz;
  float near = exp(-dot(away, away) / 24000.) * uTop.y;
  return vec3(normalize(away + .001) * near * 95., near * 60.).xzy;
}
/* 1 where the land under it is awake and it may be seen. */
float stirred(vec2 home) {
  float calm = 1. - smoothstep(${(QUIET - 60).toFixed(1)}, ${QUIET.toFixed(1)}, length(home));
  return smoothstep(.12, .5, paintAt(home)) * (1. - calm * (1. - uFreed));
}
mat3 turned(vec3 axis, float angle) {
  float s = sin(angle), c = cos(angle), d = 1. - c;
  return mat3(
    axis.x * axis.x * d + c, axis.y * axis.x * d + axis.z * s, axis.z * axis.x * d - axis.y * s,
    axis.x * axis.y * d - axis.z * s, axis.y * axis.y * d + c, axis.z * axis.y * d + axis.x * s,
    axis.x * axis.z * d + axis.y * s, axis.y * axis.z * d - axis.x * s, axis.z * axis.z * d + c);
}
`;

/** Light comes through anything this thin, so neither side of it is ever dark. */
const THIN_FACE = '  if (!gl_FrontFacing) normal = -normal;';
const THIN = '  reflectedLight.indirectDiffuse += diffuseColor.rgb * .42;';

export class Drift implements Part {
  private readonly uniforms: {
    uClock: THREE.IUniform<number>;
    uFreed: THREE.IUniform<number>;
    uTop: THREE.IUniform<THREE.Vector3>;
  } = {
    uClock: { value: 40 },
    uFreed: { value: 0 },
    uTop: { value: new THREE.Vector3() },
  };

  constructor(scene: THREE.Scene, paint: PaintTexture, floats?: Look['floats']) {
    const uniforms = { ...paint.uniforms, ...this.uniforms };
    const more = floats === 'specks' ? [] : [petals(uniforms), wings(uniforms)];
    for (const part of [...more, specks(uniforms)]) {
      // They are placed in the shader, so three.js cannot tell where they are.
      part.frustumCulled = false;
      scene.add(part);
    }
  }

  update({ world, dt, calm }: Frame): void {
    const { uClock, uFreed, uTop } = this.uniforms;
    uClock.value += dt * (calm ? 0.35 : 1);
    const isFree = world.boss.mood === 'freed' ? 1 : 0;
    uFreed.value += (isFree - uFreed.value) * (1 - Math.exp(-1.2 * dt));
    const { x, y, vx, vy } = world.top;
    // Thrown high over the land, it stirs nothing below.
    uTop.value.set(x, world.thrown < 0 ? Math.min(1, Math.hypot(vx, vy) / 500) : 0, y);
  }
}

/** A place on the land no further than `most` outside the floor, and no further than `least` within it. */
function somewhere(random: () => number, least: number, most: number): THREE.Vector3 {
  for (;;) {
    const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
    const z = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
    const out = outside(x, z);
    if (out > least && out < most) return new THREE.Vector3(x, heightAt(x, z), z);
  }
}

/** The colour of the country at a place, or of one some way along the spectrum from it. */
function colourOf({ x, z }: THREE.Vector3, along = 0): THREE.Color {
  const which = (Math.round(tintAt(x, z)) + along + TINTS.length) % TINTS.length;
  return new THREE.Color(TINT_COLORS[TINTS[which]!]);
}

type Uniforms = Record<string, THREE.IUniform>;

/** Coloured glaze without its wet coat, which seen edge on would be all mirror and no colour. */
function thin(): THREE.MeshPhysicalMaterial {
  const material = awake('#ffffff');
  material.side = THREE.DoubleSide;
  material.clearcoat = 0;
  material.normalMap = material.roughnessMap = null;
  return material;
}

function petals(uniforms: Uniforms): THREE.Object3D {
  const random = seededRandom(71);
  // One petal: narrow at the stalk, notched at the tip and curled along both ways.
  const geometry = new THREE.PlaneGeometry(1, 1, 2, 4);
  geometry.rotateX(-Math.PI / 2);
  const place = geometry.getAttribute('position');
  for (let i = 0; i < place.count; i++) {
    const [across, along] = [place.getX(i) * 2, place.getZ(i) + 0.5];
    const wide = Math.sin(Math.PI * Math.min(1, 0.08 + along * 0.8)) * 0.62;
    const notch = along > 0.9 ? (1 - Math.abs(across)) * 0.12 : 0;
    place.setXYZ(i, across * wide, across * across * 0.24 + (along - 0.4) ** 2 * 0.7, along - 0.5 - notch);
  }
  geometry.scale(15, 15, 19);
  geometry.computeVertexNormals();
  const phase = new Float32Array(PETALS * 4);
  for (let i = 0; i < phase.length; i++) phase[i] = random();
  geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 4));

  const material = thin();
  patchShader(material, {
    name: 'white-petals',
    uniforms,
    vertex: {
      after: {
        common: `${DRIFT_GLSL}
attribute vec4 aPhase;
mat3 tumble;
float fallen;`,
        beginnormal_vertex: `
  // Each falls, fades on the ground and begins again further back on the wind.
  fallen = fract(uClock / (7. + 5. * aPhase.x) + aPhase.y);
  tumble = turned(normalize(aPhase.zwx - .45), aPhase.z * 6.3 + uClock * (.7 + 1.5 * aPhase.w));
  objectNormal = normalize(tumble * objectNormal * .6 + vec3(0., .8, 0.));`,
        begin_vertex: `
  vec3 home = instanceMatrix[3].xyz;
  float seen = stirred(home.xz) * smoothstep(420., 800., distance(home, cameraPosition)) * smoothstep(0., .1, fallen) * (1. - smoothstep(.9, 1., fallen));
  vec3 fall = vec3((fallen - .5) * 330., 14. + 210. * (1. - fallen) * (.6 + .4 * aPhase.z), (fallen - .5) * 120.);
  fall.xz += vec2(sin(uClock * 1.1 + aPhase.x * 40.), cos(uClock * .9 + aPhase.w * 40.)) * 26.;
  fall += blown(home + fall);
  transformed = tumble * transformed * (.65 + .6 * aPhase.w) * seen + fall;`,
      },
    },
    fragment: { after: { normal_fragment_begin: THIN_FACE, lights_fragment_end: THIN } },
  });

  const mesh = new THREE.InstancedMesh(geometry, material, PETALS);
  mesh.userData.reach = 420;
  const pale = new THREE.Color('#fff4e6');
  for (let i = 0; i < PETALS; i++) {
    const home = somewhere(random, -260, 260);
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(home));
    // Blossom of the next country, or nearly white: always apart from the ground it falls on.
    mesh.setColorAt(i, colourOf(home, random() < 0.5 ? 1 : -1).lerp(pale, random() < 0.6 ? 0.82 : 0.25));
  }
  return mesh;
}

function wings(uniforms: Uniforms): THREE.Object3D {
  const random = seededRandom(72);
  const place: number[] = [];
  const shade: number[] = [];
  const ink = new THREE.Color(INK);
  const root = new THREE.Vector3(1, 0, 0);
  // Outline of the right pair of wings: a big one forward, a small one behind.
  const corners = [
    [0, -3],
    [7, -13],
    [16, -15],
    [20, -10],
    [17, -3],
    [10, 1],
    [14, 5],
    [13, 11],
    [7, 12],
    [0, 4],
  ].map(([x, z]) => new THREE.Vector3(x, 0, z));
  const outline = new THREE.CatmullRomCurve3(corners).getPoints(22);
  for (const side of [1, -1])
    for (let i = 0; i < outline.length - 1; i++) {
      const [a, b] = [outline[i]!, outline[i + 1]!];
      const three = side > 0 ? [root, a, b] : [b, a, root];
      for (const { x, z } of three) {
        place.push(x * side, 0, z);
        // Dark at the body, the wing's own colour further out.
        const own = Math.min(1, 0.15 + x / 5);
        shade.push(ink.r + (1 - ink.r) * own, ink.g + (1 - ink.g) * own, ink.b + (1 - ink.b) * own);
      }
    }
  // A slim body, kept off the hinge line so that it does not flap: see `isBody` in the shader.
  const body = new THREE.OctahedronGeometry(1, 0).toNonIndexed().getAttribute('position');
  for (let i = 0; i < body.count; i++) {
    place.push(body.getX(i) * 1.7, body.getY(i) * 1.8 + 1.5, body.getZ(i) * 10 - 1);
    shade.push(ink.r, ink.g, ink.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  geometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(
      place.flatMap((_, i) => (i % 3 === 0 ? [place[i]! / 60, place[i + 2]! / 60] : [])),
      2,
    ),
  );
  geometry.computeVertexNormals();
  const phase = new Float32Array(WINGS * 4);
  for (let i = 0; i < phase.length; i++) phase[i] = random();
  geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 4));

  const material = thin();
  material.vertexColors = true;
  patchShader(material, {
    name: 'white-wings',
    uniforms,
    vertex: {
      after: {
        common: `${DRIFT_GLSL}
attribute vec4 aPhase;
varying float vStir;
varying vec3 vWing;
mat3 facing;
float flap;
/* A lazy loop that never quite repeats. */
vec3 wander(float t) {
  float a = t * (.45 + .3 * aPhase.x) + aPhase.y * 40.;
  return vec3(sin(a) * 120. + sin(a * 2.3 + 1.) * 45., 62. + 26. * sin(a * 1.7) + 7. * sin(t * 6.), cos(a * .8) * 90. + cos(a * 1.9) * 40.);
}`,
        beginnormal_vertex: `
  vStir = stirred(instanceMatrix[3].xz);
  float isBody = step(.01, abs(position.y));
  vWing = vec3(position.xz, isBody);
  vec3 ahead = wander(uClock + .05) - wander(uClock);
  float heading = mix(aPhase.z * 6.3, atan(-ahead.x, -ahead.z), step(.02, vStir));
  facing = turned(vec3(0., 1., 0.), heading);
  // Asleep, the wings stand folded together. Awake, they beat and glide by turns.
  float beat = sin(uClock * (15. + 6. * aPhase.w) + aPhase.y * 20.);
  float glide = smoothstep(.2, .7, sin(uClock * 1.3 + aPhase.z * 20.));
  flap = mix(1.42, mix(.35 + .85 * beat, .3, glide), vStir);
  objectNormal = facing * normalize(vec3(-sign(position.x) * sin(flap) * .5, 1., -.2));`,
        begin_vertex: `
  transformed = mix(vec3(position.x * cos(flap), abs(position.x) * sin(flap) + 2., position.z), position, isBody);
  transformed = facing * transformed * (.95 + .6 * aPhase.w) * mix(.62, 1., vStir);
  vec3 way = wander(uClock) * vStir;
  transformed += way + blown(instanceMatrix[3].xyz + way) * vStir;`,
      },
    },
    fragment: {
      after: {
        common: 'varying float vStir;\nvarying vec3 vWing;',
        color_fragment: `
  // Veins that fan out from the hinge, a dark hem and a pale eye. Asleep, the same wing in grey stone.
  float out1 = length(vWing.xy);
  float fan = atan(vWing.y, abs(vWing.x)) * 5.;
  float veins = smoothstep(.32, .5, abs(fract(fan) - .5)) * smoothstep(3., 9., out1);
  float hem = smoothstep(13.5, 18., out1);
  float eye = 1. - smoothstep(1.8, 2.8, distance(vec2(abs(vWing.x), vWing.y), vec2(12.5, -8.5)));
  vec3 own = diffuseColor.rgb * (1. - .3 * veins);
  own = mix(own, vec3(.1, .04, .2), hem * .75);
  own = mix(own, vec3(1., .95, .8), eye);
  vec3 stone = vec3(.66, .62, .71) * (1. - .28 * veins - .22 * hem + .2 * eye);
  diffuseColor.rgb = mix(mix(stone, own, vStir), vec3(.1, .05, .17), vWing.z * (.35 + .65 * vStir));`,
        normal_fragment_begin: THIN_FACE,
        lights_fragment_end: '  reflectedLight.indirectDiffuse += diffuseColor.rgb * mix(.05, .42, vStir);',
      },
    },
  });

  const mesh = new THREE.InstancedMesh(geometry, material, WINGS);
  mesh.userData.reach = 420;
  for (let i = 0; i < WINGS; i++) {
    const home = somewhere(random, 25, 190);
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(home));
    mesh.setColorAt(i, colourOf(home, 1 + Math.floor(random() * 3)).lerp(new THREE.Color('#ffffff'), 0.12));
  }
  return mesh;
}

function specks(uniforms: Uniforms): THREE.Object3D {
  const random = seededRandom(73);
  const place: number[] = [];
  const phase: number[] = [];
  for (let i = 0; i < SPECKS; i++) {
    const { x, y, z } = somewhere(random, -400, 200);
    place.push(x, y, z);
    phase.push(random(), random(), random(), random() * TAU);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 4));
  const material = new THREE.PointsMaterial({
    color: '#fff3c4',
    size: 15,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  patchShader(material, {
    name: 'white-specks',
    uniforms: { ...uniforms, uFilm: FILM },
    vertex: {
      after: {
        logdepthbuf_vertex: 'gl_PointSize *= uFilm;',
        common: `${DRIFT_GLSL}
attribute vec4 aPhase;
varying float vShine;
uniform float uFilm;`,
        begin_vertex: `
  float rise = fract(uClock * .06 * (.6 + aPhase.x) + aPhase.y);
  vec3 lift = vec3(sin(uClock * .5 + aPhase.w) * 40., 12. + rise * 190., cos(uClock * .4 + aPhase.w * 2.) * 34.);
  vShine = stirred(position.xz) * sin(rise * 3.1416) * (.35 + .65 * pow(.5 + .5 * sin(uClock * 2.2 + aPhase.w * 5.), 3.));
  transformed += lift + blown(position + lift);`,
      },
    },
    fragment: {
      after: {
        common: 'varying float vShine;',
        color_fragment: `
  float away = length(gl_PointCoord - .5) * 2.;
  diffuseColor.a *= vShine * (pow(max(0., 1. - away), 2.5) + .6 * smoothstep(.34, .2, away));`,
      },
    },
  });
  return new THREE.Points(geometry, material);
}
