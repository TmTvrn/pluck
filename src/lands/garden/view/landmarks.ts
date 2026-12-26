// What you see from afar and find your way by, one for each hollow: three giant bluebells that toll when it is yours, a great
// seed clock on the hill of the round-about that lets its seeds go, and a pinwheel flower that begins to turn.
import * as THREE from 'three';
import { TAU, clamp, seededRandom } from '../../../math/index.ts';
import { heightAt } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { awake } from '../../../engine/view/index.ts';
import { BELLS, LAWN, ROUND } from '../sim/index.ts';
import { ball, dyed, skin, stem, together } from './forms.ts';

const PALE = '#a9d8c4';
const SEEDS = 90;

function glazed(): THREE.MeshPhysicalMaterial {
  const glaze = awake('#ffffff');
  glaze.vertexColors = true;
  glaze.side = THREE.DoubleSide;
  return glaze;
}

const bellShape = (): THREE.BufferGeometry =>
  together([
    dyed(
      skin(48, 14, (u, v) => {
        const angle = u * TAU;
        const lobe = Math.cos(angle * 6);
        const r = 8 + 52 * v ** 0.5 + 34 * v ** 5 * (1 + 0.24 * lobe);
        return [Math.cos(angle) * r, -(118 + 8 * lobe * v) * v, Math.sin(angle) * r];
      }),
      (_x, _y, _z, u, v) =>
        v > 0.95
          ? '#eaf3ff'
          : Math.abs(((u * 6) % 1) - 0.5) < 0.06
            ? '#1452c9'
            : v > 0.55
              ? '#3d8bff'
              : '#1f68ea',
    ),
    dyed(ball(15, [0, -114, 0], [1, 1.2, 1], 14), '#ffc21e'),
    dyed(ball(16, [0, 0, 0], [1, 0.7, 1], 12), '#2c9f63'),
  ]);

export class Landmarks implements Part {
  private readonly bells: THREE.Mesh[] = [];
  private readonly clock: THREE.InstancedMesh;
  private readonly ways: THREE.Vector3[] = [];
  private readonly wheel: THREE.Mesh;
  private readonly glow = [0, 0, 0];
  private spin = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly place = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    const glaze = glazed();
    const add = (shape: THREE.BufferGeometry, x: number, y: number, sink = 8): THREE.Mesh => {
      const mesh = new THREE.Mesh(shape, glaze);
      mesh.position.set(x, heightAt(x, y) - sink, y);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    };
    // Tumble Bells, on the bank at the back.
    const bell = bellShape();
    for (const [x, y, high, reach] of [
      [BELLS.x - 330, BELLS.y - 960, 470, 150],
      [BELLS.x + 120, BELLS.y - 1000, 560, -130],
      [BELLS.x + 560, BELLS.y - 880, 430, -150],
    ] as const) {
      const arch = (v: number): readonly [number, number, number] => {
        const over = Math.max(0, v - 0.5) / 0.5;
        return [reach * over ** 1.6, high * Math.sin(Math.min(1, v * 1.1) * 1.55) - 40 * over ** 3, 0];
      };
      const leaf = (side: number): THREE.BufferGeometry =>
        skin(6, 10, (u, v) => {
          const half = 34 * Math.sin(Math.PI * (0.08 + 0.9 * v)) * (u * 2 - 1);
          return [side * (8 + 120 * v ** 1.6), 300 * Math.sin(v * 1.9) * 0.8, half + 20];
        });
      add(
        together([
          dyed(stem(arch, 20, 8, 10, 22), PALE),
          dyed(leaf(1), '#7fc7a4'),
          dyed(leaf(-1), '#93d1b2'),
        ]),
        x,
        y,
      );
      const hung = add(bell, x, y);
      const [tx, ty] = arch(1);
      hung.position.x += tx;
      hung.position.y += ty;
      this.bells.push(hung);
    }

    // Whisper Round, on the hill: a seed clock.
    const [cx, cy] = [ROUND.x - 60, ROUND.y - 215];
    const high = 250;
    add(
      together([
        dyed(
          stem((v) => [14 * Math.sin(v * 2.4), high * v, 0], 15, 9, 10, 10),
          PALE,
        ),
        dyed(ball(22, [9, high, 0], [1, 0.9, 1], 16), '#f0a30f'),
        ...[0, 1, 2, 3, 4].map((i) =>
          dyed(
            skin(4, 8, (u, v) => {
              const angle = (i / 5) * TAU + 0.5;
              const half = 22 * Math.sin(Math.PI * (0.08 + 0.9 * v)) * (u * 2 - 1);
              const out = 10 + 118 * v;
              return [
                Math.cos(angle) * out - Math.sin(angle) * half,
                6 + 46 * Math.sin(v * 2.3),
                Math.sin(angle) * out + Math.cos(angle) * half,
              ];
            }),
            '#86cba9',
          ),
        ),
      ]),
      cx,
      cy,
    );
    const seed = together([
      dyed(
        stem((v) => [0, 20 + 64 * v, 0], 1.6, 1, 4, 1),
        '#f7e6b8',
      ),
      dyed(ball(4, [0, 22, 0], [1, 2, 1], 6), '#c0641a'),
      dyed(
        skin(12, 3, (u, v) => {
          const angle = u * TAU;
          return [
            Math.cos(angle) * 21 * v,
            84 + 9 * v * v + 3 * v * Math.cos(angle * 6),
            Math.sin(angle) * 21 * v,
          ];
        }),
        '#fffaf0',
      ),
    ]);
    this.clock = new THREE.InstancedMesh(seed, glaze, SEEDS);
    this.clock.position.set(cx + 9, heightAt(cx, cy) - 8 + high, cy);
    this.clock.castShadow = true;
    this.clock.frustumCulled = false;
    const random = seededRandom(3);
    for (let i = 0; i < SEEDS; i++) {
      const y = 1 - ((i + 0.5) / SEEDS) * 1.8;
      const flat = Math.sqrt(Math.max(0, 1 - y * y));
      this.ways.push(
        new THREE.Vector3(Math.cos(i * 2.39996) * flat, y, Math.sin(i * 2.39996) * flat).multiplyScalar(
          0.94 + 0.12 * random(),
        ),
      );
    }
    scene.add(this.clock);

    // Pinwheel Lawn, on the bank at the back: eight folded sails round a gold button, leaning towards you.
    const [wx, wy] = [LAWN.x + 330, LAWN.y - 960];
    add(
      together([
        dyed(
          stem((v) => [30 * Math.sin(v * 3), 420 * v, 0], 19, 11, 10, 14),
          PALE,
        ),
        ...[-1, 1].map((side) =>
          dyed(
            skin(6, 10, (u, v) => {
              const half = 30 * Math.sin(Math.PI * (0.08 + 0.9 * v)) * (u * 2 - 1);
              return [side * (8 + 130 * v ** 1.5), 230 * Math.sin(v * 1.9), half + 12];
            }),
            '#7fc7a4',
          ),
        ),
      ]),
      wx,
      wy,
    );
    const sails = Array.from({ length: 8 }, (_, i) =>
      dyed(
        skin(8, 12, (u, v) => {
          const s = u * 2 - 1;
          const wide = 52 * Math.sin(Math.PI * (0.06 + 0.88 * v) ** 0.8);
          const angle = (i / 8) * TAU + (s * wide) / (40 + 130 * v);
          const r = 22 + 170 * v;
          // One edge of every sail is folded up: that is what the wind catches.
          return [
            Math.cos(angle) * r,
            Math.sin(angle) * r,
            14 + 38 * Math.max(0, s) ** 2 * Math.sin(Math.PI * v),
          ];
        }),
        (_x, _y, _z, u, v) => (u > 0.9 || v > 0.95 ? '#fff0dc' : i % 2 ? '#ff4d63' : '#ffb21f'),
      ),
    );
    this.wheel = add(together([...sails, dyed(ball(27, [0, 0, 22], [1, 1, 0.6], 16), '#ffd23e')]), wx, wy);
    this.wheel.position.y += 418;
    this.wheel.position.z += 18;
    this.wheel.rotation.order = 'XYZ';
  }

  update({ world, time, dt, calm }: Frame): void {
    for (let i = 0; i < 3; i++) {
      const won = world.clearedAt[i]! >= 0 ? 1 : 0;
      this.glow[i]! += (won - this.glow[i]!) * (1 - Math.exp(-1.1 * dt));
    }
    const slow = calm ? 0.3 : 1;
    // The bells stir in the air. When the hollow is yours they toll, and it dies away slowly.
    const since = world.clearedAt[0]! >= 0 ? world.time - world.clearedAt[0]! : 99;
    this.bells.forEach((bell, i) => {
      const toll = 0.55 * Math.exp(-since * 0.32) * Math.sin(since * 4.6 - i * 0.7);
      bell.rotation.z = slow * (0.05 * Math.sin(time * 0.9 + i * 2) + toll);
      bell.rotation.x = slow * 0.05 * Math.cos(time * 0.7 + i);
    });
    // The clock breathes. Then its seeds go, the top ones first.
    const gone = world.clearedAt[1]! >= 0 ? world.time - world.clearedAt[1]! : -1;
    this.ways.forEach((way, i) => {
      const left = gone < 0 ? 0 : Math.max(0, gone - 0.3 - i * 0.045);
      const sway = 0.03 * Math.sin(time * 1.2 + i);
      this.place
        .set(way.x * 6, way.y * 6, way.z * 6)
        .addScaledVector(way, 60 * left)
        .add(
          this.size.set(
            left * left * 26,
            left * 60 + 24 * Math.sin(left * 1.3 + i) * clamp(left, 0, 1),
            -34 * left,
          ),
        );
      this.turn.setFromUnitVectors(this.up, this.size.set(way.x + sway, way.y, way.z + sway).normalize());
      this.matrix.compose(this.place, this.turn, this.size.setScalar(Math.max(0, 1 - left / 9)));
      this.clock.setMatrixAt(i, this.matrix);
    });
    this.clock.instanceMatrix.needsUpdate = true;
    this.clock.visible = gone < 15;
    this.spin += (0.12 + 2.6 * this.glow[2]!) * slow * dt;
    this.wheel.rotation.set(-0.42, 0.08 * Math.sin(time * 0.5), -this.spin);
  }
}
