// What is left of older shields: broken circles of squared stone round every hollow, with crystals growing out of the
// breaks. Pale and asleep on blank land; when the ground wakes, colour climbs up inside them. All of it off the play floor.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU, clamp, seededRandom } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import { BOUNDS, GROOVES, LAND, TINTS, heightAt, outside, perLand, tintAt } from '../model/index.ts';
import type { PaintTexture } from './ground.ts';
import { PAINT_GLSL } from './ground.ts';
import { TIME, TINT_COLORS, awake, broken, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';
import { isInBrook } from './water.ts';

interface Circle {
  x: number;
  y: number;
  r: number;
  tall: number;
  thick: number;
  /** How much of it is left standing. */
  left: number;
}
/** One stood round every hollow of the land, wherever those are. The greatest still stands: one bold wall round the Still. */
const circlesHere = perLand(() => {
  const middles = LAND.filter(({ ax, ay, bx, by, r }) => ax === bx && ay === by && r > 380);
  const greatest = Math.max(...middles.map(({ r }) => r));
  const all = middles.map(({ ax: x, ay: y, r }): Circle =>
    r === greatest
      ? { x, y, r: r + 170, tall: 138, thick: 150, left: 1 }
      : { x, y, r: r + 130, tall: 84, thick: 66, left: 0.72 },
  );
  return { greatest, all };
});
/** Nearer than this to the floor and it could be taken for part of the game. */
const CLEAR = 46;
/** For each stretch of land this deep, so that whatever is out of the picture costs nothing. */
const CRYSTALS = 170;
const DEEP = 1300;

/** A cut through the stone, from the inner foot up over the top to the outer foot. Across -0.5..0.5, up 0..1. */
const CUT: readonly (readonly [number, number])[] = [
  [-0.5, -0.7],
  [-0.5, 0.6],
  [-0.44, 0.7],
  [-0.24, 0.72],
  [-0.2, 0.76],
  [-0.2, 0.9],
  [-0.12, 1],
  [0.36, 1],
  [0.46, 0.93],
  [0.5, 0.8],
  [0.5, -0.7],
];
/** The wall round the Still is cut round, as its own rings are. */
const ROUND: readonly (readonly [number, number])[] = [
  [-0.5, -1.4],
  [-0.5, 0.42],
  [-0.46, 0.62],
  [-0.36, 0.8],
  [-0.22, 0.92],
  [0.02, 0.98],
  [0.2, 0.95],
  [0.36, 0.82],
  [0.46, 0.64],
  [0.5, 0.42],
  [0.5, -1.4],
];
/** The strip of the cut that holds the bright inlay. */
const INLAY = 4;

interface Break {
  x: number;
  y: number;
  /** Pointing out of the broken face. */
  angle: number;
  tall: number;
}

export class Relics implements Part {
  constructor(scene: THREE.Scene, paint: PaintTexture) {
    const random = seededRandom(41);
    const breaks: Break[] = [];
    const [glazed, snapped] = [wakes(porcelain('#f7f1e6'), paint, true), wakes(broken(), paint, false)];
    for (const circle of circlesHere().all)
      for (const mesh of buildStones(circle, glazed, snapped, random, breaks)) scene.add(mesh);
    const [shape, gem] = [crystalGeometry(), crystalMaterial(paint)];
    for (let from = BOUNDS.y0 - 200; from < BOUNDS.y1 + 200; from += DEEP)
      scene.add(plantCrystals(shape, gem, from, random, breaks));
  }

  update(_frame: Frame): void {}
}

/** Between the title's view from the south and the sleeping Still. */
export const isInTitle = (x: number, y: number): boolean =>
  y > 250 && y < 2100 && Math.abs(x + y * 0.086) < 210;

/** Round the Still only its own wall stands: many small things behind a fight are noise. */
const isAtStill = (x: number, y: number): boolean =>
  Math.hypot(x, y) < circlesHere().greatest + 520 && y < 420;

/** Toward the player the picture stays open: nothing stands where it would hide the floor behind it. */
const isInFront = (x: number, y: number): boolean =>
  isInTitle(x, y) ||
  [90, 190, 300].some((back) => outside(x, y - back) < 0 || outside(x * 0.96, y - back) < 0);

function buildStones(
  circle: Circle,
  glazed: THREE.Material,
  snappedClay: THREE.Material,
  random: () => number,
  breaks: Break[],
): THREE.Mesh[] {
  const sides: number[] = [];
  const inlay: number[] = [];
  const index: number[] = [];
  const faces: number[] = [];
  const isWhole = circle.left === 1;
  for (let at = random() * 0.3; at < TAU;) {
    const long = (isWhole ? 330 : 170 + random() * 400) / circle.r;
    const next = at + long + (isWhole ? 9 : 12 + random() * 60) / circle.r;
    const isLeft = random() < circle.left;
    if (isLeft) {
      const points = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((share) => {
        const angle = at + long * share;
        return { x: circle.x + Math.cos(angle) * circle.r, y: circle.y + Math.sin(angle) * circle.r };
      });
      const isClear = points.every(({ x, y }) => outside(x, y) > CLEAR + circle.thick / 2);
      // Where another hollow's circle already stands, this one never was.
      const isAlone = circlesHere().all.every(
        (other) =>
          (other.x === circle.x && other.y === circle.y) ||
          points.every(({ x, y }) => Math.hypot(x - other.x, y - other.y) > other.r + 90),
      );
      const isOpen = !points.some(({ x, y }) => isInFront(x, y) || isInBrook(x, y, circle.thick / 2 + 10));
      if (isClear && isAlone && isOpen) {
        const tall = circle.tall * (isWhole ? 0.94 + random() * 0.12 : 0.7 + random() * 0.6);
        addStone({ ...circle, tall }, at, long, random, { sides, inlay, index, faces });
        for (const [end, way] of [
          [points[0]!, -1],
          [points[8]!, 1],
        ] as const)
          breaks.push({ ...end, tall, angle: at + (way > 0 ? long : 0) + (way * Math.PI) / 2 });
      }
    }
    at = next;
  }

  if (!index.length) return [];

  let body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(sides, 3));
  body.setAttribute('aInlay', new THREE.Float32BufferAttribute(inlay, 1));
  body.setIndex(index);
  // A round wall is smooth across as well as along. The others are cut stone, crisp at every edge.
  if (circle.left === 1) body = mergeVertices(body);
  body.computeVertexNormals();
  body.setAttribute('uv', new THREE.Float32BufferAttribute(flatUv(body.getAttribute('position').array), 2));
  const snapped = new THREE.BufferGeometry();
  snapped.setAttribute('position', new THREE.Float32BufferAttribute(faces, 3));
  snapped.computeVertexNormals();
  snapped.setAttribute('uv', new THREE.Float32BufferAttribute(endUv(faces, circle), 2));

  return [new THREE.Mesh(body, glazed), new THREE.Mesh(snapped, snappedClay)].map((mesh) => {
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  });
}

/** One length of a circle: smooth along itself, crisp across, and snapped unevenly at both ends. */
function addStone(
  { x: cx, y: cy, r, tall, thick, left }: Circle,
  from: number,
  long: number,
  random: () => number,
  out: { sides: number[]; inlay: number[]; index: number[]; faces: number[] },
): void {
  const steps = Math.max(3, Math.round((long * r) / 42));
  const middle = from + long / 2;
  const [mx, my] = [cx + Math.cos(middle) * r, cy + Math.sin(middle) * r];
  const ground = heightAt(mx, my);
  // Settled into the ground, each in its own way.
  const settled = left === 1 ? 0.12 : 1;
  const cut = left === 1 ? ROUND : CUT;
  const lean = (random() - 0.5) * 0.24 * settled;
  const dip = (random() - 0.5) * 0.3 * settled;
  // Whole at one end, worn down like a tusk at the other.
  const worn = random() < 0.5 ? 1 : 0;
  const wear = (0.25 + random() * 0.5) * settled;
  const swell = random() * TAU;
  // A slanting break with a few chips in it, not a torn edge.
  const ragged = [0, 1].map(() => {
    const [slant, slope] = [(random() - 0.5) * 40 * settled, (random() - 0.4) * 34 * settled];
    return cut.map(
      ([across, up]) => 14 * settled + across * slant + up * slope + (random() - 0.5) * 7 * settled,
    );
  });
  const point = (step: number, slot: number): [number, number, number] => {
    const [across, up] = cut[slot]!;
    const share = step / steps;
    const nearEnd = Math.min(share, 1 - share) * steps;
    const jag = nearEnd < 1 ? ((1 - nearEnd) * ragged[share < 0.5 ? 0 : 1]![slot]!) / r : 0;
    const angle = from + long * share + (share < 0.5 ? jag : -jag);
    const along = (share - 0.5) * long * r;
    const away =
      r + across * thick * (1 - 0.35 * wear * (1 - Math.abs(share - worn)) ** 2) + up * tall * lean;
    const far = Math.abs(share - worn);
    const reach = tall * (1 - wear * (1 - far) ** 2.2) + Math.sin(share * 9 + swell) * 2.5;
    const foot = left === 1 ? heightAt(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r) : ground;
    const height = foot + up * reach + along * dip * 0.5 - across * thick * lean;
    return [cx + Math.cos(angle) * away, height, cy + Math.sin(angle) * away];
  };
  for (let slot = 0; slot < cut.length - 1; slot++) {
    const start = out.sides.length / 3;
    for (let step = 0; step <= steps; step++) {
      out.sides.push(...point(step, slot), ...point(step, slot + 1));
      out.inlay.push(slot === INLAY ? 1 : 0, slot === INLAY ? 1 : 0);
    }
    for (let step = 0; step < steps; step++) {
      const a = start + step * 2;
      out.index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  // The ends, closed underneath as well: the ground may fall away there.
  for (const [step, inward] of [
    [0, 1],
    [steps, -1],
  ] as const) {
    const ring = cut.map((_, slot) => point(step, slot));
    const sum = ring.reduce<number[]>((total, each) => total.map((n, i) => n + each[i]!), [0, 0, 0]);
    const heart = sum.map((n) => n / ring.length);
    // The heart of the break is hollowed, like snapped china.
    heart[0]! -= Math.sin(from) * inward * 16 * settled * random();
    heart[2]! += Math.cos(from) * inward * 16 * settled * random();
    for (let slot = 0; slot < cut.length; slot++) {
      const next = ring[(slot + 1) % cut.length]!;
      const pair = inward > 0 ? [ring[slot]!, next] : [next, ring[slot]!];
      out.faces.push(...heart, ...pair[0]!, ...pair[1]!);
    }
  }
}

/** The ends of a stone are cut toward the middle of its circle. */
function endUv(positions: readonly number[], { x, y }: Circle): number[] {
  const uv: number[] = [];
  for (let i = 0; i < positions.length; i += 3)
    uv.push(Math.hypot(positions[i]! - x, positions[i + 2]! - y) / 230, positions[i + 1]! / 230);
  return uv;
}

function flatUv(positions: ArrayLike<number>): number[] {
  const uv: number[] = [];
  for (let i = 0; i < positions.length; i += 3)
    uv.push(
      (positions[i]! + positions[i + 1]! * 0.7) / 230,
      (positions[i + 2]! + positions[i + 1]! * 0.7) / 230,
    );
  return uv;
}

/** Stone stays white. Its foot takes on a breath of the colour it stands in, and its inlay turns to light. */
function wakes<M extends THREE.Material>(material: M, paint: PaintTexture, hasInlay: boolean): M {
  return patchShader(material, {
    name: `white-relic-${hasInlay}`,
    uniforms: { ...paint.uniforms, uTime: TIME },
    vertex: {
      after: {
        common: `varying vec3 vPlace;\nvarying float vInlay;\n${hasInlay ? 'attribute float aInlay;' : ''}`,
        begin_vertex: `vPlace = transformed;\nvInlay = ${hasInlay ? 'aInlay' : '0.0'};`,
      },
    },
    fragment: {
      after: {
        common: `${PAINT_GLSL}\nuniform float uTime;\nvarying vec3 vPlace;\nvarying float vInlay;`,
        color_fragment: `
  float relicWake = smoothstep(0.12, 0.75, paintAt(vPlace.xz));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.7, 0.8), vInlay * 0.5);`,
        emissivemap_fragment: `
  float relicPulse = 0.78 + 0.22 * sin(uTime * 1.7 + vPlace.x * 0.011 + vPlace.z * 0.009);
  totalEmissiveRadiance += vec3(1.0, 0.62, 0.16) * vInlay * relicWake * relicPulse * 1.5;`,
      },
    },
  });
}

/** One crystal, a unit tall: six uneven sides and a tip cut to one side. Every facet flat. */
function crystalGeometry(): THREE.BufferGeometry {
  const random = seededRandom(5);
  const sides = 6;
  const reach = Array.from({ length: sides }, () => 0.8 + random() * 0.4);
  const shoulder = Array.from({ length: sides }, () => 0.62 + random() * 0.2);
  const at = (i: number, width: number, up: number): number[] => {
    const angle = ((i % sides) / sides) * TAU;
    return [Math.cos(angle) * width * reach[i % sides]!, up, Math.sin(angle) * width * reach[i % sides]!];
  };
  const tip = [0.045, 1, -0.03];
  const positions: number[] = [];
  for (let i = 0; i < sides; i++) {
    const foot = [at(i, 0.13, -0.15), at(i + 1, 0.13, -0.15)];
    const neck = [at(i, 0.17, shoulder[i]!), at(i + 1, 0.17, shoulder[(i + 1) % sides]!)];
    positions.push(...foot[0]!, ...neck[0]!, ...foot[1]!, ...foot[1]!, ...neck[0]!, ...neck[1]!);
    positions.push(...neck[0]!, ...tip, ...neck[1]!);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(flatUv(positions.map((n) => n * 60)), 2));
  return geometry;
}

function crystalMaterial(paint: PaintTexture): THREE.MeshPhysicalMaterial {
  return patchShader(awake('#ffffff'), {
    name: 'white-crystal',
    uniforms: { ...paint.uniforms, uTime: TIME },
    vertex: {
      after: {
        common: `${PAINT_GLSL}\nuniform float uTime;\nvarying float vUp;\nvarying float vWake;\nvarying float vGlint;`,
        begin_vertex: `
  vec3 root = instanceMatrix[3].xyz;
  vWake = smoothstep(0.1, 0.8, paintAt(root.xz));
  vUp = position.y;
  transformed.y *= 0.84 + 0.16 * vWake + 0.12 * sin(vWake * 3.14159);
  vGlint = fract(uTime * 0.16 + root.x * 0.0021 + root.z * 0.0013) * 3.0 - 0.6;`,
      },
    },
    fragment: {
      after: {
        common: 'varying float vUp;\nvarying float vWake;\nvarying float vGlint;',
        color_fragment: `
  vec3 gem = diffuseColor.rgb;
  // Asleep: milk glass with only a hint of what it is. Awake: the colour climbs from the foot to the tip.
  float climb = smoothstep(0.0, 0.22, vWake * 1.3 - vUp);
  vec3 milk = mix(vec3(0.93, 0.9, 0.94), gem, 0.07 + 0.13 * (1.0 - vUp));
  diffuseColor.rgb = mix(milk, gem * (0.82 + 0.36 * vUp), climb);`,
        lights_fragment_end: `
  // Light held inside: deepest at the foot, brightest where you look through a thin edge.
  float edge = pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 1.6);
  float line = smoothstep(0.1, 0.0, abs(vUp - vWake * 1.3)) * vWake * (1.0 - vWake) * 4.0;
  float glint = smoothstep(0.09, 0.0, abs(vUp - vGlint));
  reflectedLight.indirectDiffuse += gem * climb * (0.34 + 0.5 * edge + 0.22 * (1.0 - vUp));
  reflectedLight.indirectSpecular += vec3(1.0, 0.95, 0.86) * (line * 1.2 + glint * (0.1 + 0.5 * climb) + edge * 0.12);`,
      },
    },
  });
}

/** The crystals of one stretch of land, from a line across it to the next. */
function plantCrystals(
  shape: THREE.BufferGeometry,
  gem: THREE.Material,
  from: number,
  random: () => number,
  breaks: readonly Break[],
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(shape, gem, CRYSTALS);
  mesh.castShadow = mesh.receiveShadow = true;

  let count = 0;
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const lean = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const spin = new THREE.Quaternion();
  const color = new THREE.Color();
  /** A family: one tall, the rest smaller and leaning away from it. */
  const cluster = (x: number, y: number, tall: number, many: number): void => {
    for (let i = 0; i < many && count < CRYSTALS; i++) {
      const angle = random() * TAU;
      const away = i ? tall * (0.16 + 0.3 * random()) : 0;
      const [px, py] = [x + Math.cos(angle) * away, y + Math.sin(angle) * away];
      if (outside(px, py) < CLEAR || isInBrook(px, py, 6)) continue;
      const height = tall * (i ? 0.32 + random() * 0.42 : 1);
      lean.set(Math.cos(angle) * (i ? 0.5 : 0.12), 1, Math.sin(angle) * (i ? 0.5 : 0.12)).normalize();
      turn.setFromUnitVectors(up, lean).multiply(spin.setFromAxisAngle(up, random() * TAU));
      const wide = height * (0.85 + random() * 0.5);
      matrix.compose(
        new THREE.Vector3(px, heightAt(px, py), py),
        turn,
        new THREE.Vector3(wide, height, wide),
      );
      mesh.setMatrixAt(count, matrix);
      const pick = random();
      const country = clamp(Math.round(tintAt(px, py) + (random() - 0.5) * 0.7), 0, 4);
      color.set(pick < 0.7 ? TINT_COLORS[TINTS[country]!] : pick < 0.87 ? '#ff2f8e' : '#ffab14');
      mesh.setColorAt(count++, color.offsetHSL((random() - 0.5) * 0.03, 0.05, 0.03));
    }
  };
  for (const each of breaks) {
    if (each.y < from || each.y >= from + DEEP || random() < 0.25) continue;
    if (isAtStill(each.x, each.y)) continue;
    const [x, y] = [each.x + Math.cos(each.angle) * 26, each.y + Math.sin(each.angle) * 26];
    if (isInFront(x, y)) continue;
    cluster(x, y, Math.min(150, each.tall * (0.8 + random() * 0.7)), 4 + Math.floor(random() * 4));
  }
  for (let tries = 0; tries < 1500 && count < CRYSTALS; tries++) {
    const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
    const y = from + random() * DEEP;
    const out = outside(x, y);
    if (out < CLEAR + 20 || out > 250 || isAtStill(x, y)) continue;
    if (GROOVES.some((groove) => Math.hypot(x - groove.x, y - groove.y) < groove.r + 90)) continue;
    cluster(x, y, isInFront(x, y) ? 14 + random() * 10 : 60 + random() * 90, 3 + Math.floor(random() * 4));
  }
  mesh.count = count;
  return mesh;
}
