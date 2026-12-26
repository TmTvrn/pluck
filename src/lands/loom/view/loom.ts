// The great loom behind the Weaver's room, and a smaller one over the way out of the Tailor's Hall. On the great one hangs what
// it has been working on all this time: plain when you come, longer and brighter with every wound, and whole when it is free.
import * as THREE from 'three';
import { heightAt } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import type { Weaver } from '../sim/index.ts';
import { CREAM, SILKS, wool } from './wool.ts';
import { joined, turned } from '../../../engine/view/index.ts';

const WIDE = 760;
const TALL = 470;
const WARPS = 17;

export class GreatLoom implements Part {
  private readonly weaver: Weaver;
  private readonly cloth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly bar: THREE.Mesh;
  private readonly uniforms = { uDone: { value: 0.2 }, uTime: { value: 0 }, uFree: { value: 0 } };
  private done = 0.2;

  constructor(scene: THREE.Scene, weaver: Weaver) {
    this.weaver = weaver;
    const glaze = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      side: THREE.DoubleSide,
    });
    const at = new THREE.Group();
    at.position.set(0, heightAt(0, -862) - 12, -862);
    at.scale.setScalar(0.7);
    at.rotation.x = -0.1;
    const frame = new THREE.Mesh(frameOf(), glaze);
    const warp = new THREE.Mesh(warpOf(), wool());
    this.cloth = new THREE.Mesh(clothOf(), wool());
    this.cloth.material.side = THREE.DoubleSide;
    this.cloth.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uDone, uTime, uFree;\nvarying float vRow;',
        )
        .replace(
          '#include <begin_vertex>',
          `vRow = uv.y;
  vec3 transformed = position;
  transformed.z += (5. + 9. * uFree) * sin(uv.y * 9. - uTime * 1.6 + position.x * .006) * sin(uv.y * 3.1416);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uDone, uFree;\nvarying float vRow;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  if (vRow > uDone) discard;
  // Not finished, not yet itself.
  diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.62, .58, .74), diffuseColor.rgb, uFree);`,
        );
    };
    // The bar that beats each new row home.
    this.bar = new THREE.Mesh(
      joined([
        [new THREE.CapsuleGeometry(11, WIDE - 30, 8, 16).rotateZ(Math.PI / 2), '#ffe6c2'],
        [new THREE.SphereGeometry(20, 20, 14).translate(-WIDE / 2 + 8, 0, 0), SILKS[1]],
        [new THREE.SphereGeometry(20, 20, 14).translate(WIDE / 2 - 8, 0, 0), SILKS[1]],
      ]),
      glaze,
    );
    at.add(frame, warp, this.cloth, this.bar);
    at.traverse((part) => {
      if (part instanceof THREE.Mesh) part.castShadow = part.receiveShadow = true;
    });
    scene.add(at);

    // A small one where the hall lets you out.
    const small = new THREE.Group();
    small.add(new THREE.Mesh(frame.geometry, glaze), new THREE.Mesh(warp.geometry, wool()));
    small.position.set(20, heightAt(20, 2550) - 20, 2550);
    small.rotation.set(-0.1, 0.16, 0);
    small.scale.setScalar(0.5);
    scene.add(small);
  }

  update({ world, dt, time, calm }: Frame): void {
    const { boss } = world;
    const isFree = boss.mood === 'freed';
    const wanted = isFree
      ? 0.34 + 0.62 * this.weaver.rug + 0.2 * (1 - this.weaver.rug)
      : 0.16 + 0.17 * boss.wounds;
    this.done += (wanted - this.done) * (1 - Math.exp(-1.6 * dt));
    const { uniforms } = this;
    uniforms.uDone.value = this.done;
    uniforms.uTime.value = time;
    uniforms.uFree.value +=
      ((isFree ? 1 : 0.25 * boss.wounds) - uniforms.uFree.value) * (1 - Math.exp(-2 * dt));
    // It beats while there is something to weave.
    const isWeaving = Math.abs(wanted - this.done) > 0.01;
    const beat = isWeaving ? Math.abs(Math.sin(time * 7)) * (calm ? 10 : 26) : 0;
    this.bar.position.set(0, 58 + (TALL - 90) * this.done + 24 + beat, 13);
  }
}

/** Two turned posts, a beam above and a roller below. */
function frameOf(): THREE.BufferGeometry {
  const post = (): THREE.BufferGeometry =>
    turned(
      [
        [0, 0],
        [58, 0],
        [62, 10],
        [50, 24],
        [27, 36],
        [23, 120],
        [36, 140],
        [36, 156],
        [23, 176],
        [21, 330],
        [34, 350],
        [34, 366],
        [22, 386],
        [22, TALL + 6],
        [40, TALL + 20],
        [44, TALL + 44],
        [30, TALL + 70],
        [0, TALL + 78],
      ],
      32,
    );
  const across = (r: number, y: number): THREE.BufferGeometry =>
    new THREE.CylinderGeometry(r, r, WIDE, 24).rotateZ(Math.PI / 2).translate(0, y, 0);
  const wood = '#f3c08c';
  return joined([
    [post().translate(-WIDE / 2 - 20, 0, 0), wood],
    [post().translate(WIDE / 2 + 20, 0, 0), wood],
    [across(24, TALL), '#ff8f6b'],
    [across(30, 56), '#ff8f6b'],
    ...[-1, 1].flatMap((side) =>
      [TALL, 56].map((y): readonly [THREE.BufferGeometry, THREE.ColorRepresentation] => [
        new THREE.TorusGeometry(y === TALL ? 30 : 36, 10, 10, 28)
          .rotateY(Math.PI / 2)
          .translate(side * (WIDE / 2 - 24), y, 0),
        SILKS[1]!,
      ]),
    ),
  ]);
}

const warpAt = (i: number): number => ((i + 0.5) / WARPS - 0.5) * (WIDE - 110);

/** Few and thick: yarn, not wire. */
function warpOf(): THREE.BufferGeometry {
  return joined(
    Array.from({ length: WARPS }, (_, i): readonly [THREE.BufferGeometry, THREE.ColorRepresentation] => [
      new THREE.CylinderGeometry(7, 7, TALL - 56, 8, 1, true).translate(warpAt(i), (TALL + 56) / 2, 20),
      i % 4 === 1 ? SILKS[(i >> 2) % 5]! : CREAM,
    ]),
  );
}

/** Rows of fat stitches in zigzags of the five colours. */
function clothOf(): THREE.BufferGeometry {
  const [columns, rows] = [WARPS * 2, 44];
  const wide = (WIDE - 76) / columns;
  const high = (TALL - 90) / rows;
  const geometry = new THREE.BufferGeometry();
  const [at, normals, colors, uvs]: number[][] = [[], [], [], []];
  const stitch = new THREE.SphereGeometry(1, 7, 5).toNonIndexed();
  const place = stitch.getAttribute('position');
  const normal = stitch.getAttribute('normal');
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const zig = Math.abs(((column + 0.5) % 12) - 6);
      const band = Math.floor((row + zig * 0.9) / 5.2);
      const tint = (row + zig * 0.9) % 5.2 < 0.95 ? CREAM : SILKS[((band % 5) + 5) % 5]!;
      const [x, y] = [(column + 0.5 - columns / 2) * wide, 62 + (row + 0.5) * high];
      const over = (row + column) % 2 ? 5 : 0;
      for (let i = 0; i < place.count; i++) {
        at!.push(
          x + place.getX(i) * wide * 0.62,
          y + place.getY(i) * high * 0.66,
          26 + over + place.getZ(i) * 8,
        );
        normals!.push(normal.getX(i), normal.getY(i), normal.getZ(i));
        colors!.push(tint.r, tint.g, tint.b);
        uvs!.push((column + 0.5) / columns, (row + 0.5) / rows);
      }
    }
  return geometry
    .setAttribute('position', new THREE.Float32BufferAttribute(at!, 3))
    .setAttribute('normal', new THREE.Float32BufferAttribute(normals!, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(colors!, 3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(uvs!, 2));
}
