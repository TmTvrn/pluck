// What grows: instanced lush springy stems, dense grass tufts, and poppies/blossoms that wake and bend away as you pass.
import * as THREE from 'three';
import { clamp, seededRandom } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import type { World } from '../model/index.ts';
import { BOUNDS, GROOVES, GROOVE_HALF, LAKE, TINTS, heightAt, outside, tintAt } from '../model/index.ts';
import type { PaintTexture } from './ground.ts';
import { PAINT_GLSL } from './ground.ts';
import { PORCELAIN, TIME, TINT_COLORS, awake, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

const TUFTS = 6500;
const BLOSSOMS = 2250;
const STEM_SEGMENTS = 6;
const STEM_HEIGHT = 130;

export class Plants implements Part {
  private readonly stemSegments: THREE.InstancedMesh;
  private readonly stemBuds: THREE.InstancedMesh;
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

  constructor(scene: THREE.Scene, paint: PaintTexture, world: World) {
    scene.add(buildTufts(paint, this.topPos));
    scene.add(buildBlossoms(paint, this.topPos));

    // Instance all springy stem segments (1 InstancedMesh) and all buds (1 InstancedMesh) -> 2 meshes total instead of 84!
    const count = Math.max(1, world.stalks.length);
    const segGeo = new THREE.CapsuleGeometry(10.5, STEM_HEIGHT / STEM_SEGMENTS, 3, 9);
    segGeo.translate(0, STEM_HEIGHT / (STEM_SEGMENTS * 2), 0);
    this.stemSegments = new THREE.InstancedMesh(segGeo, porcelain('#ffffff'), count * STEM_SEGMENTS);
    this.stemSegments.castShadow = true;
    this.stemSegments.receiveShadow = true;
    this.stemSegments.frustumCulled = false;

    const budGeo = new THREE.SphereGeometry(23, 14, 10);
    this.stemBuds = new THREE.InstancedMesh(budGeo, awake('#ffffff'), count);
    this.stemBuds.castShadow = true;
    this.stemBuds.receiveShadow = true;
    this.stemBuds.frustumCulled = false;

    this.stemTints = world.stalks.map(({ x, y }) => tintColor(x, y));
    scene.add(this.stemSegments, this.stemBuds);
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

        const taper = 1.2 - j * 0.12;
        const taut = 1 + charge * 0.08;
        this.scale.set(taper / Math.sqrt(taut), taut, taper / Math.sqrt(taut));
        this.local.compose(this.pos.set(0, 0, 0), new THREE.Quaternion(), this.scale);
        this.local.premultiply(this.matrix);
        this.stemSegments.setMatrixAt(segIdx, this.local);

        // Stem blushes slightly with its colour as it wakes and loads energy.
        this.tempColor
          .copy(this.blank)
          .lerp(tint, isAwake * (0.18 + 0.25 * (j / STEM_SEGMENTS) + 0.25 * charge));
        this.stemSegments.setColorAt(segIdx, this.tempColor);
        segIdx++;
      }

      // Lush glossy bud swells with awakening and puffs taut when loaded to fling.
      this.local.makeTranslation(0, segLen + 14, 0);
      this.matrix.multiply(this.local);
      const budScale = (0.82 + 0.44 * isAwake) * (1 + 0.22 * charge);
      this.local.makeScale(budScale, budScale * (1 - 0.1 * charge), budScale);
      this.matrix.multiply(this.local);
      this.stemBuds.setMatrixAt(i, this.matrix);

      this.tempColor.copy(this.blank).lerp(tint, clamp(isAwake + charge * 0.4, 0, 1));
      this.stemBuds.setColorAt(i, this.tempColor);
    });

    this.stemSegments.count = segIdx;
    this.stemBuds.count = world.stalks.length;
    this.stemSegments.instanceMatrix.needsUpdate = true;
    this.stemBuds.instanceMatrix.needsUpdate = true;
    if (this.stemSegments.instanceColor) this.stemSegments.instanceColor.needsUpdate = true;
    if (this.stemBuds.instanceColor) this.stemBuds.instanceColor.needsUpdate = true;
  }
}

export function tintColor(x: number, y: number): THREE.Color {
  const at = tintAt(x, y);
  const low = Math.min(3, Math.floor(at));
  return new THREE.Color(TINT_COLORS[TINTS[low]!]).lerp(
    new THREE.Color(TINT_COLORS[TINTS[low + 1]!]),
    at - low,
  );
}

/** Smooth organic drift density in 0..1 so grass, moss, and poppies gather in natural meadow drifts instead of uniform grids. */
function driftAt(x: number, y: number, freq: number, phase: number): number {
  const a = Math.sin(x * freq + Math.cos(y * freq * 0.8 + phase) * 1.6 + phase);
  const b = Math.cos(y * freq * 1.15 - Math.sin(x * freq * 0.7 - phase) * 1.4);
  return 0.5 + 0.28 * a + 0.22 * b;
}

/** Low velvety moss cushion (6 tris, uv.x < 0) plus three soft outward-arching grass blades (15 tris) = 21 tris per clump. */
function tuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  // Low rounded moss pillow at the base (6-sided dome, uv.x = -1 at crown, -0.2 at skirt).
  const mossCrown = vertOffset;
  positions.push(0, 5.4, 0);
  normals.push(0, 1, 0);
  uvs.push(-1.0, 0.0);
  vertOffset++;
  const mossSides = 6;
  for (let i = 0; i < mossSides; i++) {
    const a = (i / mossSides) * Math.PI * 2;
    const rx = 14.5 * (i % 2 === 0 ? 1.08 : 0.92);
    const rz = 13.5 * (i % 2 === 0 ? 0.94 : 1.06);
    positions.push(Math.cos(a) * rx, 0, Math.sin(a) * rz);
    normals.push(Math.cos(a) * 0.35, 0.92, Math.sin(a) * 0.35);
    uvs.push(-0.2, 0.0);
    const next = (i + 1) % mossSides;
    indices.push(mossCrown, vertOffset + next, vertOffset + i);
  }
  vertOffset += mossSides;

  const blades = [
    { angle: 0.2, height: 24, lean: 12.5, width: 4.2 },
    { angle: 2.35, height: 20, lean: 11.0, width: 3.8 },
    { angle: 4.4, height: 17, lean: 9.5, width: 3.5 },
  ];

  for (const b of blades) {
    const [cx, cz] = [Math.cos(b.angle), Math.sin(b.angle)];
    const [sx, sz] = [-cz, cx];
    // 3 rows along height (0, 0.42, 0.78) + pointed soft tip at 1.0 -> 7 verts, 5 tris per blade.
    const rows = [
      { t: 0, w: b.width },
      { t: 0.42, w: b.width * 0.76 },
      { t: 0.78, w: b.width * 0.4 },
    ];
    for (const r of rows) {
      const arch = r.t * r.t * b.lean;
      const y = r.t * b.height;
      const nx = cx * 0.24;
      const nz = cz * 0.24;
      const ny = 0.94;
      for (const side of [-1, 1]) {
        positions.push(cx * arch + sx * r.w * side, y, cz * arch + sz * r.w * side);
        normals.push(nx, ny, nz);
        uvs.push(side * 0.5 + 0.5, r.t);
      }
    }
    // Softly drooping tip.
    positions.push(cx * (b.lean * 1.18), b.height * 0.96, cz * (b.lean * 1.18));
    normals.push(cx * 0.2, 0.96, cz * 0.2);
    uvs.push(0.5, 1.0);

    const v = vertOffset;
    indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    indices.push(v + 2, v + 3, v + 4, v + 3, v + 5, v + 4);
    indices.push(v + 4, v + 5, v + 6);
    vertOffset += 7;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Soft curved sunlit grass tufts nestled in low velvety moss cushions that wake in drifts and part around the spinning top. */
function buildTufts(paint: PaintTexture, uTopPos: { value: THREE.Vector2 }): THREE.InstancedMesh {
  const random = seededRandom(5);
  const clump = tuftGeometry();
  const material = patchShader(
    new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, side: THREE.DoubleSide }),
    {
      name: 'white-tufts',
      uniforms: { ...paint.uniforms, uTime: TIME, uTopPos },
      vertex: {
        after: {
          common: `${PAINT_GLSL}\nuniform float uTime;\nuniform vec2 uTopPos;\nvarying float vBladeTip;\nvarying float vMossMask; varying float vGrowth;`,
          begin_vertex: `
  vec3 root = instanceMatrix[3].xyz;
  float raw = paintAt(root.xz);
  float awake = max(root.z > 2700.0 ? 0.32 : 0.0, smoothstep(.18, .82, raw));
  float pop = 1.0 + sin(awake * 3.14159) * 0.2;
  transformed *= vec3(awake, awake * pop, awake);
  vBladeTip = uv.y;
  vMossMask = uv.x; vGrowth=raw;
  float sway = uv.y * uv.y * 4.2;
  transformed.x += sway * sin(uTime * 1.9 + root.x * .013 + root.z * .009);
  transformed.z += sway * 0.5 * cos(uTime * 1.6 + root.z * .015);
  // Part and bend softly away as the spinning top zips past (blades only; moss cushion stays grounded).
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
          common: 'varying float vBladeTip;\nvarying float vMossMask; varying float vGrowth;',
          color_fragment: `
  diffuseColor.rgb=mix(vec3(.93,.9,.86),diffuseColor.rgb,smoothstep(.05,.5,vGrowth));
  if (vMossMask < 0.0) {
    // Rich velvety moss cushion nestled under each tuft — deep at the skirt, gently sunlit on the crown.
    float crown = smoothstep(0.2, 0.95, -vMossMask);
    diffuseColor.rgb = mix(diffuseColor.rgb * 0.72, diffuseColor.rgb * 1.08, crown);
  } else {
    // Rich saturated grass root warming to luminous sunlit tips (never dark thorns, never chalky pastel).
    vec3 tipGlow = mix(diffuseColor.rgb * 1.22, vec3(1.0, 0.93, 0.58), 0.34);
    diffuseColor.rgb = mix(diffuseColor.rgb * 0.76, tipGlow, smoothstep(0.35, 1.0, vBladeTip));
  }`,
          lights_fragment_end: `
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (0.12 + 0.22 * vBladeTip);`,
        },
      },
    },
  );
  const mesh = new THREE.InstancedMesh(clump, material, TUFTS);
  const place = new THREE.Matrix4();
  let count = 0;
  while (count < TUFTS) {
    const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
    const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
    const out = outside(x, y);
    if (out > 340 || Math.hypot(x - LAKE.x, y - LAKE.y) < LAKE.r * 1.14) continue;
    if (GROOVES.some((g) => Math.abs(Math.hypot(x - g.x, y - g.y) - g.r) < GROOVE_HALF + 4)) continue;
    if (Math.hypot(x, y) < 430) continue;
    // Gather in organic meadow drifts so the play floor stays readable and joyful.
    if (random() > driftAt(x, y, 0.0048, 1.8) * 0.95 + 0.08) continue;
    const bankTall = out > 55 ? 1.2 : 0.72;
    const s = (0.55 + random() * 0.65) * bankTall;
    place.makeRotationY(random() * 6.28).scale(new THREE.Vector3(s, s * (0.85 + random() * 0.4), s));
    place.setPosition(x, heightAt(x, y) - 1, y);
    mesh.setMatrixAt(count, place);
    mesh.setColorAt(count, tintColor(x, y).offsetHSL(random() * 0.04 - 0.02, 0.1, 0.06 + random() * 0.1));
    count++;
  }
  mesh.frustumCulled = false;
  return mesh;
}

/** Sculpted 5-petal cupped poppy geometry (26 tris total) with a raised centre stamen eye (uv.x < 0). */
function poppyGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vOff = 0;

  const petals = 5;
  const baseY = 9;
  for (let p = 0; p < petals; p++) {
    const ang = (p / petals) * Math.PI * 2 + (p % 2) * 0.08;
    const [cx, cz] = [Math.cos(ang), Math.sin(ang)];
    const [sx, sz] = [-cz, cx];
    const lift = (p % 2) * 0.8;
    // 5 vertices per cupped petal: inner base, mid-left, mid-right, outer-left, outer-right, rounded outer tip -> 6 verts, 4 tris.
    const pts: [number, number, number, number][] = [
      [cx * 1.4, baseY + lift, cz * 1.4, 0.0],
      [cx * 6.5 - sx * 4.8, baseY + 3.8 + lift, cz * 6.5 - sz * 4.8, 0.55],
      [cx * 6.5 + sx * 4.8, baseY + 3.8 + lift, cz * 6.5 + sz * 4.8, 0.55],
      [cx * 12.2 - sx * 4.4, baseY + 6.4 + lift, cz * 12.2 - sz * 4.4, 0.92],
      [cx * 12.2 + sx * 4.4, baseY + 6.4 + lift, cz * 12.2 + sz * 4.4, 0.92],
      [cx * 14.0, baseY + 5.8 + lift, cz * 14.0, 1.0],
    ];
    for (const [px, py, pz, rim] of pts) {
      positions.push(px, py, pz);
      normals.push(-cx * 0.22, 0.96, -cz * 0.22);
      uvs.push(rim, 1.0);
    }
    const v = vOff;
    indices.push(v, v + 2, v + 1);
    indices.push(v + 1, v + 2, v + 3, v + 2, v + 4, v + 3);
    indices.push(v + 3, v + 4, v + 5);
    vOff += 6;
  }

  // Warm golden-amber stamen centre button (6 tris).
  const centerIdx = vOff;
  positions.push(0, baseY + 3.4, 0);
  normals.push(0, 1, 0);
  uvs.push(-1.0, 0.0);
  vOff++;
  const segs = 6;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    positions.push(Math.cos(a) * 3.1, baseY + 1.8, Math.sin(a) * 3.1);
    normals.push(Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3);
    uvs.push(-0.5, 0.0);
    const next = (i + 1) % segs;
    indices.push(centerIdx, vOff + next, vOff + i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Cupped 5-petal poppies blooming in lush organic drifts along the banks and meadow borders (from still-a). */
function buildBlossoms(paint: PaintTexture, uTopPos: { value: THREE.Vector2 }): THREE.InstancedMesh {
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
  const mesh = new THREE.InstancedMesh(poppy, material, BLOSSOMS);
  const place = new THREE.Matrix4();
  const poppyPalette = ['#cc0026', '#fc4600', '#ef0031', '#ed0068', '#cc005d'];
  let count = 0;
  while (count < BLOSSOMS) {
    const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
    const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
    const out = outside(x, y);
    // Cluster poppies in rich drifts along the banks and meadow borders, leaving play lanes open.
    // Reserve a third for little islands inside the pools so they open as soon as a thief bursts.
    const inPool = count < BLOSSOMS * 0.48;
    if (inPool ? out >= -25 || Math.hypot(x, y) < 820 : out < 15 || out > 315) continue;
    if (GROOVES.some((g) => Math.abs(Math.hypot(x - g.x, y - g.y) - g.r) < GROOVE_HALF + 20)) continue;
    if (Math.hypot(x, y) < 460 || Math.hypot(x - LAKE.x, y - LAKE.y) < LAKE.r * 1.2) continue;
    const drift = driftAt(x, y, 0.0055, 3.4);
    if (!inPool && (drift < 0.56 || random() > (drift - 0.45) * 1.8)) continue;

    // Plant a small tight clump of 1-3 poppies together so they read as true floral drifts.
    const clumpSize = Math.min(BLOSSOMS - count, 1 + Math.floor(random() * 3));
    for (let k = 0; k < clumpSize; k++) {
      const px = x + (random() - 0.5) * 46;
      const py = y + (random() - 0.5) * 46;
      const s = inPool ? 0.58 + random() * 0.44 : 0.86 + random() * 0.82;
      place
        .makeRotationY(random() * 6.28)
        .multiply(new THREE.Matrix4().makeRotationX((random() - 0.5) * 0.28))
        .scale(new THREE.Vector3(s, s, s));
      place.setPosition(px, heightAt(px, py) - 2, py);
      mesh.setMatrixAt(count, place);
      // Mix vibrant sunlit poppy hues with local country tint so flowers sing like still-a.
      const country = Math.round(tintAt(px, py));
      const hue = random() < 0.6 ? country : Math.floor(random() * poppyPalette.length);
      const petalCol = new THREE.Color(poppyPalette[hue]!);
      petalCol.offsetHSL(random() * 0.025 - 0.0125, 0, 0);
      mesh.setColorAt(count, petalCol);
      count++;
    }
  }
  mesh.frustumCulled = false;
  return mesh;
}
