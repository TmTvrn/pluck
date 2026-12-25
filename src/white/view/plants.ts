// What grows: instanced lush springy stems, dense grass tufts, and poppies/blossoms that wake and bend away as you pass.
import * as THREE from 'three';
import { clamp, seededRandom } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import type { World } from '../model/index.ts';
import { BOUNDS, GROOVES, GROOVE_HALF, TINTS, heightAt, outside, tintAt } from '../model/index.ts';
import type { PaintTexture } from './ground.ts';
import { PAINT_GLSL } from './ground.ts';
import { PORCELAIN, TIME, TINT_COLORS, awake, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

const TUFTS = 14000;
const BLOSSOMS = 1800;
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
    const segGeo = new THREE.CapsuleGeometry(10.5, STEM_HEIGHT / STEM_SEGMENTS, 6, 14);
    segGeo.translate(0, STEM_HEIGHT / (STEM_SEGMENTS * 2), 0);
    this.stemSegments = new THREE.InstancedMesh(segGeo, porcelain('#ffffff'), count * STEM_SEGMENTS);
    this.stemSegments.castShadow = true;
    this.stemSegments.receiveShadow = true;
    this.stemSegments.frustumCulled = false;

    const budGeo = new THREE.SphereGeometry(23, 24, 16);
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

/** Dense low grass tufts that shoot up with overshoot as colour arrives and bend away from the spinning top. */
function buildTufts(paint: PaintTexture, uTopPos: { value: THREE.Vector2 }): THREE.InstancedMesh {
  const random = seededRandom(5);
  const blade = new THREE.ConeGeometry(4.6, 30, 4, 2);
  blade.translate(0, 15, 0);
  const material = patchShader(new THREE.MeshStandardMaterial({ roughness: 0.58 }), {
    name: 'white-tufts',
    uniforms: { ...paint.uniforms, uTime: TIME, uTopPos },
    vertex: {
      after: {
        common: `${PAINT_GLSL}\nuniform float uTime;\nuniform vec2 uTopPos;`,
        begin_vertex: `
  vec3 root = instanceMatrix[3].xyz;
  float raw = paintAt(root.xz);
  float awake = smoothstep(.18, .82, raw);
  // Shoot up with a lively spring pop right at the waking edge, then settle.
  float pop = 1.0 + sin(awake * 3.14159) * 0.22;
  transformed *= vec3(.45 + .55 * awake, awake * pop, .45 + .55 * awake);
  float lift = position.y * position.y * .0055;
  transformed.x += lift * sin(uTime * 1.9 + root.x * .013 + root.z * .009) * 1.5;
  // Part and bend away as the spinning top zips past.
  vec2 fromTop = root.xz - uTopPos;
  float dist = length(fromTop);
  float push = smoothstep(125.0, 25.0, dist) * (position.y / 30.0);
  if (dist > 0.1) {
    vec2 away = fromTop / dist;
    transformed.x += away.x * push * 18.0;
    transformed.z += away.y * push * 18.0;
    transformed.y -= push * 6.0;
  }`,
      },
    },
  });
  const mesh = new THREE.InstancedMesh(blade, material, TUFTS);
  const place = new THREE.Matrix4();
  let count = 0;
  while (count < TUFTS) {
    const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
    const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
    const out = outside(x, y);
    if (out > 340) continue;
    if (GROOVES.some((g) => Math.abs(Math.hypot(x - g.x, y - g.y) - g.r) < GROOVE_HALF)) continue;
    if (Math.hypot(x, y) < 430) continue;
    // Shorter underfoot on the play floor so shots stay readable; taller and lusher up on the banks.
    const bankTall = out > 60 ? 1.15 : 0.78;
    const s = (0.45 + random() * 0.65) * bankTall;
    place.makeRotationY(random() * 6.28).scale(new THREE.Vector3(s, s * (0.85 + random() * 0.4), s));
    place.setPosition(x, heightAt(x, y) - 1, y);
    mesh.setMatrixAt(count, place);
    mesh.setColorAt(count, tintColor(x, y).offsetHSL(random() * 0.04 - 0.02, 0.06, random() * 0.14 - 0.05));
    count++;
  }
  mesh.frustumCulled = false;
  return mesh;
}

/** Cup-shaped poppies and blossoms on the banks and meadow edges that pop open when awake (from still-a). */
function buildBlossoms(paint: PaintTexture, uTopPos: { value: THREE.Vector2 }): THREE.InstancedMesh {
  const random = seededRandom(23);
  const cup = new THREE.CylinderGeometry(11, 3.5, 9, 6, 1, false);
  cup.translate(0, 14, 0);
  const material = patchShader(awake('#ffffff'), {
    name: 'white-blossoms',
    uniforms: { ...paint.uniforms, uTime: TIME, uTopPos },
    vertex: {
      after: {
        common: `${PAINT_GLSL}\nuniform float uTime;\nuniform vec2 uTopPos;`,
        begin_vertex: `
  vec3 root = instanceMatrix[3].xyz;
  float awake = smoothstep(.3, .92, paintAt(root.xz));
  float pop = awake * (1.0 + sin(awake * 3.14159) * 0.28);
  transformed *= pop;
  float sway = sin(uTime * 2.1 + root.x * .02 + root.z * .017) * 2.2 * (position.y / 18.0);
  transformed.x += sway;
  vec2 fromTop = root.xz - uTopPos;
  float dist = length(fromTop);
  float push = smoothstep(110.0, 25.0, dist);
  if (dist > 0.1) {
    vec2 away = fromTop / dist;
    transformed.xz += away * push * 14.0;
  }`,
      },
    },
  });
  const mesh = new THREE.InstancedMesh(cup, material, BLOSSOMS);
  const place = new THREE.Matrix4();
  let count = 0;
  while (count < BLOSSOMS) {
    const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
    const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
    const out = outside(x, y);
    // Keep blossoms primarily on the banks and outer edges so the inner play floor stays calm and readable.
    if (out < 30 || out > 310) continue;
    if (GROOVES.some((g) => Math.abs(Math.hypot(x - g.x, y - g.y) - g.r) < GROOVE_HALF + 16)) continue;
    const s = 0.65 + random() * 0.75;
    place.makeRotationY(random() * 6.28).scale(new THREE.Vector3(s, s, s));
    place.setPosition(x, heightAt(x, y) - 1, y);
    mesh.setMatrixAt(count, place);
    mesh.setColorAt(count, tintColor(x, y).offsetHSL(random() * 0.05 - 0.025, 0.1, 0.06));
    count++;
  }
  mesh.frustumCulled = false;
  return mesh;
}
