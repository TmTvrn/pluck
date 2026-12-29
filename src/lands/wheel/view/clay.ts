// The coils round Lump: fat rolls of wet clay, glazed with the colour it hides in them. Where you have cut in, the raw clay
// shows, pale and wet. What comes off flies as curls, the way it does from a lathe.
import * as THREE from 'three';
import { TAU, clamp } from '../../../math/index.ts';
import { TINTS, heightAt } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { TINT_COLORS, awake } from '../../../engine/view/index.ts';
import type { Coil, Works } from '../sim/index.ts';
import { CLAY, depthOf, lumpsWheel } from '../sim/index.ts';
import { DISC } from './discs.ts';

const AROUND = 180;
const ACROSS = 10;
const HIGH = 56;
const RAW = new THREE.Color('#ffd2b0');
const CURLS = 60;
const FALL = 1100;

interface Wall {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  /** What it was shaped from last. Most of the time nobody cuts it. */
  was: Float64Array;
}
interface Curl {
  age: number;
  size: number;
  at: THREE.Vector3;
  speed: THREE.Vector3;
  spin: THREE.Vector3;
}

/** Whether a coil is another than it was, which is noted at the same time. */
function hasChanged(was: Float64Array, { r, tint, grown, thick }: Coil): boolean {
  let isOther = false;
  const note = (i: number, value: number): void => {
    if (was[i] === value) return;
    was[i] = value;
    isOther = true;
  };
  note(0, r);
  note(1, tint);
  note(2, Math.min(grown, CLAY.grows));
  for (let i = 0; i < CLAY.slots; i++) note(3 + i, thick[i]!);
  return isOther;
}

export class Coils implements Part {
  private readonly walls: Wall[];
  private readonly curls: Curl[];
  private readonly flying: THREE.InstancedMesh;
  private next = 0;
  private readonly works: Works;
  private readonly tint = new THREE.Color();
  private readonly place = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly lean = new THREE.Euler();
  private readonly size = new THREE.Vector3();

  constructor(scene: THREE.Scene, works: Works) {
    this.works = works;
    this.walls = CLAY.radii.map(() => {
      const mesh = new THREE.Mesh(wallGeometry(), awake('#ffffff'));
      mesh.material.vertexColors = true;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = mesh.visible = false;
      scene.add(mesh);
      return { mesh, was: new Float64Array(CLAY.slots + 3).fill(NaN) };
    });
    // A shaving: a ribbon rolled up nearly twice, opening as it goes.
    class Roll extends THREE.Curve<THREE.Vector3> {
      override getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
        const r = 0.45 + 0.75 * t;
        return target.set(Math.cos(t * 10) * r, (t - 0.5) * 0.9, Math.sin(t * 10) * r);
      }
    }
    this.flying = new THREE.InstancedMesh(
      new THREE.TubeGeometry(new Roll(), 26, 0.24, 5).scale(1, 1.3, 1),
      awake('#ffffff'),
      CURLS,
    );
    this.curls = Array.from({ length: CURLS }, (_, i) => {
      this.flying.setColorAt(i, RAW);
      return {
        age: 9,
        size: 1,
        at: new THREE.Vector3(),
        speed: new THREE.Vector3(),
        spin: new THREE.Vector3(),
      };
    });
    this.flying.castShadow = true;
    this.flying.frustumCulled = this.flying.visible = false;
    scene.add(this.flying);
  }

  update({ events, dt, calm }: Frame): void {
    const wheel = lumpsWheel(this.works);
    this.walls.forEach((wall, place) => {
      const coil = this.works.coils.find((each) => each.place === place);
      wall.mesh.visible = coil !== undefined && coil.grown > 0;
      if (!coil) return;
      if (hasChanged(wall.was, coil)) this.shape(wall.mesh.geometry, coil);
      wall.mesh.rotation.y = -wheel.turn;
    });
    for (const { type, x, y, tint = 0, size = 0.5, angle = 0 } of events) {
      if (type === 'carve') this.shave(x, y, angle, tint, calm ? 1 : 2, wheel.speed, size);
      else if (type === 'arc-burst') this.shave(x, y, angle, tint, 4, wheel.speed, 0.8);
      else if (type === 'arc-shed') this.shave(x, y, angle, tint, 3, wheel.speed * 2, 1);
    }
    this.fly(dt);
  }

  private shape(geometry: THREE.BufferGeometry, coil: Coil): void {
    const at = geometry.getAttribute('position') as THREE.BufferAttribute;
    const colour = geometry.getAttribute('color') as THREE.BufferAttribute;
    const grown = clamp(coil.grown / CLAY.grows, 0, 1);
    this.tint.set(TINT_COLORS[TINTS[coil.tint]!]);
    for (let i = 0; i <= AROUND; i++) {
      const place = (i / AROUND) * CLAY.slots;
      const low = Math.floor(place) % CLAY.slots;
      const share = place - Math.floor(place);
      const thick = (coil.thick[low]! * (1 - share) + coil.thick[(low + 1) % CLAY.slots]! * share) * grown;
      const depth = depthOf(thick);
      const angle = (i / AROUND) * TAU;
      // Rolled by hand: never quite even, and a finger's print every now and then.
      const wobble = 1 + 0.05 * Math.sin(angle * 5 + coil.place * 2) + 0.03 * Math.sin(angle * 13);
      const print = 1 - 0.1 * Math.max(0, Math.sin(angle * 24)) ** 6;
      const high = depth ? HIGH * Math.sqrt(thick) * wobble * print + 5 : 0;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const glazed = clamp((thick - 0.62) / 0.3, 0, 1);
      for (let j = 0; j < ACROSS; j++) {
        const over = (j / (ACROSS - 1)) * Math.PI;
        // Three rolls laid on top of each other.
        const belly = 1 + 0.12 * Math.cos(over * 6);
        const out = coil.r + Math.cos(over) * Math.max(3, depth * 1.12) * belly;
        const k = i * ACROSS + j;
        at.setXYZ(k, cos * out, DISC - 2 + Math.sin(over) ** 0.8 * high, sin * out);
        const pale = 0.12 * Math.sin(over) ** 6;
        const mix = (raw: number, own: number): number => raw + (own + (1 - own) * pale - raw) * glazed;
        colour.setXYZ(k, mix(RAW.r, this.tint.r), mix(RAW.g, this.tint.g), mix(RAW.b, this.tint.b));
      }
    }
    at.needsUpdate = colour.needsUpdate = true;
    geometry.computeVertexNormals();
    // The two ends are one place.
    const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
    for (let j = 0; j < ACROSS; j++) {
      const k = AROUND * ACROSS + j;
      const [x, y, z] = [
        normal.getX(j) + normal.getX(k),
        normal.getY(j) + normal.getY(k),
        normal.getZ(j) + normal.getZ(k),
      ];
      const long = Math.hypot(x, y, z) || 1;
      normal.setXYZ(j, x / long, y / long, z / long);
      normal.setXYZ(k, x / long, y / long, z / long);
    }
  }

  private shave(
    x: number,
    y: number,
    angle: number,
    tint: number,
    many: number,
    turning: number,
    deep: number,
  ): void {
    for (let i = 0; i < many; i++) {
      const curl = this.curls[this.next]!;
      const way = Math.sign(turning || 1);
      const on = (260 + 320 * Math.random()) * way;
      const out = 120 + 260 * Math.random();
      curl.age = 0;
      curl.size = 7 + 9 * deep * Math.random() + 3 * deep;
      curl.at.set(x, 26 + 30 * Math.random(), y);
      curl.speed.set(
        Math.cos(angle) * out - Math.sin(angle) * on,
        200 + 240 * Math.random(),
        Math.sin(angle) * out + Math.cos(angle) * on,
      );
      curl.spin.set(Math.random() * 14 - 7, Math.random() * 20 - 10, Math.random() * 14 - 7);
      this.tint.set(TINT_COLORS[TINTS[tint]!]);
      this.flying.setColorAt(this.next, i % 2 ? RAW : this.tint);
      this.next = (this.next + 1) % CURLS;
    }
    this.flying.instanceColor!.needsUpdate = true;
  }

  private fly(dt: number): void {
    let isBusy = false;
    this.curls.forEach((curl, i) => {
      const { at, speed, spin } = curl;
      curl.age += dt;
      const left = clamp((1.25 - curl.age) / 0.3, 0, 1);
      if (left > 0) {
        isBusy = true;
        speed.y -= FALL * dt;
        at.addScaledVector(speed, dt);
        const floor = heightAt(at.x, at.z) + curl.size * 0.8;
        if (at.y < floor && speed.y < 0) {
          at.y = floor;
          speed.set(speed.x * 0.55, -speed.y * 0.4, speed.z * 0.55);
          spin.multiplyScalar(0.6);
        }
      }
      this.lean.set(spin.x * curl.age, spin.y * curl.age, spin.z * curl.age);
      this.place.compose(at, this.turn.setFromEuler(this.lean), this.size.setScalar(curl.size * left));
      this.flying.setMatrixAt(i, this.place);
    });
    this.flying.visible = isBusy;
    this.flying.instanceMatrix.needsUpdate = true;
  }
}

function wallGeometry(): THREE.BufferGeometry {
  const count = (AROUND + 1) * ACROSS;
  const index: number[] = [];
  const uv: number[] = [];
  for (let i = 0; i <= AROUND; i++)
    for (let j = 0; j < ACROSS; j++) {
      uv.push(i / 6, j / ACROSS);
      if (i === AROUND || j === ACROSS - 1) continue;
      const a = i * ACROSS + j;
      index.push(a, a + 1, a + ACROSS, a + 1, a + ACROSS + 1, a + ACROSS);
    }
  const dynamic = (size: number): THREE.BufferAttribute =>
    new THREE.BufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
  return new THREE.BufferGeometry()
    .setAttribute('position', dynamic(3))
    .setAttribute('normal', dynamic(3))
    .setAttribute('color', dynamic(3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    .setIndex(index);
}
