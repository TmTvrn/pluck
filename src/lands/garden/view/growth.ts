// What grows in the garden. Everything exists twice, folded in the mist and open in its colour, and the shader goes from the
// one to the other as the ground beside it wakes.
//   umbrellas  tall leaves, folded like wet parasols, that open into broad roofs
//   bells      a high arching stem with three buds that open into bells
//   pads       round leaves close to the ground
//   lilies     two straps of leaf and a spray of beads, in drifts over the floor
import * as THREE from 'three';
import { TAU, clamp, seededRandom } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import type { World } from '../../../engine/model/index.ts';
import {
  BOUNDS,
  GROOVES,
  GROOVE_HALF,
  PLACE as LAND_HERE,
  heightAt,
  isDish,
  outside,
} from '../../../engine/model/index.ts';
import type { Frame, PaintTexture, Part } from '../../../engine/view/index.ts';
import { PAINT_GLSL, TIME, awake, tintColor } from '../../../engine/view/index.ts';
import { toysOf } from '../sim/index.ts';
import { ball, skin, stem, together } from './forms.ts';

/** What a corner of a plant becomes when it wakes: leaf green, the colour of the place, or cream. */
type Soul = 0 | 1 | 2;
interface Growth {
  folded: THREE.BufferGeometry;
  open: THREE.BufferGeometry;
}
interface Sprout {
  x: number;
  y: number;
  size: number;
  turn: number;
  color: THREE.Color;
  /** Where on the floor it feels the colour. */
  feelX: number;
  feelY: number;
}

const souled = (shape: THREE.BufferGeometry, soul: Soul): THREE.BufferGeometry =>
  shape.setAttribute(
    'aSoul',
    new THREE.BufferAttribute(new Float32Array(shape.getAttribute('position').count).fill(soul), 1),
  );
/** Builds a plant twice with the same corners. */
const twice = (build: (open: 0 | 1) => THREE.BufferGeometry[]): Growth => ({
  folded: together(build(0)),
  open: together(build(1)),
});

const UMBRELLA = 170;
const umbrella = twice((open) => {
  const lean = (v: number): readonly [number, number, number] => [18 * v * v, UMBRELLA * v, 0];
  const roof = skin(32, 6, (u, v) => {
    const angle = u * TAU;
    const pleat = Math.cos(angle * 8);
    const phi = v * 1.34;
    const [r, y] = open
      ? [
          112 * Math.sin(phi) * (1 - 0.055 * (1 - pleat) * v),
          26 - 78 * (1 - Math.cos(phi)) - 6 * v * (1 - pleat),
        ]
      : [3 + 25 * Math.sin(Math.PI * Math.min(1, v * 0.94) ** 0.8) * (1 + 0.2 * pleat), 26 - 122 * v];
    // Folded, its pleats wind round the stem.
    const wound = angle + (open ? 0 : v * 1.1);
    return [18 + Math.cos(wound) * r, UMBRELLA + y, Math.sin(wound) * r];
  });
  return [
    souled(stem(lean, 9, 4.5, 6, 4), 0),
    souled(roof, 1),
    souled(ball(6, [18, UMBRELLA + (open ? 27 : 30), 0], [1, 1.5, 1], 8), 2),
  ];
});

const bells = twice((open) => {
  const arch = (v: number): readonly [number, number, number] => {
    const over = Math.max(0, v - 0.45) / 0.55;
    return [8 * v + 92 * over ** 1.5, 210 * Math.sin(Math.min(1, v * 1.16) * 1.5) - 34 * over * over, 0];
  };
  const parts = [souled(stem(arch, 6.5, 2.4, 5, 10), 0)];
  [1, 0.83, 0.68].forEach((v, i) => {
    const [x, y] = arch(v);
    const big = 1 - i * 0.16;
    parts.push(
      souled(
        skin(12, 5, (u, w) => {
          const angle = u * TAU;
          const lobe = Math.cos(angle * 6);
          const r = open
            ? 4 + 19 * w ** 0.55 + 15 * w ** 5 * (1 + 0.28 * lobe)
            : 2 + 15 * Math.sin(Math.PI * w ** 0.75) * (1 + 0.06 * lobe);
          return [
            x + Math.cos(angle) * r * big,
            y - 3 - (open ? 44 + 3 * lobe * w : 40) * w * big,
            Math.sin(angle) * r * big,
          ];
        }),
        1,
      ),
      souled(ball(5.5 * big, [x, y - (open ? 46 : 26) * big, 0], [1, 1.5, 1], 5), 2),
    );
  });
  return parts;
});

const pads = twice((open) =>
  [0, 1, 2].flatMap((i) => {
    const angle = i * 2.2 + 0.4;
    const far = [17, 25, 21][i]! * (open ? 1 : 0.55);
    const high = [21, 13, 17][i]! * (open ? 1 : 0.8);
    const [cx, cz] = [Math.cos(angle) * far, Math.sin(angle) * far];
    const wide = [19, 15, 17][i]!;
    return [
      souled(
        skin(14, 2, (u, v) => {
          const at = u * TAU;
          const lobe = Math.cos(at * 7);
          const r = open
            ? wide * v * (0.96 + 0.06 * lobe)
            : 6.5 * Math.sin(Math.PI * (0.1 + 0.62 * v)) * (1 + 0.05 * lobe);
          const y = open ? high + 3.5 * v * v - 1.2 * v * (1 - lobe) : high + 14 * (v - 0.4);
          return [cx + Math.cos(at) * r, y, cz + Math.sin(at) * r];
        }),
        0,
      ),
    ];
  }),
);

const lilies = twice((open) => {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const angle = side * 0.9;
    const [cx, cz] = [Math.cos(angle) * side, Math.sin(angle) * side];
    parts.push(
      souled(
        skin(2, 4, (u, v) => {
          const s = u * 2 - 1;
          const half = (open ? 7.5 : 3) * Math.sin(Math.PI * (0.08 + 0.9 * v)) ** 0.8 * s;
          const out = open ? 2 + 21 * v * v + 4 * v : 2 + 3 * v;
          const y = (open ? 33 : 17) * (v - (open ? 0.22 : 0) * v ** 3) + Math.abs(s) * (open ? 2.6 : 1);
          return [cx * out - cz * half, y, cz * out + cx * half];
        }),
        0,
      ),
    );
  }
  const spray = (v: number): readonly [number, number, number] => [
    4 + 20 * v * v,
    (open ? 40 : 14) * Math.sin(v * 1.9),
    0,
  ];
  parts.push(souled(stem(spray, 1.1, 0.7, 3, 3), 0));
  for (const v of [0.6, 0.8, 1]) {
    const [x, y] = spray(v);
    parts.push(souled(ball(open ? 4.6 : 2, [x, y - (open ? 5 : 1), 0], [1, 1.15, 1], 4), 1));
  }
  return parts;
});

const VERTEX = `${PAINT_GLSL}
attribute vec3 aOpen;
attribute vec3 aOpenNormal;
attribute float aSoul;
attribute vec2 iFeel;
uniform float uTime;
uniform vec3 uTop;
varying float vSoul;
varying float vWake;
varying float vHigh;
float wakeOf() {
  /* Not all at once, and with a little spring. */
  float late = fract(sin(dot(iFeel, vec2(12.9, 78.2))) * 437.5) * .3;
  return smoothstep(.12 + late, .62 + late, paintAt(iFeel));
}`;
const NORMAL = `
  vWake = wakeOf();
  objectNormal = normalize(mix(objectNormal, aOpenNormal, vWake) + 1e-4);`;
const PLACE = `
  float wake_ = wakeOf();
  float spring_ = wake_ + .16 * sin(wake_ * 3.14159);
  transformed = mix(position, aOpen, spring_);
  vec3 foot_ = instanceMatrix[3].xyz;
  float tall_ = length(instanceMatrix[1].xyz);
  /* Whatever stands between you and the camera bows down until you have gone by. */
  vec2 past_ = foot_.xz - uTop.xz;
  float bows_ = (1. - smoothstep(110. * tall_, 110. * tall_ + 90., abs(past_.x)))
    * smoothstep(-30., 30., past_.y) * (1. - smoothstep(330. * tall_, 330. * tall_ + 140., past_.y));
  transformed.y -= max(transformed.y - 40., 0.) * .74 * bows_;
  vSoul = aSoul;
  vHigh = transformed.y;
  vec3 root = instanceMatrix[3].xyz;
  float size_ = length(instanceMatrix[1].xyz);
  float up_ = transformed.y * size_;
  /* The air of the garden goes through it in slow waves. */
  float gust = sin(uTime * 1.1 + root.x * .006 - root.z * .004) + .4 * sin(uTime * 2.3 + root.z * .013);
  vec2 lean = vec2(gust, .5 * gust) * up_ * up_ / (up_ + 90.) * .035;
  vec2 fromTop = root.xz - uTop.xz;
  float near_ = length(fromTop);
  lean += fromTop / max(near_, 1.) * (1. - smoothstep(26., 125., near_)) * min(up_, 40.) * .55 * uTop.y;
  /* Leaning is the same way for all, whichever way each of them is turned. */
  transformed.xz += (transpose(mat3(instanceMatrix)) * vec3(lean.x, 0., lean.y)).xz / (size_ * size_);`;

export class Growths implements Part {
  private readonly top = { value: new THREE.Vector3() };

  constructor(scene: THREE.Scene, paint: PaintTexture, world: World) {
    const uniforms = { ...paint.uniforms, uTime: TIME, uTop: this.top };
    const glaze = awake('#ffffff');
    glaze.side = THREE.DoubleSide;
    glaze.roughness = 0.3;
    const material = patchShader(glaze, {
      name: 'garden-growth',
      uniforms,
      vertex: { after: { common: VERTEX, beginnormal_vertex: NORMAL, begin_vertex: PLACE } },
      fragment: {
        after: {
          common: 'varying float vSoul; varying float vWake; varying float vHigh;',
          color_fragment: `
  vec3 own = diffuseColor.rgb;
  vec3 leaf = mix(vec3(.02, .22, .1), vec3(.16, .56, .16), smoothstep(-10., 60., vHigh));
  vec3 lively = vSoul < .5 ? leaf : vSoul < 1.5 ? own : vec3(1., .86, .42);
  /* Asleep it is all one pale jade, a little deeper in the folds. */
  vec3 pale = mix(vec3(.62, .85, .74), vec3(.7, .88, .8), smoothstep(0., 90., vHigh));
  diffuseColor.rgb = mix(pale, lively, vWake);`,
          lights_fragment_end: `
  /* Morning light comes through a leaf. */
  reflectedLight.indirectDiffuse += diffuseColor.rgb * .2;`,
        },
      },
    });
    const depth = patchShader(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), {
      name: 'garden-growth-depth',
      uniforms,
      vertex: { after: { common: VERTEX, begin_vertex: PLACE } },
    });
    const { cups } = toysOf(world);
    const isFree = (x: number, y: number, room: number): boolean =>
      cups.every((cup) => Math.hypot(cup.x - x, cup.y - y) > 80 + room) &&
      world.stalks.every((stalk) => Math.hypot(stalk.x - x, stalk.y - y) > 40 + room);
    const plant = (
      seed: number,
      count: number,
      from: number,
      to: number,
      sizes: readonly [number, number],
      isTall: number,
      apart: number,
    ): Sprout[] => {
      const random = seededRandom(seed);
      const all: Sprout[] = [];
      for (let tries = 0; all.length < count && tries < count * 60; tries++) {
        const x = BOUNDS.x0 - 200 + random() * (BOUNDS.x1 - BOUNDS.x0 + 400);
        const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0 + 300);
        const out = outside(x, y);
        if (out < from || out > to || isDish(x, y) || !isFree(x, y, isTall ? 40 : 0)) continue;
        if (GROOVES.some((g) => Math.abs(Math.hypot(x - g.x, y - g.y) - g.r) < GROOVE_HALF + 8)) continue;
        if (Math.hypot(x, y) < 700) continue;
        // Nothing in front of the title.
        if (!isTall && Math.hypot(x - LAND_HERE.overlook.x, y - LAND_HERE.overlook.y) < 330) continue;
        // In drifts, not evenly.
        const drift =
          0.5 + 0.3 * Math.sin(x * 0.0061 + Math.cos(y * 0.005) * 2) + 0.24 * Math.cos(y * 0.0072);
        if (random() > drift) continue;
        const size = sizes[0] + random() ** 1.4 * (sizes[1] - sizes[0]);
        if (isTall) {
          // It must not hide the floor behind it.
          let hides = false;
          for (let k = 40; k < isTall * size * 1.8 + 60; k += 45)
            for (const side of [-70, 0, 70]) hides ||= outside(x + side * size, y - k) < 12;
          if (hides) continue;
        }
        if (apart && all.some((it) => Math.hypot(it.x - x, it.y - y) < apart * (it.size + size) * 0.5))
          continue;
        // It wakes with the nearest floor.
        let [feelX, feelY] = [x, y];
        for (let k = 0; k < 14 && outside(feelX, feelY) > -30; k++) {
          const nx = outside(feelX + 1, feelY) - outside(feelX - 1, feelY);
          const ny = outside(feelX, feelY + 1) - outside(feelX, feelY - 1);
          const long = Math.hypot(nx, ny) || 1;
          [feelX, feelY] = [feelX - (nx / long) * 30, feelY - (ny / long) * 30];
        }
        const color = tintColor(x, y).offsetHSL(random() * 0.05 - 0.025, 0.05, random() * 0.1 - 0.02);
        all.push({ x, y, size, turn: random() * TAU, color, feelX, feelY });
      }
      return all;
    };
    const grow = ({ folded, open }: Growth, sprouts: readonly Sprout[], casts: boolean): void => {
      const geometry = folded;
      geometry.setAttribute('aOpen', open.getAttribute('position'));
      geometry.setAttribute('aOpenNormal', open.getAttribute('normal'));
      const bands = new Map<number, Sprout[]>();
      for (const sprout of sprouts) {
        const band = Math.floor(sprout.y / 600);
        bands.set(band, [...(bands.get(band) ?? []), sprout]);
      }
      const place = new THREE.Matrix4();
      const scale = new THREE.Vector3();
      for (const band of bands.values()) {
        const own = geometry.clone();
        own.setAttribute(
          'iFeel',
          new THREE.InstancedBufferAttribute(
            new Float32Array(band.flatMap(({ feelX, feelY }) => [feelX, feelY])),
            2,
          ),
        );
        const mesh = new THREE.InstancedMesh(own, material, band.length);
        band.forEach(({ x, y, size, turn, color }, i) => {
          place
            .makeRotationY(turn)
            .scale(scale.setScalar(size))
            .setPosition(x, heightAt(x, y) - 3, y);
          mesh.setMatrixAt(i, place);
          mesh.setColorAt(i, color);
        });
        // Folded it is much smaller than open.
        mesh.userData.reach = 200;
        mesh.castShadow = casts;
        mesh.receiveShadow = true;
        mesh.customDepthMaterial = depth;
        scene.add(mesh);
      }
    };
    grow(umbrella, plant(31, 170, 52, 420, [0.7, 1.75], 200, 170), true);
    grow(bells, plant(47, 190, 46, 330, [0.62, 1.35], 190, 120), true);
    grow(pads, plant(59, 760, -46, 300, [0.7, 1.5], 0, 0), false);
    grow(lilies, plant(83, 2000, -330, 210, [0.62, 1.1], 0, 0), false);
  }

  update({ world: { top } }: Frame): void {
    this.top.value.set(top.x, clamp(1 - top.lift / 60, 0, 1), top.y);
  }
}
