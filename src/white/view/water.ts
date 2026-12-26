// Brooks that step down the banks from pool to pool. On blank land they are dry, smooth channels of glazed stone. When the
// floor beside one wakes, the water arrives from the top, runs down over the steps and glitters.
import * as THREE from 'three';
import { TAU, clamp, seededRandom } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import { LAND, heightAt, outside, perLand } from '../model/index.ts';
import type { PaintTexture } from './ground.ts';
import { PAINT_GLSL } from './ground.ts';
import { TIME, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

interface Spot {
  x: number;
  y: number;
}
interface Brook {
  /** From the spring down to the pool at the foot. */
  path: readonly Spot[];
  /** The bit of floor whose waking brings the water. */
  floor: Spot;
}

const HALF = 27;
const POOL = 58;
const STEP_EVERY = 5;
/** Where brooks are tried round a hollow, as angles, best first. Those behind the play face the picture. */
const TRY = [-1.12, -2.2, -0.42, -2.75, -1.62, 0.12, 3.05, -0.05, 2.8, -2.45];

const brooksHere = perLand<readonly (readonly Brook[])[]>(() =>
  LAND.filter(({ ax, ay, bx, by, r }) => ax === bx && ay === by && r > 380).map(({ ax, ay, r }, hollow) => {
    const random = seededRandom(300 + hollow);
    const brooks: Brook[] = [];
    for (const angle of TRY) {
      if (brooks.length === 3) break;
      const [sway, turn] = [40 + random() * 34, random() * TAU];
      const path = Array.from({ length: 27 }, (_, i) => {
        const share = i / 26;
        const out = 415 - 274 * share;
        const aside = Math.sin(share * 5.5 + turn) * sway * Math.min(1, (1 - share) * 2 + 0.25);
        return {
          x: ax + Math.cos(angle) * (r + out) - Math.sin(angle) * aside,
          y: ay + Math.sin(angle) * (r + out) + Math.cos(angle) * aside,
        };
      });
      const isDown = path.every(({ x, y }, i) => outside(x, y) > (i === 26 ? POOL * 2.25 : HALF + 50));
      if (!isDown) continue;
      brooks.push({
        path,
        floor: { x: ax + Math.cos(angle) * (r - 70), y: ay + Math.sin(angle) * (r - 70) },
      });
    }
    return brooks;
  }),
);

/** Whether something standing here would stand in a brook. */
export const isInBrook = (x: number, y: number, room: number): boolean =>
  brooksHere().some((brooks) =>
    brooks.some(({ path }) => path.some((spot) => Math.hypot(spot.x - x, spot.y - y) < HALF + 14 + room)),
  );

export class Water implements Part {
  constructor(scene: THREE.Scene, paint: PaintTexture) {
    const material = wet(paint);
    for (const brooks of brooksHere()) {
      if (!brooks.length) continue;
      const mesh = new THREE.Mesh(build(brooks), material);
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }

  update(_frame: Frame): void {}
}

/** Across a brook: how far to the side in half widths, and how high above the water. Null rests on the ground. */
const CUT: readonly (readonly [number, number | null])[] = [
  [-1.62, null],
  [-1.3, 5],
  [-1.12, 7],
  [-0.94, 3],
  [-0.84, -2],
  [-0.4, 0],
  [0, 0.6],
  [0.4, 0],
  [0.84, -2],
  [0.94, 3],
  [1.12, 7],
  [1.3, 5],
  [1.62, null],
];

function build(brooks: readonly Brook[]): THREE.BufferGeometry {
  const place: number[] = [];
  /** Across, how far along 0..1, how steep, and distance run. */
  const flow: number[] = [];
  const floors: number[] = [];
  const index: number[] = [];
  for (const { path, floor } of brooks) {
    const line = new THREE.CatmullRomCurve3(path.map(({ x, y }) => new THREE.Vector3(x, 0, y)));
    const steps = 78;
    const spots = line.getSpacedPoints(steps);
    const long = line.getLength();
    // Flat, then a drop, then flat: each length of water lies as high as the ground at its upper end.
    const ground = spots.map(({ x, z }) => heightAt(x, z) + 3);
    const level = ground.map((_, i) => {
      const step = Math.floor(i / STEP_EVERY);
      const share = i / STEP_EVERY - step;
      const from = Math.max(...ground.slice(step * STEP_EVERY, step * STEP_EVERY + 3));
      const next = (step + 1) * STEP_EVERY;
      const to = next < ground.length ? Math.max(...ground.slice(next, next + 3)) : from;
      const fall = clamp((share - 0.62) / 0.38, 0, 1);
      return from + (to - from) * fall * fall * (3 - 2 * fall);
    });
    const start = place.length / 3;
    const wide = CUT.length;
    for (let i = 0; i <= steps; i++) {
      const [before, after] = [spots[Math.max(0, i - 1)]!, spots[Math.min(steps, i + 1)]!];
      const run = Math.hypot(after.x - before.x, after.z - before.z) || 1;
      const [nx, nz] = [-(after.z - before.z) / run, (after.x - before.x) / run];
      const steep = clamp((level[Math.max(0, i - 1)]! - level[Math.min(steps, i + 1)]!) / 16, 0, 1);
      const half = HALF * (0.72 + 0.4 * (i / steps) + 0.1 * Math.sin(i * 0.7));
      for (const [across, up] of CUT) {
        const [x, z] = [spots[i]!.x + nx * across * half, spots[i]!.z + nz * across * half];
        place.push(x, up === null ? heightAt(x, z) - 6 : level[i]! + up, z);
        flow.push(across, i / steps, steep, (i / steps) * long);
        floors.push(floor.x, floor.y);
      }
    }
    for (let i = 0; i < steps; i++)
      for (let j = 0; j < wide - 1; j++) {
        const a = start + i * wide + j;
        index.push(a, a + 1, a + wide, a + 1, a + wide + 1, a + wide);
      }

    // The pool at the foot, a shallow glazed dish that the last step runs into.
    const foot = spots[steps]!;
    const height = Math.max(level[steps]! - 1, heightAt(foot.x, foot.z) + 4);
    const first = place.length / 3;
    const sides = 30;
    // How far out, how high above the water, and how much of the bank's own shape: it swells out of the slope, not a pot on it.
    const rings: readonly (readonly [number, number, number])[] = [
      [0.02, 1, 0],
      [0.5, 0.6, 0],
      [0.84, -1.5, 0],
      [0.94, 3, 0],
      [1.08, 6, 0],
      [1.2, 4, 0.1],
      [1.36, 1, 0.38],
      [1.54, 0, 0.7],
      [1.74, 0, 0.92],
      [1.94, -5, 1],
    ];
    for (const [far, up, share] of rings)
      for (let side = 0; side <= sides; side++) {
        const angle = (side / sides) * TAU;
        const reach = POOL * far * (1 + 0.09 * Math.sin(angle * 2 + foot.x) + 0.05 * Math.sin(angle * 3));
        const [x, z] = [foot.x + Math.cos(angle) * reach, foot.z + Math.sin(angle) * reach];
        place.push(x, (height + up) * (1 - share) + (heightAt(x, z) + Math.min(0, up)) * share, z);
        flow.push(far, 1, 0, -reach);
        floors.push(floor.x, floor.y);
      }
    for (let ring = 0; ring < rings.length - 1; ring++)
      for (let side = 0; side < sides; side++) {
        const a = first + ring * (sides + 1) + side;
        const b = a + sides + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4));
  geometry.setAttribute('aFloor', new THREE.Float32BufferAttribute(floors, 2));
  geometry.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(
      place.flatMap((_, i) => (i % 3 === 0 ? [place[i]! / 210, place[i + 2]! / 210] : [])),
      2,
    ),
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function wet(paint: PaintTexture): THREE.MeshPhysicalMaterial {
  const material = porcelain('#f6f0e8');
  material.side = THREE.DoubleSide;
  return patchShader(material, {
    name: 'white-water',
    uniforms: { ...paint.uniforms, uTime: TIME },
    vertex: {
      after: {
        common: `${PAINT_GLSL}
attribute vec4 aFlow;
attribute vec2 aFloor;
varying vec4 vFlow;
varying float vWet;
varying vec3 vPlace;`,
        begin_vertex: `
  vFlow = aFlow;
  vPlace = position;
  float wake = smoothstep(0.15, 0.85, max(paintAt(aFloor), paintAt(position.xz)));
  // It comes down from the top.
  vWet = smoothstep(aFlow.y - 0.12, aFlow.y + 0.02, wake * 1.16 - 0.03);
  // A dry bed lies a little lower than running water.
  if (abs(aFlow.x) < 0.9) transformed.y -= (1.0 - vWet) * 5.0;`,
      },
    },
    fragment: {
      after: {
        common: `
uniform float uTime;
varying vec4 vFlow;
varying float vWet;
varying vec3 vPlace;
float brookHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float brookNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(brookHash(i), brookHash(i + vec2(1, 0)), f.x), mix(brookHash(i + vec2(0, 1)), brookHash(i + vec2(1, 1)), f.x), f.y);
}`,
        color_fragment: `
  float bed = 1.0 - smoothstep(0.86, 0.95, abs(vFlow.x));
  float water = bed * vWet;
  float speed = 80.0 + 130.0 * vFlow.z;
  // Long strands drawn out by the current, finer where it falls.
  vec2 strand = vec2(vFlow.x * 4.5, (vFlow.w - uTime * speed) * 0.021);
  float current = brookNoise(strand) * 0.62 + brookNoise(strand * vec2(2.3, 1.7) + 7.0) * 0.38;
  // In a pool vFlow.w runs outward, so the same strands become widening rings.
  float shallow = smoothstep(0.35, 0.9, abs(vFlow.x));
  vec3 deep = mix(vec3(0.0, 0.3, 0.62), vec3(0.0, 0.62, 0.7), shallow);
  vec3 stream = mix(deep, vec3(0.16, 0.84, 0.82), smoothstep(0.42, 0.78, current) * 0.7);
  float foam = smoothstep(0.62 - 0.3 * vFlow.z, 0.86 - 0.26 * vFlow.z, current) * (0.2 + 0.8 * vFlow.z);
  foam = max(foam, smoothstep(0.8, 0.9, abs(vFlow.x)) * bed * (0.4 + 0.4 * current));
  stream = mix(stream, vec3(0.93, 1.0, 0.99), clamp(foam, 0.0, 1.0));
  vec3 dry = diffuseColor.rgb * mix(vec3(1.0), vec3(0.87, 0.86, 0.95), bed);
  // Wet stone on the lip takes a little of the colour.
  dry = mix(dry, dry * vec3(0.78, 0.95, 0.96), vWet * (1.0 - bed) * 0.7);
  diffuseColor.rgb = mix(dry, stream, water);`,
        roughnessmap_fragment: `
  roughnessFactor = mix(roughnessFactor, 0.07 + 0.4 * foam, water);`,
        normal_fragment_maps: `
  if (water > 0.01) {
    float e = 0.06;
    float ripX = brookNoise(strand * 1.6 + vec2(e, 0.0)) - brookNoise(strand * 1.6 - vec2(e, 0.0));
    float ripY = brookNoise(strand * 1.6 + vec2(0.0, e)) - brookNoise(strand * 1.6 - vec2(0.0, e));
    normal = normalize(normal + (viewMatrix * vec4(ripX, 0.0, ripY, 0.0)).xyz * 1.5 * water);
  }`,
        lights_fragment_end: `
  float sparkle = pow(brookNoise(vPlace.xz * 0.16 + vec2(uTime * 1.3, -uTime * 0.9)), 9.0);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * water * 0.3;
  reflectedLight.indirectSpecular += vec3(1.0, 0.97, 0.88) * sparkle * water * 1.6;`,
      },
    },
  });
}
