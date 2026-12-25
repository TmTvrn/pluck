// Colour on the move: glossy liquid drops lifting off the land and bursting back out — always parting clear of the player.
import * as THREE from 'three';
import { TAU } from '../../math/index.ts';
import type { GameEvent, World } from '../model/index.ts';
import { TINTS } from '../model/index.ts';
import { BOSS, FOES, paintAt } from '../sim/index.ts';
import { TINT_COLORS, awake } from './materials.ts';
import type { Frame, Part } from './part.ts';
import { tintColor } from './plants.ts';

const DROPS = 520;
/** Radius around the spinning top that flying colour streams part around so the player is never hidden. */
const PLAYER_CLEAR = 96;

interface Drop {
  from: THREE.Vector3;
  to: THREE.Vector3;
  age: number;
  lasts: number;
  size: number;
  /** How high it arcs, and how far it swings to the side. */
  rise: number;
  swing: number;
  isStolen: boolean;
}

export class Streams implements Part {
  private readonly drops: Drop[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly owed = new Map<number, number>();
  private next = 0;

  constructor(scene: THREE.Scene) {
    const drop = new THREE.SphereGeometry(1, 10, 8);
    // Wet high-gloss awake glaze so moving colour reads as liquid paint drops.
    this.mesh = new THREE.InstancedMesh(drop, awake('#fff'), DROPS);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    for (let i = 0; i < DROPS; i++) {
      this.mesh.setColorAt(i, new THREE.Color('#fff'));
      const [from, to] = [new THREE.Vector3(), new THREE.Vector3()];
      this.drops.push({ from, to, age: 1, lasts: 1, size: 0, rise: 0, swing: 0, isStolen: true });
    }
    scene.add(this.mesh);
  }

  update({ world, events, dt, focus, calm }: Frame): void {
    const share = calm ? 0.4 : 1;
    for (const event of events) this.release(event, share);
    for (const foe of world.foes)
      if (foe.isDrinking && Math.hypot(foe.x - focus.x, foe.y - focus.y) < 1300)
        this.steal(world, foe.id, foe, 26, FOES.drinks, 20 * share * dt);
    const { boss } = world;
    if (boss.mood === 'drinking') this.steal(world, 0, boss, 52, BOSS.drinkFrom, 420 * share * dt);
    else if (boss.mood === 'warning' && boss.act === 'blast')
      this.steal(world, 0, boss, 52, 800, 120 * share * dt, boss.gaze);
    else if (boss.mood === 'awake') this.steal(world, 0, boss, 52, 700, 26 * share * dt);
    this.move(dt, world.top.x, world.top.y);
  }

  /** Lifts drops off coloured ground near a thief and sends them into it. */
  private steal(
    world: World,
    id: number,
    thief: { x: number; y: number },
    height: number,
    reach: number,
    count: number,
    lane?: number,
  ): void {
    let owed = (this.owed.get(id) ?? 0) + count;
    for (; owed >= 1; owed--) {
      const sideBias = lane === undefined ? 0 : (Math.random() > 0.5 ? 1 : -1) * (0.06 + Math.random() * 0.1);
      const angle = lane === undefined ? Math.random() * TAU : lane + sideBias;
      const away = reach * (0.3 + 0.7 * Math.sqrt(Math.random()));
      const x = thief.x + Math.cos(angle) * away;
      const y = thief.y + Math.sin(angle) * away;
      if (paintAt(world.paint, x, y) < 0.15) continue;
      const drop = this.take(tintColor(x, y));
      drop.from.set(x, 4, y);
      drop.to.set(thief.x, height, thief.y);
      drop.lasts = 0.45 + away / 900 + Math.random() * 0.3;
      drop.size = 5.5 + Math.random() * 8;
      // Keep blast-lane suction lower and hugging the lane edges so it never obscures the player.
      drop.rise = lane === undefined ? 40 + Math.random() * 55 : 14 + Math.random() * 20;
      drop.swing = lane === undefined ? away * 0.35 : (sideBias > 0 ? 1 : -1) * (35 + Math.random() * 35);
      drop.isStolen = true;
    }
    this.owed.set(id, owed);
  }

  /** Bursting back out, to land where the colour lands. */
  private release({ type, x, y, size = 200, tint }: GameEvent, share: number): void {
    if (type !== 'bloom') return;
    const count = Math.min(90, 6 + size / 8) * share;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * TAU;
      const away = size * (0.25 + 0.75 * Math.sqrt(Math.random()));
      const [toX, toY] = [x + Math.cos(angle) * away, y + Math.sin(angle) * away];
      const isOwn = tint !== undefined && i % 3 > 0;
      const drop = this.take(isOwn ? new THREE.Color(TINT_COLORS[TINTS[tint]!]) : tintColor(toX, toY));
      drop.from.set(x, 30, y);
      drop.to.set(toX, 2, toY);
      drop.lasts = 0.35 + Math.random() * 0.45;
      drop.size = 5 + Math.random() * 10;
      drop.rise = 70 + Math.random() * 160;
      drop.swing = 0;
      drop.isStolen = false;
    }
  }

  private take(color: THREE.Color): Drop {
    const index = this.next;
    this.next = (this.next + 1) % DROPS;
    this.mesh.setColorAt(index, color);
    this.mesh.instanceColor!.needsUpdate = true;
    const drop = this.drops[index]!;
    drop.age = 0;
    return drop;
  }

  private readonly at = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly place = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly long = new THREE.Vector3(1, 0, 0);

  private move(dt: number, topX: number, topY: number): void {
    const { at, last, size, place, turn, long } = this;
    this.drops.forEach((drop, i) => {
      drop.age += dt;
      const t = drop.age / drop.lasts;
      if (t >= 1) {
        this.mesh.setMatrixAt(i, place.makeScale(0, 0, 0));
        return;
      }
      where(drop, Math.max(0, t - 0.02), last, topX, topY);
      where(drop, t, at, topX, topY);
      last.subVectors(at, last);
      const speed = last.length();
      if (speed > 0.01) turn.setFromUnitVectors(long, last.divideScalar(speed));
      // Stolen drops lift off slowly, then stretch thin as they are pulled in.
      const grown = drop.size * (drop.isStolen ? Math.min(1, t * 6) * (1 - 0.6 * t) : 1 - 0.5 * t * t);
      const stretch = 1 + Math.min(2.2, speed * 0.09);
      size.set(grown * stretch, grown / Math.sqrt(stretch), grown / Math.sqrt(stretch));
      this.mesh.setMatrixAt(i, place.compose(at, turn, size));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Where a drop is, `t` of the way through its flight, smoothly parting around the player so they are never hidden. */
function where(
  { from, to, rise, swing, isStolen }: Drop,
  t: number,
  out: THREE.Vector3,
  topX: number,
  topY: number,
): void {
  const far = isStolen ? t * t * (1.4 - 0.4 * t) : 1 - (1 - t) ** 1.7;
  out.lerpVectors(from, to, far);
  const arch = Math.sin(Math.PI * Math.min(1, isStolen ? t ** 0.7 : t));
  out.y += rise * arch;
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const away = Math.hypot(dx, dz) || 1;
  out.x += (-dz / away) * swing * arch;
  out.z += (dx / away) * swing * arch;

  // Part drops smoothly outside PLAYER_CLEAR so the spinning top always stays completely readable.
  const px = out.x - topX;
  const pz = out.z - topY;
  const pDist = Math.hypot(px, pz);
  if (pDist < PLAYER_CLEAR) {
    const push = (PLAYER_CLEAR - pDist) * 1.05;
    if (pDist > 0.1) {
      out.x += (px / pDist) * push;
      out.z += (pz / pDist) * push;
    } else {
      out.x += (-dz / away) * push;
      out.z += (dx / away) * push;
    }
    out.y = Math.min(out.y, 16);
  }
}
