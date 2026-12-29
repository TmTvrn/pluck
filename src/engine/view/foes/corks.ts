// They are bottles for what they steal, with a cork in each. When one bursts, it pops.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import type { Foe, World } from '../../model/index.ts';
import { cork } from '../materials.ts';
import type { Frame } from '../part.ts';
import { turned } from '../shapes/index.ts';
import type { Figure } from './figures.ts';

/** How high the cork sits. */
const HIGH: Record<string, number> = { rival: 53, pod: 35, bearer: 73 };
/** So many fly at once, and so long. */
const POPPED = 10;
const FLIES = 1.9;
const FLOOR = 10;
const shape = turned(
  [
    [0, -8],
    [7, -8],
    [9.6, 9],
    [9.4, 11],
    [8, 12],
    [0, 12.4],
  ],
  20,
);

interface Popped {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  age: number;
}

export class Corks {
  private readonly thieves: number;
  private readonly mesh: THREE.InstancedMesh;
  private readonly popped: Popped[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(scene: THREE.Scene, thieves: number) {
    this.thieves = thieves;
    this.mesh = new THREE.InstancedMesh(shape, cork(), thieves + POPPED);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  begin(): void {
    this.mesh.count = 0;
  }

  /** It rattles as the pressure rises. */
  put({ group, belly }: Figure, foe: Foe, time: number): void {
    if (this.mesh.count >= this.thieves) return;
    const press = foe.mood === 'stuffed' ? 1 : foe.isDrinking ? 0.25 : 0;
    const rattle = press * 4 * Math.abs(Math.sin(time * 31 + foe.id));
    this.pos.set(0, belly.position.y + HIGH[foe.kind]! * belly.scale.y + rattle, 0);
    this.quat.setFromEuler(this.euler.set(0.14 + press * 0.2 * Math.sin(time * 27), foe.id, 0.1));
    this.local.compose(this.pos, this.quat, this.scale.setScalar(1));
    this.mesh.setMatrixAt(this.mesh.count++, this.matrix.multiplyMatrices(group.matrixWorld, this.local));
  }

  end({ world, events, time, dt }: Pick<Frame, 'world' | 'events' | 'time' | 'dt'>): void {
    for (const { type, x, y } of events) if (type === 'foe-burst') this.pop(x, y, world.top, time);
    for (const flying of this.popped) this.fly(flying, dt);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Straight up, and a little away from you. */
  private pop(x: number, y: number, top: World['top'], time: number): void {
    const away = Math.atan2(y - top.y, x - top.x) + Math.sin(time * 91) * 0.6;
    const speed = new THREE.Vector3(Math.cos(away) * 130, 620, Math.sin(away) * 130);
    this.popped.unshift({ at: new THREE.Vector3(x, 50, y), speed, age: 0 });
    this.popped.length = Math.min(this.popped.length, POPPED);
  }

  private fly(flying: Popped, dt: number): void {
    const { at, speed } = flying;
    flying.age += dt;
    speed.y -= 1450 * dt;
    at.addScaledVector(speed, dt);
    if (at.y < FLOOR && speed.y < 0) {
      at.y = FLOOR;
      speed.multiplyScalar(0.55).setY(speed.y * -0.8);
    }
    const { age } = flying;
    if (age > FLIES) return;
    const small = clamp((FLIES - age) / 0.25, 0, 1) * 1.25;
    this.quat.setFromEuler(this.euler.set(age * 13, age * 5, age * 9));
    this.mesh.setMatrixAt(this.mesh.count++, this.local.compose(at, this.quat, this.scale.setScalar(small)));
  }
}
