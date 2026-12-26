// The colour coming home: a breaker of wet glaze in all five colours that runs out from the creature over the whole land,
// up its hills and down again. Beads leap before it, and the thieves it meets go up on its crest like corks.
import * as THREE from 'three';
import { TAU, clamp } from '../../math/index.ts';
import type { Foe } from '../../white/model/index.ts';
import { BOUNDS, TINTS, heightAt } from '../../white/model/index.ts';
import type { Frame, Part } from '../../white/view/index.ts';
import { INK, TINT_COLORS, awake } from '../../white/view/index.ts';

/** The same pace as the paint: seconds for all of the land, and how far past its end. */
const FLOOD = 5;
const PAST = 420;
const ROUND = 260;
const BEADS = 150;
const BLOWN = 24;

/** Its outline, from the back over the crest and under the lip, and what colour goes where. */
const OUTLINE: readonly (readonly [number, number, string])[] = [
  [-330, 0, TINT_COLORS.violet],
  [-262, 26, TINT_COLORS.violet],
  [-196, 58, TINT_COLORS.blue],
  [-138, 92, TINT_COLORS.blue],
  [-88, 124, TINT_COLORS.green],
  [-44, 148, TINT_COLORS.green],
  [-6, 160, TINT_COLORS.gold],
  [28, 158, '#fff1c9'],
  [54, 140, '#fff8ec'],
  [62, 116, '#fff1c9'],
  [48, 94, TINT_COLORS.gold],
  [30, 66, '#ff6212'],
  [28, 36, TINT_COLORS.red],
  [50, 10, TINT_COLORS.red],
  [84, -6, '#fff1c9'],
];
const ACROSS = OUTLINE.length;

/** How far it has come, when the creature has been free for so long. */
export const reachOf = (since: number): number => (since / FLOOD) * (BOUNDS.y1 + PAST);

interface Blown {
  since: number;
  x: number;
  y: number;
  way: number;
  size: number;
  tint: number;
}

export class Wave implements Part {
  private readonly water: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly beads: THREE.InstancedMesh;
  private readonly bottles: THREE.InstancedMesh;
  private readonly corks: THREE.InstancedMesh;
  private readonly blown: Blown[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly spot = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly tumble = new THREE.Euler();
  private readonly size = new THREE.Vector3();
  /** Drawn once out of sight, so that nothing has to be made at the great moment. */
  private isNew = true;

  constructor(scene: THREE.Scene) {
    const geometry = new THREE.BufferGeometry();
    const count = (ROUND + 1) * ACROSS;
    const colours = new Float32Array(count * 3);
    const colour = new THREE.Color();
    for (let i = 0; i < count; i++) colour.set(OUTLINE[i % ACROSS]![2]).toArray(colours, i * 3);
    const index: number[] = [];
    for (let i = 0; i < ROUND; i++)
      for (let k = 0; k < ACROSS - 1; k++) {
        const a = i * ACROSS + k;
        index.push(a, a + 1, a + ACROSS, a + 1, a + ACROSS + 1, a + ACROSS);
      }
    for (const name of ['position', 'normal'])
      geometry.setAttribute(
        name,
        new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage),
      );
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geometry.setIndex(index);
    const wet = awake('#ffffff');
    Object.assign(wet, { vertexColors: true, side: THREE.DoubleSide, roughness: 0.12, normalMap: null });
    wet.emissive.set('#ffffff');
    // It carries its own light: every colour shines out of itself a little.
    wet.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance = vColor.rgb * vColor.rgb * .5;',
      );
    };
    wet.customProgramCacheKey = () => 'story-wave';
    this.water = new THREE.Mesh(geometry, wet);
    this.beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), awake('#ffffff'), BEADS);
    for (let i = 0; i < BEADS; i++)
      this.beads.setColorAt(i, colour.set(i % 7 ? TINT_COLORS[TINTS[i % 5]!] : '#fff8ec'));
    this.bottles = new THREE.InstancedMesh(bottle(), awake('#ffffff'), BLOWN);
    this.bottles.material = Object.assign(awake('#ffffff'), { vertexColors: true });
    const dry = Object.assign(awake('#eba55c'), { normalMap: null, roughness: 0.9, clearcoat: 0 });
    this.corks = new THREE.InstancedMesh(new THREE.CylinderGeometry(9.5, 7, 17, 16), dry, BLOWN);
    for (const mesh of [this.water, this.beads, this.bottles, this.corks]) {
      mesh.frustumCulled = false;
      mesh.castShadow = mesh !== this.water;
      scene.add(mesh);
    }
  }

  /** The thieves it has reached, which nobody needs to draw any more. */
  takes({ x, y }: Foe, since: number): boolean {
    return Math.hypot(x, y) < reachOf(since) + 30;
  }

  /** Up with this one. */
  blow({ x, y, full }: Foe): void {
    if (this.blown.length >= BLOWN) this.blown.shift();
    const way = Math.atan2(y, x);
    this.blown.push({ since: 0, x, y, way, size: 1 + full * 0.2, tint: Math.abs(Math.round(x + y)) % 5 });
  }

  update({ world, dt, time, calm }: Frame): void {
    const { boss } = world;
    const isFree = boss.mood === 'freed';
    const r = isFree ? reachOf(boss.since) + 40 : 0;
    const isOn = r > 60 && boss.since < FLOOD + 0.4;
    this.water.visible = this.beads.visible = isOn || this.isNew;
    if (isOn) this.roll(r, time, calm ? 0.6 : 1);
    this.fly(dt);
    this.bottles.visible = this.corks.visible = this.blown.length > 0 || this.isNew;
    if (this.isNew && !isOn) this.beads.count = 0;
    this.isNew = false;
  }

  private roll(r: number, time: number, high: number): void {
    const place = this.water.geometry.getAttribute('position') as THREE.BufferAttribute;
    const normal = this.water.geometry.getAttribute('normal') as THREE.BufferAttribute;
    // Far out, only what crosses the land is worth the trouble.
    const wide = Math.max(-BOUNDS.x0, BOUNDS.x1) + 700;
    const half = r < wide ? Math.PI : Math.max(0.12, Math.asin(Math.min(1, wide / r)));
    const grown = clamp(r / 520, 0.12, 1) * high;
    for (let i = 0; i <= ROUND; i++) {
      const angle = Math.PI / 2 + (i / ROUND - 0.5) * 2 * half;
      // A living crest: it swells and hangs back, never the same twice along its length.
      const swell = 1 + 0.2 * Math.sin(angle * 9 + time * 3) + 0.12 * Math.sin(angle * 23 - time * 5);
      const lag = 34 * Math.sin(angle * 6 - time * 2.4) + 16 * Math.sin(angle * 17 + time * 4);
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const ground = heightAt(cos * r, sin * r);
      const behind = heightAt(cos * (r - 200), sin * (r - 200));
      for (let k = 0; k < ACROSS; k++) {
        const [out, up] = OUTLINE[k]!;
        const far = Math.max(0, r + lag + out * grown);
        const low = ground + (behind - ground) * clamp(-out / 200, 0, 1.4);
        place.setXYZ(i * ACROSS + k, cos * far, low + up * grown * swell - 3, sin * far);
        const [before, after] = [OUTLINE[Math.max(0, k - 1)]!, OUTLINE[Math.min(ACROSS - 1, k + 1)]!];
        const [dx, dy] = [after[0] - before[0], after[1] - before[1]];
        const long = Math.hypot(dx, dy) || 1;
        normal.setXYZ(i * ACROSS + k, (-dy / long) * cos, dx / long, (-dy / long) * sin);
      }
    }
    place.needsUpdate = normal.needsUpdate = true;
    for (let i = 0; i < BEADS; i++) {
      const t = (time * (1.1 + 0.5 * ((i * 0.37) % 1)) + i * 0.618) % 1;
      const angle = Math.PI / 2 + (((i * 0.61803) % 1) - 0.5) * 2 * half;
      const far = r + 40 + 190 * t * grown;
      const [x, y] = [Math.cos(angle) * far, Math.sin(angle) * far];
      const size = (7 + 15 * ((i * 0.53) % 1) ** 2) * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.1));
      this.matrix.makeScale(size, size * 1.15, size);
      this.matrix.setPosition(x, heightAt(x, y) + (120 + 300 * t * (1 - t) - 110 * t) * grown, y);
      this.beads.setMatrixAt(i, this.matrix);
    }
    this.beads.count = BEADS;
    this.beads.instanceMatrix.needsUpdate = true;
  }

  /** Up, over and over, and down again as the harmless little bottles they are. */
  private fly(dt: number): void {
    for (const each of this.blown) each.since += dt;
    while (this.blown[0] && this.blown[0].since > 2.2) this.blown.shift();
    this.blown.forEach(({ since: t, x, y, way, size, tint }, i) => {
      const far = 520 * t - 60 * t * t;
      const [px, py] = [x + Math.cos(way) * far, y + Math.sin(way) * far];
      const high = heightAt(px, py) + 40 + Math.max(0, 900 * t - 620 * t * t);
      const small = size * (1 - 0.35 * Math.min(1, t)) * (1 - clamp((t - 1.7) / 0.5, 0, 1) ** 2);
      this.tumble.set(t * 6 * Math.sin(way), t * 3, -t * 6 * Math.cos(way));
      this.turn.setFromEuler(this.tumble);
      this.matrix.compose(this.spot.set(px, high, py), this.turn, this.size.setScalar(small));
      this.bottles.setMatrixAt(i, this.matrix);
      this.bottles.setColorAt(i, WHITE.set(TINT_COLORS[TINTS[tint]!]).lerp(CREAM, 0.72));
      // The cork goes its own way.
      this.spot.set(px + 60 * t, high + 60 + 260 * t - 120 * t * t, py - 40 * t);
      this.matrix.compose(this.spot, this.turn, this.size.setScalar(small));
      this.corks.setMatrixAt(i, this.matrix);
    });
    this.bottles.count = this.corks.count = this.blown.length;
    this.bottles.instanceMatrix.needsUpdate = this.corks.instanceMatrix.needsUpdate = true;
    if (this.bottles.instanceColor) this.bottles.instanceColor.needsUpdate = true;
  }
}
const WHITE = new THREE.Color();
const CREAM = new THREE.Color('#fff8ec');

/** A little bottle with two round astonished eyes. */
export function bottle(): THREE.BufferGeometry {
  const body = new THREE.LatheGeometry(
    [
      [0.1, -24],
      [16, -22],
      [27, -8],
      [28, 6],
      [21, 16],
      [12, 21],
      [10, 27],
      [0.1, 27],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    28,
  );
  const eye = (side: number, r: number, out: number): THREE.BufferGeometry =>
    new THREE.SphereGeometry(r, 14, 10).translate(side * 10, 4, 22 + out);
  return joined([
    [body, '#ffffff'],
    [eye(-1, 8, 0), '#fffaf0'],
    [eye(1, 8, 0), '#fffaf0'],
    [eye(-1, 4.4, 5), INK],
    [eye(1, 4.4, 5), INK],
  ]);
}

/** Several shapes as one, each in its own colour: one thing to draw. */
export function joined(
  parts: readonly (readonly [THREE.BufferGeometry, THREE.ColorRepresentation])[],
): THREE.BufferGeometry {
  const [at, normals, uvs, colours, index]: number[][] = [[], [], [], [], []];
  const colour = new THREE.Color();
  for (const [shape, paint] of parts) {
    const first = at!.length / 3;
    const count = shape.getAttribute('position').count;
    at!.push(...shape.getAttribute('position').array);
    normals!.push(...shape.getAttribute('normal').array);
    uvs!.push(...(shape.getAttribute('uv')?.array ?? new Float32Array(count * 2)));
    colour.set(paint);
    for (let i = 0; i < count; i++) colours!.push(colour.r, colour.g, colour.b);
    if (shape.index) for (const i of shape.index.array) index!.push(first + i);
    else for (let i = 0; i < count; i++) index!.push(first + i);
    shape.dispose();
  }
  const all = new THREE.BufferGeometry();
  all.setAttribute('position', new THREE.Float32BufferAttribute(at!, 3));
  all.setAttribute('normal', new THREE.Float32BufferAttribute(normals!, 3));
  all.setAttribute('uv', new THREE.Float32BufferAttribute(uvs!, 2));
  all.setAttribute('color', new THREE.Float32BufferAttribute(colours!, 3));
  all.setIndex(index!);
  return all;
}
export const round = (n: number, of: number, r: number): [number, number] => [
  Math.cos((n / of) * TAU) * r,
  Math.sin((n / of) * TAU) * r,
];
