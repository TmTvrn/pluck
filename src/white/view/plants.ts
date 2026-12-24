// What grows: the springy stems you can lean on, and tufts that stand up when their ground wakes.
import * as THREE from 'three';
import { patchShader } from '../../view/materials/index.ts';
import { seededRandom } from '../../math/index.ts';
import type { World } from '../model/index.ts';
import { BOUNDS, GROOVES, GROOVE_HALF, TINTS, heightAt, outside, tintAt } from '../model/index.ts';
import type { PaintTexture } from './ground.ts';
import { PAINT_GLSL } from './ground.ts';
import { TIME, TINT_COLORS, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

const TUFTS = 9000;
const STEM_HEIGHT = 130;

export class Plants implements Part {
  private readonly stems: {
    root: THREE.Group;
    joints: THREE.Object3D[];
    bud: THREE.Mesh;
    tint: THREE.Color;
  }[];

  constructor(scene: THREE.Scene, paint: PaintTexture, world: World) {
    scene.add(buildTufts(paint));
    this.stems = world.stalks.map(({ x, y }) => {
      const root = new THREE.Group();
      root.position.set(x, 0, y);
      const joints: THREE.Object3D[] = [];
      let parent: THREE.Object3D = root;
      const skin = porcelain();
      for (let i = 0; i < 6; i++) {
        const joint = new THREE.Group();
        if (i) joint.position.y = STEM_HEIGHT / 6;
        const r = 13 - i * 1.3;
        const piece = new THREE.Mesh(new THREE.CapsuleGeometry(r, STEM_HEIGHT / 6, 6, 18), skin);
        piece.position.y = STEM_HEIGHT / 12;
        joint.add(piece);
        parent.add(joint);
        joints.push(joint);
        parent = joint;
      }
      const bud = new THREE.Mesh(new THREE.SphereGeometry(23, 32, 20), porcelain());
      bud.position.y = STEM_HEIGHT / 6 + 14;
      parent.add(bud);
      root.traverse((item) => {
        item.castShadow = true;
      });
      scene.add(root);
      return { root, joints, bud, tint: tintColor(x, y) };
    });
  }

  update({ world, time }: Frame): void {
    world.stalks.forEach((stalk, i) => {
      const { joints, bud, tint } = this.stems[i]!;
      const swayX = stalk.bendX / 300 + 0.012 * Math.sin(time * 1.3 + i);
      const swayY = stalk.bendY / 300 + 0.012 * Math.cos(time * 1.1 + i * 2);
      for (const joint of joints) joint.rotation.set(swayY, 0, -swayX);
      const column = Math.floor((stalk.x - BOUNDS.x0) / world.paint.cell);
      const row = Math.floor((stalk.y - BOUNDS.y0) / world.paint.cell);
      const awake = world.paint.amount[row * world.paint.columns + column]!;
      (bud.material as THREE.MeshPhysicalMaterial).color.set('#f4eff2').lerp(tint, awake);
      bud.scale.setScalar(0.8 + 0.45 * awake);
    });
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

function buildTufts(paint: PaintTexture): THREE.InstancedMesh {
  const random = seededRandom(5);
  const blade = new THREE.ConeGeometry(5, 34, 4, 3);
  blade.translate(0, 17, 0);
  const material = patchShader(new THREE.MeshStandardMaterial({ roughness: 0.7 }), {
    name: 'white-tufts',
    uniforms: { ...paint.uniforms, uTime: TIME },
    vertex: {
      after: {
        common: `${PAINT_GLSL}\nuniform float uTime;`,
        begin_vertex: `
  vec3 root = instanceMatrix[3].xyz;
  float awake = smoothstep(.25, .9, paintAt(root.xz));
  transformed *= vec3(.4 + .6 * awake, awake, .4 + .6 * awake);
  float lift = position.y * position.y * .006;
  transformed.x += lift * sin(uTime * 1.9 + root.x * .013 + root.z * .009) * 1.6;`,
      },
    },
  });
  const mesh = new THREE.InstancedMesh(blade, material, TUFTS);
  const place = new THREE.Matrix4();
  let count = 0;
  while (count < TUFTS) {
    const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
    const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
    if (outside(x, y) > 330) continue;
    if (GROOVES.some((g) => Math.abs(Math.hypot(x - g.x, y - g.y) - g.r) < GROOVE_HALF)) continue;
    if (Math.hypot(x, y) < 440) continue;
    place.makeRotationY(random() * 6).scale(new THREE.Vector3().setScalar(0.45 + random() * 0.75));
    place.setPosition(x, heightAt(x, y) - 1, y);
    mesh.setMatrixAt(count, place);
    mesh.setColorAt(count, tintColor(x, y).offsetHSL(random() * 0.05 - 0.025, 0, random() * 0.16 - 0.06));
    count++;
  }
  mesh.frustumCulled = false;
  return mesh;
}
