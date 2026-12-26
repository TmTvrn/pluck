// What grows: instanced lush springy stems, dense grass tufts, and poppies/blossoms that wake and bend away as you pass.
import * as THREE from 'three';
import { clamp, seededRandom } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import type { World } from '../model/index.ts';
import { BOUNDS, GROOVES, GROOVE_HALF, LAKE, TINTS, heightAt, outside, tintAt } from '../model/index.ts';
import type { PaintTexture } from './ground.ts';
import { PAINT_GLSL } from './ground.ts';
import { PORCELAIN, TIME, TINT_COLORS, TINT_VIAS, awake, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

const TUFTS = 6500;
const BLOSSOMS = 2250;
const STEM_SEGMENTS = 6;
const STEM_HEIGHT = 130;

/** So much and no more, wherever it can grow: for a small place. */
export interface Sown {
  tufts: number;
  blossoms: number;
}

export class Plants implements Part {
  private readonly stemSegments: THREE.InstancedMesh;
  private readonly stemBuds: THREE.InstancedMesh;
  /** Leaves on the stem and the green cup that holds the bud. */
  private readonly stemLeaves: THREE.InstancedMesh;
  private readonly stemTints: THREE.Color[];
  private readonly topPos = { value: new THREE.Vector2() };
  private readonly blank = new THREE.Color(PORCELAIN);
  private readonly tempColor = new THREE.Color();
  private readonly matrix = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly euler = new THREE.Euler();

  /** `hasMeadow` false: only the springy stalks. The land grows its own grass and flowers. Or where nothing can grow. */
  constructor(
    scene: THREE.Scene,
    paint: PaintTexture,
    world: World,
    hasMeadow: boolean | ((x: number, y: number) => boolean) = true,
    sown?: Sown,
  ) {
    const canGrow = typeof hasMeadow === 'function' ? hasMeadow : () => true;
    if (hasMeadow)
      scene.add(
        buildTufts(paint, this.topPos, canGrow, sown),
        buildBlossoms(paint, this.topPos, canGrow, sown),
      );

    // Instance all springy stem segments (1 InstancedMesh) and all buds (1 InstancedMesh) -> 2 meshes total instead of 84!
    const count = Math.max(1, world.stalks.length);
    const segGeo = new THREE.CapsuleGeometry(10.5, STEM_HEIGHT / STEM_SEGMENTS, 3, 9);
    segGeo.translate(0, STEM_HEIGHT / (STEM_SEGMENTS * 2), 0);
    this.stemSegments = new THREE.InstancedMesh(segGeo, porcelain('#ffffff'), count * STEM_SEGMENTS);
    this.stemSegments.castShadow = true;
    this.stemSegments.receiveShadow = true;
    this.stemSegments.frustumCulled = false;

    this.stemLeaves = new THREE.InstancedMesh(leafGeometry(), awake('#ffffff'), count * LEAVES);
    this.stemLeaves.castShadow = this.stemLeaves.receiveShadow = true;
    this.stemLeaves.frustumCulled = false;

    const budGeo = budGeometry();
    this.stemBuds = new THREE.InstancedMesh(budGeo, awake('#ffffff'), count);
    this.stemBuds.castShadow = true;
    this.stemBuds.receiveShadow = true;
    this.stemBuds.frustumCulled = false;

    this.stemTints = world.stalks.map(({ x, y }) => tintColor(x, y));
    scene.add(this.stemSegments, this.stemBuds, this.stemLeaves);
  }

  /** Sets one leaf on the stem that `matrix` has climbed to, turned by `euler`. */
  private leaf(index: number, up: number, size: number, isAwake: number): void {
    this.quat.setFromEuler(this.euler.reorder('YXZ'));
    this.local
      .compose(this.pos.set(0, up, 0), this.quat, this.scale.setScalar(size))
      .premultiply(this.matrix);
    this.euler.order = 'XYZ';
    this.stemLeaves.setMatrixAt(index, this.local);
    this.stemLeaves.setColorAt(index, this.tempColor.copy(this.blank).lerp(LEAF, isAwake));
  }

  update({ world, time }: Frame): void {
    this.topPos.value.set(world.top.x, world.top.y);

    const segLen = STEM_HEIGHT / STEM_SEGMENTS;
    let segIdx = 0;

    world.stalks.forEach((stalk, i) => {
      const column = clamp(Math.floor((stalk.x - BOUNDS.x0) / world.paint.cell), 0, world.paint.columns - 1);
      const row = clamp(Math.floor((stalk.y - BOUNDS.y0) / world.paint.cell), 0, world.paint.rows - 1);
      const isAwake = world.paint.amount[row * world.paint.columns + column]!;
      const bendMag = Math.hypot(stalk.bendX, stalk.bendY);
      const charge = clamp(bendMag / 130, 0, 1);

      const swayX = stalk.bendX / 290 + 0.014 * Math.sin(time * 1.4 + i);
      const swayY = stalk.bendY / 290 + 0.014 * Math.cos(time * 1.15 + i * 2);

      // Accumulate joint chain transform from the stem base up to the bud.
      this.matrix.makeTranslation(stalk.x, heightAt(stalk.x, stalk.y) - 2, stalk.y);
      const tint = this.stemTints[i]!;

      for (let j = 0; j < STEM_SEGMENTS; j++) {
        if (j > 0) {
          this.local.makeTranslation(0, segLen, 0);
          this.matrix.multiply(this.local);
        }
        this.euler.set(swayY, 0, -swayX);
        this.quat.setFromEuler(this.euler);
        this.local.makeRotationFromQuaternion(this.quat);
        this.matrix.multiply(this.local);

        // Two leaves low on the stem, on opposite sides, that lift as it bends.
        if (j === 1 || j === 2) {
          const size = (j === 1 ? 1 : 0.76) * (0.72 + 0.28 * isAwake);
          this.euler.set(0, i * 1.9 + j * Math.PI, 0.1 - charge * 0.5 + 0.05 * Math.sin(time * 1.8 + i + j));
          this.leaf(i * LEAVES + j - 1, 6, size, isAwake);
        }

        const taper = 1.05 - j * 0.1;
        const taut = 1 + charge * 0.08;
        this.scale.set(taper / Math.sqrt(taut), taut, taper / Math.sqrt(taut));
        this.local.compose(this.pos.set(0, 0, 0), new THREE.Quaternion(), this.scale);
        this.local.premultiply(this.matrix);
        this.stemSegments.setMatrixAt(segIdx, this.local);

        // Stem blushes slightly with its colour as it wakes and loads energy.
        this.tempColor
          .copy(this.blank)
          .lerp(LEAF, isAwake * (0.62 - 0.2 * (j / STEM_SEGMENTS)))
          .lerp(tint, charge * 0.4);
        this.stemSegments.setColorAt(segIdx, this.tempColor);
        segIdx++;
      }

      // Lush glossy bud swells with awakening and puffs taut when loaded to fling.
      this.local.makeTranslation(0, segLen + 14, 0);
      this.matrix.multiply(this.local);
      for (let k = 0; k < 5; k++) {
        this.euler.set(0, i + (k / 5) * Math.PI * 2, 0.62 - 0.34 * isAwake + 0.2 * charge);
        this.leaf(i * LEAVES + 2 + k, -17, 0.52, isAwake);
      }
      const budScale = (0.82 + 0.44 * isAwake) * (1 + 0.22 * charge);
      this.local.makeScale(budScale, budScale * (1 - 0.1 * charge), budScale);
      this.matrix.multiply(this.local);
      this.stemBuds.setMatrixAt(i, this.matrix);

      this.tempColor.copy(this.blank).lerp(tint, clamp(isAwake + charge * 0.4, 0, 1));
      this.stemBuds.setColorAt(i, this.tempColor);
    });

    this.stemSegments.count = segIdx;
    this.stemBuds.count = world.stalks.length;
    this.stemLeaves.instanceMatrix.needsUpdate = true;
    if (this.stemLeaves.instanceColor) this.stemLeaves.instanceColor.needsUpdate = true;
    this.stemSegments.instanceMatrix.needsUpdate = true;
    this.stemBuds.instanceMatrix.needsUpdate = true;
    if (this.stemSegments.instanceColor) this.stemSegments.instanceColor.needsUpdate = true;
    if (this.stemBuds.instanceColor) this.stemBuds.instanceColor.needsUpdate = true;
  }
}

/** Two on the stem, five round the bud. */
const LEAVES = 7;
const LEAF = new THREE.Color('#2bbf5e');

/** A fat pointed bud: six petals wound round each other. */
function budGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(22, 30, 12);
  const place = geometry.getAttribute('position');
  for (let i = 0; i < place.count; i++) {
    const [x, y, z] = [place.getX(i), place.getY(i) / 22, place.getZ(i)];
    const around = Math.atan2(z, x) + y * 1.1;
    const seam = Math.abs((((((around / Math.PI) * 3) % 1) + 1) % 1) - 0.5) * 2;
    const wide = (1 - 0.13 * seam ** 5 * (1 - 0.5 * Math.abs(y))) * (1 - 0.18 * Math.max(0, y) ** 2);
    place.setXYZ(i, x * wide, 22 * y * 1.06 + Math.max(0, y) ** 6 * 9, z * wide);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A thick leaf along x, folded a little along its rib, that arches out and down. */
function leafGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, 9, 6);
  const place = geometry.getAttribute('position');
  for (let i = 0; i < place.count; i++) {
    const [x, y, z] = [place.getX(i), place.getY(i), place.getZ(i)];
    const far = (x + 1) / 2;
    const wide = 11 * (1.15 - 0.75 * far * far);
    place.setXYZ(i, far * 40, y * 2.6 + Math.abs(z) * 3.4 + 21 * Math.sin(far * 2.1) - 4 * far, z * wide);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function tintColor(x: number, y: number): THREE.Color {
  const at = tintAt(x, y);
  const low = Math.min(3, Math.floor(at));
  const share = (at - low) * 2;
  const via = new THREE.Color(TINT_VIAS[low]!);
  return share < 1
    ? new THREE.Color(TINT_COLORS[TINTS[low]!]).lerp(via, share)
    : via.lerp(new THREE.Color(TINT_COLORS[TINTS[low + 1]!]), share - 1);
}

/** Smooth organic drift density in 0..1 so grass, moss, and poppies gather in natural meadow drifts instead of uniform grids. */
function driftAt(x: number, y: number, freq: number, phase: number): number {
  const a = Math.sin(x * freq + Math.cos(y * freq * 0.8 + phase) * 1.6 + phase);
  const b = Math.cos(y * freq * 1.15 - Math.sin(x * freq * 0.7 - phase) * 1.4);
  return 0.5 + 0.28 * a + 0.22 * b;
}

/** Seven slim blades that rise from one root and arch outward, each a little trough: rounded normals, a fine soft tip. */
function tuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rows = [0, 0.38, 0.74];
  for (let blade = 0; blade < 6; blade++) {
    const angle = blade * 2.4 + 0.3;
    const height = [31, 24, 19, 27, 16, 21][blade]!;
    const lean = [7, 13, 15, 10, 16, 14][blade]!;
    const [cx, cz] = [Math.cos(angle), Math.sin(angle)];
    const first = positions.length / 3;
    const at = (t: number): readonly [number, number] => [
      1.5 + t * t * lean,
      height * (t - 0.16 * t * t * t),
    ];
    for (const t of rows) {
      const [out, up] = at(t);
      const half = 2.7 * (1 - t) ** 0.6 * (0.75 + 0.6 * t);
      for (const side of [-1, 1]) {
        positions.push(cx * out - cz * side * half, up, cz * out + cx * side * half);
        const tilt = 0.55;
        normals.push(cx * 0.25 - cz * side * tilt, 0.8, cz * 0.25 + cx * side * tilt);
        uvs.push((side + 1) / 2, t);
      }
    }
    const [out, up] = at(1);
    positions.push(cx * out, up, cz * out);
    normals.push(cx * 0.3, 0.9, cz * 0.3);
    uvs.push(0.5, 1);
    for (let i = 0; i < 4; i += 2)
      indices.push(first + i, first + i + 1, first + i + 2, first + i + 1, first + i + 3, first + i + 2);
    indices.push(first + 4, first + 5, first + 6);
  }
  return shape(positions, normals, uvs, indices);
}

function shape(
  positions: number[],
  normals: number[],
  uvs: number[],
  indices: number[],
): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

/** One thing that grows: where, and which colour. */
interface Sprout {
  place: THREE.Matrix4;
  color: THREE.Color;
}
/** The land is far longer than the picture. Cut into bands across it, only the near ones are drawn. */
const BAND = 1050;

function inBands(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  sprouts: readonly Sprout[],
): THREE.Group {
  const group = new THREE.Group();
  const bands = new Map<number, Sprout[]>();
  for (const sprout of sprouts) {
    const band = Math.floor(sprout.place.elements[14]! / BAND);
    if (!bands.has(band)) bands.set(band, []);
    bands.get(band)!.push(sprout);
  }
  for (const band of bands.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, band.length);
    band.forEach(({ place, color }, i) => {
      mesh.setMatrixAt(i, place);
      mesh.setColorAt(i, color);
    });
    mesh.computeBoundingSphere();
    // The wind and the top push them about.
    mesh.boundingSphere!.radius += 40;
    group.add(mesh);
  }
  return group;
}

/** Soft curved sunlit grass tufts nestled in low velvety moss cushions that wake in drifts and part around the spinning top. */
function buildTufts(
  paint: PaintTexture,
  uTopPos: { value: THREE.Vector2 },
  canGrow: (x: number, y: number) => boolean,
  sown?: Sown,
): THREE.Group {
  const random = seededRandom(5);
  const clump = tuftGeometry();
  const material = patchShader(
    new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, side: THREE.DoubleSide }),
    {
      name: 'white-tufts',
      uniforms: { ...paint.uniforms, uTime: TIME, uTopPos },
      vertex: {
        after: {
          common: `${PAINT_GLSL}\nuniform float uTime;\nuniform vec2 uTopPos;\nvarying float vBladeTip;\nvarying float vAcross; varying float vGrowth;`,
          begin_vertex: `
  vec3 root = instanceMatrix[3].xyz;
  float raw = paintAt(root.xz);
  float awake = max(root.z > 2700.0 ? 0.32 : 0.0, smoothstep(.18, .82, raw));
  float pop = 1.0 + sin(awake * 3.14159) * 0.2;
  transformed *= vec3(awake, awake * pop, awake);
  vBladeTip = uv.y;
  vAcross = uv.x; vGrowth=raw;
  float sway = uv.y * uv.y * 4.2;
  transformed.x += sway * sin(uTime * 1.9 + root.x * .013 + root.z * .009);
  transformed.z += sway * 0.5 * cos(uTime * 1.6 + root.z * .015);
  // Part and bend softly away as the spinning top zips past .
  vec2 fromTop = root.xz - uTopPos;
  float dist = length(fromTop);
  float push = (1.0 - smoothstep(26.0, 130.0, dist)) * uv.y;
  if (dist > 0.1) {
    vec2 away = fromTop / dist;
    transformed.x += away.x * push * 18.0;
    transformed.z += away.y * push * 18.0;
    transformed.y -= push * 5.0;
  }`,
        },
      },
      fragment: {
        after: {
          common: 'varying float vBladeTip;\nvarying float vAcross; varying float vGrowth;',
          color_fragment: `
  diffuseColor.rgb=mix(vec3(.93,.9,.86),diffuseColor.rgb,smoothstep(.05,.5,vGrowth));
  // Deep at the root, sunlit toward the tip, with a pale rib down the middle.
  vec3 lit = mix(diffuseColor.rgb * 1.25, vec3(1.0, 0.95, 0.55), 0.3);
  diffuseColor.rgb = mix(diffuseColor.rgb * 0.5, lit, smoothstep(0.05, 1.0, vBladeTip));
  diffuseColor.rgb *= 0.92 + 0.22 * (1.0 - smoothstep(0.0, 0.3, abs(vAcross - 0.5)));`,
          lights_fragment_end: `
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (0.12 + 0.22 * vBladeTip);`,
        },
      },
    },
  );
  const sprouts: Sprout[] = [];
  while (sprouts.length < (sown?.tufts ?? TUFTS)) {
    const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
    const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
    if (!canGrow(x, y)) continue;
    const out = outside(x, y);
    if (out > 340 || Math.hypot(x - LAKE.x, y - LAKE.y) < LAKE.r * 1.14) continue;
    if (GROOVES.some((g) => Math.abs(Math.hypot(x - g.x, y - g.y) - g.r) < GROOVE_HALF + 4)) continue;
    if (!sown && Math.hypot(x, y) < 430) continue;
    // Gather in organic meadow drifts so the play floor stays readable and joyful.
    if (random() > driftAt(x, y, 0.0048, 1.8) * 0.95 + 0.08) continue;
    const bankTall = out > 55 ? 1.2 : 0.72;
    const s = (0.55 + random() * 0.65) * bankTall;
    const place = new THREE.Matrix4().makeRotationY(random() * 6.28);
    place.scale(new THREE.Vector3(s, s * (0.85 + random() * 0.4), s));
    place.setPosition(x, heightAt(x, y) - 1, y);
    const color = tintColor(x, y).offsetHSL(random() * 0.04 - 0.02, 0.1, 0.02 + random() * 0.1);
    sprouts.push({ place, color });
  }
  return inBands(clump, material, sprouts);
}

/** Five broad cupped petals that overlap, crinkled at the rim, round a domed golden button (uv.x < 0). */
function poppyGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const base = 9;
  for (let petal = 0; petal < 5; petal++) {
    const angle = (petal / 5) * Math.PI * 2 + (petal % 2) * 0.1;
    const lift = (petal % 2) * 1.1;
    const first = positions.length / 3;
    for (let i = 0; i <= 2; i++)
      for (let j = 0; j <= 4; j++) {
        const [far, side] = [[0, 0.6, 1][i]!, j / 2 - 1];
        // The rim is a round arc, not a point.
        const reach = 1.2 + 13.4 * far * (1 - 0.2 * side * side * far);
        const turn = angle + side * 0.74 * (1 - 0.25 * far);
        const crinkle = far * far * Math.sin(j * 2.6 + petal) * 0.7;
        positions.push(
          Math.cos(turn) * reach,
          base + lift + 7.2 * far ** 1.6 + side * side * 1.6 * far + crinkle,
          Math.sin(turn) * reach,
        );
        const inward = 0.55 * far + 0.12;
        normals.push(-Math.cos(turn) * inward, 0.86, -Math.sin(turn) * inward);
        uvs.push(far, 1);
        if (!i || !j) continue;
        const c = first + i * 5 + j;
        indices.push(c - 6, c - 5, c - 1, c - 5, c, c - 1);
      }
  }
  const middle = positions.length / 3;
  positions.push(0, base + 4.4, 0);
  normals.push(0, 1, 0);
  uvs.push(-1, 0);
  for (let ring = 0; ring < 2; ring++)
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const wide = ring ? 3.7 : 2.4;
      positions.push(Math.cos(angle) * wide, base + (ring ? 1.4 : 3.7), Math.sin(angle) * wide);
      normals.push(Math.cos(angle) * (0.35 + ring * 0.4), 0.8, Math.sin(angle) * (0.35 + ring * 0.4));
      uvs.push(ring ? -0.45 : -0.9, 0);
      const [a, next] = [middle + 1 + i, middle + 1 + ((i + 1) % 8)];
      if (ring) indices.push(a, next, a + 8, next, next + 8, a + 8);
      else indices.push(middle, next, a);
    }
  return shape(positions, normals, uvs, indices);
}

/** Cupped 5-petal poppies blooming in lush organic drifts along the banks and meadow borders (from still-a). */
function buildBlossoms(
  paint: PaintTexture,
  uTopPos: { value: THREE.Vector2 },
  canGrow: (x: number, y: number) => boolean,
  sown?: Sown,
): THREE.Group {
  const random = seededRandom(23);
  const poppy = poppyGeometry();
  const baseMat = awake('#ffffff');
  baseMat.side = THREE.DoubleSide;
  baseMat.roughness = 0.26;
  const material = patchShader(baseMat, {
    name: 'white-blossoms',
    uniforms: { ...paint.uniforms, uTime: TIME, uTopPos },
    vertex: {
      after: {
        common: `${PAINT_GLSL}\nuniform float uTime;\nuniform vec2 uTopPos;\nvarying float vPetalUv; varying float vBloom;`,
        begin_vertex: `
  vec3 root = instanceMatrix[3].xyz;
  // Folded buds survive in the three new hollows, opening fully when the thief breaks.
  float awake = max(root.z > 2700.0 ? 0.38 : 0.0, smoothstep(.09, .65, paintAt(root.xz)));
  float pop = awake * (1.0 + sin(awake * 3.14159) * 0.3);
  transformed *= pop;
  vPetalUv = uv.x; vBloom=paintAt(root.xz);
  float sway = sin(uTime * 2.1 + root.x * .02 + root.z * .017) * 2.4 * (position.y / 16.0);
  transformed.x += sway;
  vec2 fromTop = root.xz - uTopPos;
  float dist = length(fromTop);
  float push = 1.0 - smoothstep(25.0, 110.0, dist);
  transformed *= smoothstep(38.0, 92.0, dist);
  if (dist > 0.1) {
    vec2 away = fromTop / dist;
    transformed.xz += away * push * 14.0;
  }`,
      },
    },
    fragment: {
      after: {
        common: 'varying float vPetalUv; varying float vBloom;',
        color_fragment: `
  diffuseColor.rgb=mix(vec3(.93,.9,.86),diffuseColor.rgb,smoothstep(.05,.5,vBloom));
  if (vPetalUv < 0.0) {
    // Golden-amber stamen button with a soft dark ring at the base of the petals.
    float eye = smoothstep(0.45, 0.95, -vPetalUv);
    diffuseColor.rgb = mix(vec3(0.22, 0.08, 0.14), vec3(1.0, 0.84, 0.22), eye);
  } else {
    // Silky luminous cupped poppy petals: rich base, sunlit translucent rim.
    vec3 rimCol = mix(diffuseColor.rgb * 1.28, vec3(1.0, 0.33, 0.11), 0.12);
    diffuseColor.rgb = mix(diffuseColor.rgb * 0.86, rimCol, smoothstep(0.15, 0.95, vPetalUv));
  }`,
        lights_fragment_end: `
  reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.3;`,
      },
    },
  });
  const sprouts: Sprout[] = [];
  const poppyPalette = ['#cc0026', '#fc4600', '#ef0031', '#ed0068', '#cc005d'];
  const many = sown?.blossoms ?? BLOSSOMS;
  while (sprouts.length < many) {
    const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
    const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
    if (!canGrow(x, y)) continue;
    const out = outside(x, y);
    // Cluster poppies in rich drifts along the banks and meadow borders, leaving play lanes open.
    // Reserve a third for little islands inside the pools so they open as soon as a thief bursts.
    const inPool = !sown && sprouts.length < many * 0.48;
    if (sown ? out > 60 : inPool ? out >= -25 || Math.hypot(x, y) < 820 : out < 15 || out > 315) continue;
    if (GROOVES.some((g) => Math.abs(Math.hypot(x - g.x, y - g.y) - g.r) < GROOVE_HALF + 20)) continue;
    if ((!sown && Math.hypot(x, y) < 460) || Math.hypot(x - LAKE.x, y - LAKE.y) < LAKE.r * 1.2) continue;
    const drift = driftAt(x, y, 0.0055, 3.4);
    if (!inPool && (drift < 0.56 || random() > (drift - 0.45) * 1.8)) continue;

    // Plant a small tight clump of 1-3 poppies together so they read as true floral drifts.
    const clumpSize = Math.min(many - sprouts.length, 1 + Math.floor(random() * 3));
    for (let k = 0; k < clumpSize; k++) {
      const px = x + (random() - 0.5) * 46;
      const py = y + (random() - 0.5) * 46;
      const s = inPool ? 0.58 + random() * 0.44 : 0.86 + random() * 0.82;
      const place = new THREE.Matrix4()
        .makeRotationY(random() * 6.28)
        .multiply(new THREE.Matrix4().makeRotationX((random() - 0.5) * 0.28))
        .scale(new THREE.Vector3(s, s, s));
      place.setPosition(px, heightAt(px, py) - 2, py);
      // Mix vibrant sunlit poppy hues with local country tint so flowers sing like still-a.
      const country = Math.round(tintAt(px, py));
      const hue = random() < 0.6 ? country : Math.floor(random() * poppyPalette.length);
      const petalCol = new THREE.Color(poppyPalette[hue]!);
      petalCol.offsetHSL(random() * 0.025 - 0.0125, 0, 0);
      sprouts.push({ place, color: petalCol });
    }
  }
  return inBands(poppy, material, sprouts);
}
