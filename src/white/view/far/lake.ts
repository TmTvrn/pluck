// Fern Lake: clear moving water let into the floor. You see the pebbles and the far wall through it; you cut a wake as you
// cross, and the lily pads bob out of your way. While the land there is blank it is a dry basin.
import * as THREE from 'three';
import { TAU, clamp, seededRandom } from '../../../math/index.ts';
import { patchShader } from '../../../view/materials/index.ts';
import { BOUNDS, LAKE, heightAt } from '../../model/index.ts';
import { TIME, awake, porcelain } from '../materials.ts';
import { tintColor } from '../plants.ts';
import type { Frame, Part } from '../part.ts';

const RIPPLES = 20;
/** A new ring of the wake every so far. */
const WAKE = 30;
/** The shore is no circle. The same in the shader and here. */
const shoreAt = (angle: number): number =>
  LAKE.r *
  (1 + 0.045 * Math.sin(angle * 2 + 1) + 0.032 * Math.sin(angle * 3 + 0.4) + 0.016 * Math.sin(angle * 7));

/** How far out, how high, and how much of the floor's own height it follows. */
const RINGS: readonly (readonly [number, number])[] = [
  [0.01, 0],
  [0.25, 0],
  [0.5, 0],
  [0.75, 0],
  [0.95, 0],
  [0.965, 5],
  [0.99, 8],
  [1.02, 8.5],
  [1.055, 5.5],
  [1.09, 1.5],
  [1.13, -5],
];

interface Pad {
  home: { x: number; y: number };
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  turn: number;
  hasFlower: boolean;
}

export class Lake implements Part {
  private readonly uniforms = {
    uTime: TIME,
    uWet: { value: 0 },
    uLake: { value: new THREE.Vector3(LAKE.x, LAKE.y, LAKE.r) },
    /** x, y, seconds since, strength. */
    /** Which way the top was going there, and seconds per unit. Zero: a ring that something else made. */
    uWays: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector3()) },
    uRipples: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, 99, 0)) },
  };
  private next = 0;
  private last = { x: 0, y: 0 };
  private sinceStir = 0;
  private readonly random = seededRandom(48);
  private readonly level = heightAt(LAKE.x, LAKE.y) + 5;
  private readonly pads: Pad[] = [];
  private readonly leaves: THREE.InstancedMesh;
  private readonly flowers: THREE.InstancedMesh;
  private readonly place = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    const { random } = this;
    const water = new THREE.Mesh(basin(this.level), clear(this.uniforms));
    water.receiveShadow = true;
    // Two drifts of pads near the shore, so that the middle stays clear to skate over.
    for (const [angle, count] of [
      [0.5, 5],
      [2.5, 4],
      [4.35, 6],
    ] as const)
      for (let i = 0; i < count; i++) {
        const at = angle + (i - count / 2) * 0.17 + random() * 0.08;
        const out = shoreAt(at) * (0.62 + 0.2 * ((i * 0.618) % 1) + 0.03 * random());
        const [x, y] = [LAKE.x + Math.cos(at) * out, LAKE.y + Math.sin(at) * out];
        const size = 21 + random() * 15;
        this.pads.push({
          home: { x, y },
          x,
          y,
          vx: 0,
          vy: 0,
          size,
          turn: random() * TAU,
          hasFlower: i % 3 === 1,
        });
      }
    this.leaves = new THREE.InstancedMesh(padGeometry(), matte('#ffffff'), this.pads.length);
    this.flowers = new THREE.InstancedMesh(lotusGeometry(), matte('#ff7f9d'), this.pads.length);
    this.pads.forEach((_, i) =>
      this.leaves.setColorAt(i, new THREE.Color(['#27b85a', '#5fd06a', '#12a878'][i % 3]!)),
    );
    for (const mesh of [this.leaves, this.flowers]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
    scene.add(water, this.leaves, this.flowers);
  }

  update({ world, dt, time, focus, calm }: Frame): void {
    const { paint, top } = world;
    const isNear = Math.abs(focus.y - LAKE.y) < 2300;
    this.leaves.visible = this.flowers.visible = isNear;
    if (!isNear) return;
    // The water comes as soon as some of the floor round it is awake.
    let awakeness = 0;
    for (let i = 0; i < 6; i++) {
      const column = Math.floor((LAKE.x + Math.cos(i * 1.047) * 210 - BOUNDS.x0) / paint.cell);
      const row = Math.floor((LAKE.y + Math.sin(i * 1.047) * 210 - BOUNDS.y0) / paint.cell);
      awakeness += paint.amount[row * paint.columns + column]! / 6;
    }
    const { uWet, uRipples } = this.uniforms;
    uWet.value += (clamp(awakeness * 2.2, 0, 1) - uWet.value) * (1 - Math.exp(-2.4 * dt));

    for (const ripple of uRipples.value) ripple.z += dt;
    const isIn =
      Math.hypot(top.x - LAKE.x, top.y - LAKE.y) < LAKE.r * 0.95 && top.down < 0 && world.thrown < 0;
    const speed = Math.hypot(top.vx, top.vy);
    if (isIn && Math.hypot(top.x - this.last.x, top.y - this.last.y) > WAKE) {
      this.last = { x: top.x, y: top.y };
      // Hardly moving, it has no direction and only makes a ring.
      const way = speed > 40 ? new THREE.Vector3(top.vx, top.vy, 1).divideScalar(speed) : undefined;
      this.ripple(top.x, top.y, 0.35 + 0.65 * clamp(speed / 800, 0, 1), way);
    }
    // Something lives down there.
    this.sinceStir += dt;
    if (this.sinceStir > 1.9 && !calm) {
      this.sinceStir = 0;
      const angle = this.random() * TAU;
      const out = LAKE.r * 0.8 * Math.sqrt(this.random());
      this.ripple(LAKE.x + Math.cos(angle) * out, LAKE.y + Math.sin(angle) * out, 0.4);
    }
    this.float(top, dt, time);
  }

  private ripple(x: number, y: number, strength: number, way = new THREE.Vector3()): void {
    const at = this.next++ % RIPPLES;
    this.uniforms.uRipples.value[at]!.set(x, y, 0, strength);
    this.uniforms.uWays.value[at]!.copy(way);
  }

  private float(top: { x: number; y: number; vx: number; vy: number }, dt: number, time: number): void {
    const { place } = this;
    const wet = this.uniforms.uWet.value;
    const step = Math.min(dt, 0.04);
    this.pads.forEach((pad, i) => {
      const [dx, dy] = [pad.x - top.x, pad.y - top.y];
      const away = Math.hypot(dx, dy) || 1;
      const near = clamp(1 - away / (pad.size + 62), 0, 1);
      const shove = near * (900 + 2.2 * Math.hypot(top.vx, top.vy));
      pad.vx += ((dx / away) * shove + (pad.home.x - pad.x) * 7 - pad.vx * 2.1) * step;
      pad.vy += ((dy / away) * shove + (pad.home.y - pad.y) * 7 - pad.vy * 2.1) * step;
      pad.x += pad.vx * step;
      pad.y += pad.vy * step;
      pad.turn += (pad.vx * 0.004 + 0.03) * step;
      const [tiltX, tiltZ] = [clamp(pad.vy * 0.0016, -0.4, 0.4), clamp(-pad.vx * 0.0016, -0.4, 0.4)];
      place.position.set(pad.x, this.level + 1.5 + 1.2 * Math.sin(time * 1.6 + i), pad.y);
      place.rotation.set(
        tiltX + 0.03 * Math.sin(time * 1.3 + i),
        pad.turn,
        tiltZ + 0.03 * Math.cos(time + i * 2),
      );
      const size = pad.size * clamp(wet * 1.5 - (i % 5) * 0.1, 0, 1);
      place.scale.setScalar(size);
      place.updateMatrix();
      this.leaves.setMatrixAt(i, place.matrix);
      place.scale.setScalar(pad.hasFlower ? size * 0.82 : 0);
      place.position.y += 2;
      place.updateMatrix();
      this.flowers.setMatrixAt(i, place.matrix);
    });
    this.leaves.instanceMatrix.needsUpdate = this.flowers.instanceMatrix.needsUpdate = true;
  }
}

/** Leaves and petals: a thick clear coat would mirror the pale sky at this flat angle and hide their colour. */
function matte(color: string): THREE.MeshPhysicalMaterial {
  const material = awake(color);
  material.clearcoat = 0;
  material.normalMap = material.roughnessMap = null;
  material.roughness = 0.42;
  material.side = THREE.DoubleSide;
  return material;
}

/** The surface, flat, and a smooth lip that rolls over into the floor. */
function basin(level: number): THREE.BufferGeometry {
  const sides = 96;
  const place: number[] = [];
  const index: number[] = [];
  RINGS.forEach(([far, up], ring) => {
    for (let side = 0; side <= sides; side++) {
      const angle = (side / sides) * TAU;
      const reach = shoreAt(angle) * far;
      const [x, z] = [LAKE.x + Math.cos(angle) * reach, LAKE.y + Math.sin(angle) * reach];
      const share = clamp((far - 0.99) / 0.1, 0, 1);
      place.push(x, level * (1 - share) + heightAt(x, z) * share + up, z);
      if (!ring || !side) continue;
      const b = ring * (sides + 1) + side;
      const a = b - sides - 1;
      index.push(a - 1, a, b - 1, a, b, b - 1);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  const uv = place.flatMap((_, i) => (i % 3 === 0 ? [place[i]! / 210, place[i + 2]! / 210] : []));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  // The floor's own colour creeps up over the lip.
  const tint = new Float32Array(place.length);
  for (let i = 0; i < place.length; i += 3) tintColor(place[i]!, place[i + 2]!).toArray(tint, i);
  geometry.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** A leaf with a notch, a little dished. */
function padGeometry(): THREE.BufferGeometry {
  const sides = 26;
  const place = [0, 0.02, 0];
  const index: number[] = [];
  for (const [far, up] of [
    [0.7, 0.03],
    [0.96, 0.1],
    [1.02, 0.17],
    [0.98, -0.06],
  ] as const)
    for (let side = 0; side <= sides; side++) {
      const angle = 0.2 + (side / sides) * (TAU - 0.4);
      const reach = far * (1 + 0.03 * Math.sin(angle * 5));
      place.push(Math.cos(angle) * reach, up, Math.sin(angle) * reach);
    }
  for (let side = 0; side < sides; side++) {
    index.push(0, side + 2, side + 1);
    for (let ring = 0; ring < 3; ring++) {
      const a = 1 + ring * (sides + 1) + side;
      const b = a + sides + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  geometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(
      place.flatMap((_, i) => (i % 3 === 0 ? [place[i]!, place[i + 2]!] : [])),
      2,
    ),
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Two rows of cupped petals. */
function lotusGeometry(): THREE.BufferGeometry {
  const place: number[] = [];
  const index: number[] = [];
  for (const [petals, lean, long] of [
    [8, 0.45, 0.72],
    [6, 0.95, 0.62],
  ] as const)
    for (let petal = 0; petal < petals; petal++) {
      const angle = ((petal + long) / petals) * TAU;
      const first = place.length / 3;
      for (let i = 0; i <= 5; i++) {
        const share = i / 5;
        const bend = lean + share * 0.6;
        const [out, up] = [0.08 + Math.cos(bend) * share * long, Math.sin(bend) * share * long];
        const half = 0.2 * Math.sin(Math.PI * Math.min(1, 0.16 + share * 0.84)) ** 0.8;
        for (const side of [-1, 0, 1]) {
          const lift = side ? 0.07 * share : 0;
          place.push(
            Math.cos(angle) * out - Math.sin(angle) * side * half,
            up + lift,
            Math.sin(angle) * out + Math.cos(angle) * side * half,
          );
        }
        if (!i) continue;
        const b = first + i * 3;
        index.push(b - 3, b - 2, b, b - 2, b + 1, b, b - 2, b - 1, b + 1, b - 1, b + 2, b + 1);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  geometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(
      place.flatMap((_, i) => (i % 3 === 0 ? [place[i]!, place[i + 2]!] : [])),
      2,
    ),
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function clear(uniforms: Record<string, THREE.IUniform>): THREE.MeshPhysicalMaterial {
  const material = porcelain('#f6f0e8');
  return patchShader(material, {
    name: 'white-lake',
    uniforms,
    vertex: {
      after: {
        common: 'attribute vec3 aTint;\nvarying vec3 vTint;\nvarying vec3 vPlace;',
        begin_vertex: 'vPlace = position;\nvTint = aTint;',
      },
    },
    fragment: {
      after: {
        common: `
uniform float uTime, uWet;
uniform vec3 uLake;
uniform vec4 uRipples[${RIPPLES}];
uniform vec3 uWays[${RIPPLES}];
varying vec3 vPlace;
varying vec3 vTint;
float lakeHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 lakeHash2(vec2 p) { return vec2(lakeHash(p), lakeHash(p + 41.3)); }
float lakeNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(lakeHash(i), lakeHash(i + vec2(1, 0)), f.x), mix(lakeHash(i + vec2(0, 1)), lakeHash(i + 1.), f.x), f.y);
}
/* 0 in the middle, 1 at the shore. */
float shoreShare(vec2 p) {
  vec2 d = p - uLake.xy;
  float a = atan(d.y, d.x);
  return length(d) / (uLake.z * (1. + .045 * sin(a * 2. + 1.) + .032 * sin(a * 3. + .4) + .016 * sin(a * 7.)));
}
/* Nearest and second nearest of scattered points, and which one. */
vec3 pebbles(vec2 p) {
  vec2 cell = floor(p), f = fract(p);
  vec3 near = vec3(9., 9., 0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    float d = length(g + .15 + .7 * lakeHash2(cell + g) - f);
    if (d < near.x) near = vec3(d, near.x, lakeHash(cell + g + 7.));
    else if (d < near.y) near.y = d;
  }
  return near;
}
/* Bright net of light on the bottom. */
float net(vec2 p, float t) {
  vec2 q = p + .35 * vec2(sin(p.y * 1.7 + t), cos(p.x * 1.5 - t * .8));
  float a = abs(lakeNoise(q + t * .23) - .5), b = abs(lakeNoise(q * 1.4 - t * .19 + 5.) - .5);
  return pow(1. - min(1., min(a, b) * 5.5), 3.);
}
/* Slope of all ripples together, and how much they foam. Each stretch of a wake runs out to both sides, and all together
   they make a V. */
vec3 rings(vec2 p) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec4 ring = uRipples[i];
    if (ring.z > 2.6) continue;
    vec2 d = p - ring.xy;
    vec3 way = uWays[i];
    if (way.z > 0.) {
      vec2 heading = normalize(way.xy);
      float along = dot(d, heading);
      float share = max(0., 1. - abs(along) / ${WAKE.toFixed(1)});
      if (share <= 0.) continue;
      vec2 across = d - heading * along;
      float out_ = length(across) + .01;
      float age = max(0., ring.z - along * way.z);
      float run = out_ - 9. - 78. * age;
      float swell = exp(-run * run / (90. + 420. * age)) * ring.w * exp(-age * 1.25) * share;
      sum.xy += across / out_ * cos(run * .19) * swell * 1.2;
      sum.z += exp(-run * run / (14. + 90. * age)) * ring.w * share * (1. - smoothstep(.25, 1.1, age));
      // Churned water right behind you.
      sum.z += .8 * share * ring.w * (1. - smoothstep(4., 15., out_)) * (1. - smoothstep(.02, .3, ring.z));
      continue;
    }
    float away = length(d) + .01;
    float front = away - 10. - 96. * ring.z;
    float near = exp(-front * front / (260. + 700. * ring.z)) * ring.w * exp(-ring.z * 1.5);
    sum.xy += d / away * cos(front * .16) * near;
  }
  return sum;
}
float lakeWater;
vec3 lakeRings;`,
        color_fragment: `
  float share = shoreShare(vPlace.xz);
  float inside = 1. - smoothstep(.948, .956, share);
  lakeWater = inside * uWet;
  lakeRings = lakeWater > .01 ? rings(vPlace.xz) : vec3(0.);
  if (inside > 0.) {
    // Look on down through the surface, bent as water bends it, to the bottom or to the wall.
    vec3 ray = refract(normalize(vPlace - cameraPosition), normalize(vec3(lakeRings.x * .5, 1., lakeRings.y * .5)), .75);
    vec2 slant = ray.xz / max(.2, -ray.y);
    float deepest = 30. + 58. * (1. - smoothstep(.35, .92, share));
    vec2 floorAt = vPlace.xz + slant * deepest;
    float there = shoreShare(floorAt);
    float wall = smoothstep(.94, .97, there);
    float depth = mix(deepest, deepest * clamp((.955 - share) / max(.001, there - share), 0., 1.), wall);
    floorAt = vPlace.xz + slant * depth;
    vec3 stone = pebbles(floorAt * .042);
    float gap = smoothstep(.02, .2, stone.y - stone.x);
    vec3 bed = mix(vec3(.93, .87, .79), mix(vec3(.80, .83, .88), vec3(.98, .80, .66), step(.62, stone.z)), step(.3, stone.z));
    bed *= mix(.62, 1.04 - .5 * stone.x, gap);
    bed = mix(bed, vec3(.86, .82, .80) * (.72 + .28 * depth / 60.), wall);
    float light = net(floorAt * .021, uTime * .9);
    vec3 dry = mix(diffuseColor.rgb, bed, .55) * mix(1., .8, smoothstep(.0, .06, .955 - share) * (1. - smoothstep(.06, .16, .955 - share)));
    float path = depth * length(vec3(slant, 1.));
    vec3 through = exp(-path * vec3(.046, .0098, .0082));
    vec3 seen = bed * (1. + .85 * light * exp(-depth * .012)) * through + vec3(.0, .10, .15) * (1. - through.r);
    // Foam laps the shore and runs along your wake.
    float lap = .938 + .008 * sin(uTime * 1.1 + share * 9.) + .014 * lakeNoise(vPlace.xz * .03 + uTime * .3);
    float foam = smoothstep(lap - .012, lap, share) * .85;
    foam = max(foam, smoothstep(.12, .5, lakeRings.z * 1.5 * lakeNoise(vPlace.xz * .11 + uTime)) * .85);
    seen = mix(seen, vec3(.94, 1., .98), foam * inside);
    diffuseColor.rgb = mix(dry, seen, uWet);
  } else {
    // Moss over the lip, in tongues of its own; bare wet stone only here and there at the water.
    float tongue = lakeNoise(vPlace.xz * .022) * .7 + lakeNoise(vPlace.xz * .075) * .3;
    float moss = smoothstep(.0, .018, share - .955 - .085 * tongue * tongue) * uWet;
    vec3 stone = diffuseColor.rgb * mix(vec3(1.), vec3(.74, .90, .86), uWet);
    diffuseColor.rgb = mix(stone, vTint * (.80 + .35 * lakeNoise(vPlace.xz * .14)), moss);
  }`,
        roughnessmap_fragment: 'roughnessFactor = mix(roughnessFactor, .06, lakeWater);',
        normal_fragment_maps: `
  if (lakeWater > .01) {
    vec2 at = vPlace.xz * .018;
    float e = .08;
    float t = uTime * .55;
    float here = lakeNoise(at + t) + lakeNoise(at * 2.3 - t);
    vec2 swell = vec2(lakeNoise(at + vec2(e, 0.) + t) + lakeNoise((at + vec2(e, 0.)) * 2.3 - t),
      lakeNoise(at + vec2(0., e) + t) + lakeNoise((at + vec2(0., e)) * 2.3 - t)) - here;
    vec3 surface = normalize(vec3(-swell.x * .2 - lakeRings.x * .7, 1., -swell.y * .2 - lakeRings.y * .7));
    normal = normalize(mix(normal, (viewMatrix * vec4(surface, 0.)).xyz, lakeWater));
  }`,
        lights_fragment_end: `
  float twinkle = pow(lakeNoise(vPlace.xz * .13 + vec2(uTime * .9, -uTime * .7)), 16.);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * lakeWater * .1;
  reflectedLight.indirectSpecular += vec3(1., .97, .88) * twinkle * lakeWater * 1.8;`,
      },
    },
  });
}
