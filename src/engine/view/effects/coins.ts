// What you win and what you lose, as things: a jackpot throws up a fountain of gold that then rushes into you, a payout is a
// few coins off your own rim, and a spilled pot is the same coins gone grey, rolling away.
import * as THREE from 'three';
import { clamp, TAU } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import { heightAt } from '../../model/index.ts';
import { awake } from '../materials.ts';
import type { Frame, Part } from '../part.ts';

const COINS = 54;
const FALL = 1500;
/** Seconds a won coin flies free before it comes to you. */
const FREE = 0.62;

interface Coin {
  /** Seconds since it appeared; below 0 it is still to come, and Infinity is none. */
  age: number;
  isWon: boolean;
  size: number;
  at: THREE.Vector3;
  speed: THREE.Vector3;
  spin: number;
  tilt: number;
}

/** A fat little coin with a raised rim, on edge along z. */
function coinGeometry(): THREE.BufferGeometry {
  const half = [
    [0.001, 0.13],
    [0.68, 0.13],
    [0.74, 0.21],
    [0.94, 0.21],
    [1, 0.13],
  ] as const;
  const profile = [...half.map(([r, y]) => [r, -y] as const), ...[...half].reverse()];
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    20,
  ).rotateX(Math.PI / 2);
}

/** Never brown, whichever side the light is on. */
const shiny = (): THREE.MeshPhysicalMaterial =>
  patchShader(awake('#ffffff'), {
    name: 'white-coin',
    fragment: {
      after: { lights_fragment_end: '  reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.4;' },
    },
  });

export class Coins implements Part {
  private readonly mesh: THREE.InstancedMesh;
  private readonly coins: Coin[];
  private next = 0;
  private readonly place = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly lean = new THREE.Euler();
  private readonly size = new THREE.Vector3();
  private readonly gold = new THREE.Color('#ffc400');
  private readonly lost = new THREE.Color('#6a6182');

  constructor(scene: THREE.Scene) {
    this.coins = Array.from({ length: COINS }, () => ({
      age: Infinity,
      isWon: true,
      size: 0,
      at: new THREE.Vector3(),
      speed: new THREE.Vector3(),
      spin: 0,
      tilt: 0,
    }));
    this.mesh = new THREE.InstancedMesh(coinGeometry(), shiny(), COINS);
    for (let i = 0; i < COINS; i++) this.mesh.setColorAt(i, this.gold);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update({ world, events, dt, calm }: Frame): void {
    const { top, boss } = world;
    for (const { type, x, y, n = 0 } of events) {
      const share = calm ? 0.5 : 1;
      if (type === 'jackpot') {
        // Out of the Still's mouth, or off the ground of the hollow.
        const high = Math.hypot(x - boss.x, y - boss.y) < 60 ? 130 : 30;
        this.throwUp(x, high, y, Math.round(clamp(16 + n / 900, 16, 36) * share), 21, true);
      } else if (type === 'payout' && n >= 400)
        this.throwUp(top.x, 44, top.y, Math.round(clamp(2 + n / 700, 3, 8) * share), 13, true);
      else if (type === 'spill' && n >= 100)
        this.throwUp(x, 40, y, Math.round(clamp(4 + n / 500, 5, 14) * share), 16, false);
    }
    let shown = 0;
    this.coins.forEach((coin, i) => {
      if (coin.age === Infinity) return;
      coin.age += dt;
      if (coin.age < 0) this.place.makeScale(0, 0, 0);
      else {
        const size = this.move(coin, top, dt);
        this.lean.set(coin.tilt, coin.age * coin.spin, 0, 'YXZ');
        this.place.compose(coin.at, this.turn.setFromEuler(this.lean), this.size.setScalar(size));
      }
      this.mesh.setMatrixAt(i, this.place);
      shown++;
    });
    this.mesh.visible = shown > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private throwUp(x: number, high: number, y: number, many: number, size: number, isWon: boolean): void {
    for (let i = 0; i < many; i++) {
      const coin = this.coins[this.next]!;
      const angle = (i / many) * TAU * 2.6 + Math.random() * 0.5;
      const out = (isWon ? 190 + 330 * Math.random() : 210 + 190 * Math.random()) * (size > 13 ? 1 : 0.35);
      const up = (isWon ? 380 + 260 * Math.random() : 300 + 130 * Math.random()) * (size > 13 ? 1 : 0.8);
      Object.assign(coin, {
        age: isWon ? -i * 0.014 : 0,
        isWon,
        size: size * (0.85 + 0.3 * Math.random()),
        spin: (9 + 8 * Math.random()) * (i % 2 ? 1 : -1),
        tilt: (Math.random() - 0.5) * 0.8,
      });
      coin.at.set(x, high + heightAt(x, y), y);
      coin.speed.set(Math.cos(angle) * out, up, Math.sin(angle) * out);
      this.mesh.setColorAt(this.next, isWon ? this.gold : this.lost);
      this.next = (this.next + 1) % COINS;
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  /** On its way by one frame. Returns how big it is now. */
  private move(coin: Coin, top: { x: number; y: number }, dt: number): number {
    const { at, speed, age, size, isWon } = coin;
    if (isWon && age > FREE) {
      const [dx, dy, dz] = [top.x - at.x, 34 + heightAt(top.x, top.y) - at.y, top.y - at.z];
      const away = Math.hypot(dx, dy, dz) || 1;
      const pace = 500 + 3600 * (age - FREE);
      if (away < pace * dt + 26 || age > FREE + 1.1) {
        coin.age = Infinity;
        return 0;
      }
      const pull = 1 - Math.exp(-11 * dt);
      speed.x += ((dx / away) * pace - speed.x) * pull;
      speed.y += ((dy / away) * pace - speed.y) * pull;
      speed.z += ((dz / away) * pace - speed.z) * pull;
      at.addScaledVector(speed, dt);
      return size * clamp(away / 90, 0.45, 1);
    }
    speed.y -= FALL * dt;
    at.addScaledVector(speed, dt);
    const floor = heightAt(at.x, at.z) + size * 0.9;
    if (at.y < floor) {
      at.y = floor;
      speed.y = Math.abs(speed.y) * 0.45;
      speed.x *= 0.7;
      speed.z *= 0.7;
    }
    if (isWon) return size;
    if (age > 1.15) coin.age = Infinity;
    return size * clamp((1.15 - age) / 0.35, 0, 1);
  }
}
