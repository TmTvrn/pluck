// The dish, and whoever it belongs to: a stout little top with a face that never turns with it, a hat of its own, and as
// many blades as it has falls left. Each fall costs it one. Beaten, it comes apart, and lies there quite content.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, clamp } from '../../../math/index.ts';
import type { RivalName } from '../../model/index.ts';
import { PLACE } from '../../model/index.ts';
import type { Duel as Bout } from '../../sim/index.ts';
import { DUEL, duelOf } from '../../sim/index.ts';
import { INK, awake, glow } from '../materials.ts';
import type { Frame, Part } from '../part.ts';

const COATS: Record<RivalName, readonly [body: string, trim: string, hat: string]> = {
  pip: ['#ff8a1f', '#fff0d6', '#e8344a'],
  posy: ['#2fae5a', '#ffd6e4', '#ff5f9a'],
  twill: ['#8b46e6', '#ffd34d', '#ff7a5c'],
  clank: ['#e2542f', '#ffd9a0', '#2aa7b8'],
  drip: ['#1f86ee', '#d8f6ff', '#ff8f7a'],
  tick: ['#d9283f', '#ffe2a0', '#1f9f86'],
};
const HOT = '#ff4d3f';
const ICE = new THREE.Color('#bfeaff');
const WARM = new THREE.Color('#ffb48a');
const STUDS = 24;
const UP = new THREE.Vector3(0, 1, 0);

interface Bit {
  it: THREE.Object3D;
  vx: number;
  vy: number;
  vz: number;
  spin: THREE.Vector3;
  age: number;
}

/** One of them, head to toe. It can be posed by anybody. */
export class RivalBody {
  readonly who: RivalName;
  private readonly scene: THREE.Scene;
  readonly body = new THREE.Group();
  private readonly whirling = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly hat = new THREE.Group();
  private readonly blades: THREE.Mesh[] = [];
  private readonly eyes: THREE.Group[] = [];
  private readonly irises: THREE.Mesh[] = [];
  private readonly lids: THREE.Mesh[] = [];
  private readonly mouth: THREE.Mesh;
  private readonly bits: Bit[] = [];
  private readonly balls: THREE.Mesh;
  isDizzy = false;
  private jolt = 0;
  private landed = 9;
  private joy = 0;
  private wobble = 0;

  /** A guest only ever sits: far fewer pieces, for where there are many. */
  constructor(scene: THREE.Scene, who: RivalName, isGuest = false) {
    this.scene = scene;
    this.who = who;
    const [coat, trim, hat] = COATS[who];
    const [main, pale, bright] = [awake(coat), awake(trim), awake(hat)];
    const [ink, white] = [awake(INK), awake('#fffaf0')];
    const gold = awake('#ffc24a');
    gold.metalness = 0.35;

    // Pear below, waist, and a wide head on top.
    const lathe = (points: number[][]): THREE.LatheGeometry =>
      new THREE.LatheGeometry(
        new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(26),
        44,
      );
    const belly = new THREE.Mesh(
      lathe([
        [0.1, 0],
        [5, 6],
        [12, 13],
        [33, 25],
        [38, 34],
        [31, 43],
        [17, 48],
      ]),
      main,
    );
    const tip = new THREE.Mesh(new THREE.ConeGeometry(6, 11, 16).rotateX(Math.PI).translate(0, 4, 0), gold);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(36, 4.6, 12, 48).rotateX(Math.PI / 2), pale);
    belt.position.y = 33;
    this.whirling.add(belly, tip, belt);
    // Buttons on the belt, or you would not see it turn.
    for (let i = 0; i < 6; i++) {
      const button = new THREE.Mesh(new THREE.SphereGeometry(4.6, 12, 10), bright);
      const at = (i / 6) * TAU;
      button.position.set(Math.cos(at) * 40, 33, Math.sin(at) * 40);
      this.whirling.add(button);
    }
    const shape = new THREE.Shape();
    shape.moveTo(30, -10);
    shape.bezierCurveTo(50, -20, 72, -8, 70, 10);
    shape.bezierCurveTo(66, 20, 48, 14, 30, 9);
    const paddle = new THREE.ExtrudeGeometry(shape, {
      depth: 4,
      bevelEnabled: true,
      bevelSize: 2.6,
      bevelThickness: 2.4,
      bevelSegments: 3,
      curveSegments: 12,
    }).rotateX(Math.PI / 2);
    const [painted, glaze] = [coloured(paddle, [bright, pale]), manyColoured()];
    for (let i = 0; i < DUEL.lives; i++) {
      const blade = new THREE.Mesh(painted, glaze);
      blade.position.y = 31;
      blade.rotation.y = (i / DUEL.lives) * TAU;
      this.blades.push(blade);
      this.whirling.add(blade);
    }

    const skull = new THREE.Mesh(new THREE.SphereGeometry(27, 32, 24).scale(1, 0.86, 1), pale);
    skull.position.y = 66;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(18, 5, 12, 36).rotateX(Math.PI / 2), bright);
    collar.position.y = 48;
    this.head.add(skull, collar);
    for (const side of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.set(21, 70, side * 10.5);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(10.5, 20, 16), white);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12), ink);
      iris.position.x = 6;
      const shine = new THREE.Mesh(new THREE.SphereGeometry(2, 8, 8), glow('#ffffff', 1.2));
      shine.position.set(10.6, 3, -1.5);
      eye.add(ball, iris, shine);
      // A brow that says how it feels about you.
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(2.3, 13, 4, 10).rotateX(Math.PI / 2), ink);
      brow.position.set(27, 84, side * 11);
      const cheek = new THREE.Mesh(
        new THREE.SphereGeometry(4.6, 12, 10).scale(0.5, 0.8, 1),
        awake('#ff7a80'),
      );
      cheek.position.set(22.5, 58.5, side * 16.5);
      this.eyes.push(eye);
      this.irises.push(iris);
      this.lids.push(brow);
      this.head.add(eye, brow, cheek);
    }
    this.mouth = new THREE.Mesh(new THREE.TorusGeometry(5.6, 1.9, 8, 18, Math.PI), ink);
    this.mouth.position.set(25.5, 58, 0);
    this.mouth.rotation.set(0, Math.PI / 2, Math.PI);
    this.hat.position.y = 87;
    hatFor(who, this.hat, { main, pale, bright, gold, ink });
    this.head.add(this.mouth, this.hat);
    this.body.add(this.whirling, this.head);
    // What never moves by itself is one piece each: there may be seven of these about.
    this.balls = new THREE.Mesh(new THREE.SphereGeometry(5.5, 12, 10), bright);
    if (isGuest) this.mouth.scale.set(1.25, 1.1, 1);
    for (const [group, keeps] of [
      [this.whirling, isGuest ? [] : this.blades],
      [this.hat, []],
      [this.head, isGuest ? [] : [...this.lids, this.mouth]],
      ...this.eyes.map((eye, i) => [eye, isGuest ? [] : [this.irises[i]!]] as const),
    ] as const)
      fuse(group, keeps).castShadow = !this.eyes.includes(group);
    for (const blade of this.blades) blade.castShadow = true;
    this.body.visible = false;
    scene.add(this.body);
  }

  /** What has just happened to it. */
  feel(duel: Bout, events: Frame['events']): void {
    for (const { type, angle = 0, size = 0.5, n = 0 } of events) {
      if (type === 'duel-hit') this.jolt = size;
      if (type === 'duel-land') this.landed = 0;
      if (type === 'duel-out' || type === 'duel-won') this.jolt = 1;
      if (type === 'duel-out') this.loseBlade(n, angle);
      if (type === 'duel-lost') this.joy = 1.5;
    }
    if (duel.mood === 'drops') this.wobble = 0;
  }

  rest(dt: number): void {
    this.jolt *= Math.exp(-5 * dt);
    this.joy = Math.max(0, this.joy - dt);
    this.landed += dt;
    this.fly(dt);
  }

  /** On a seat, looking on. `cheer`, 0 to 1, has it hopping. */
  sit(x: number, y: number, high: number, toward: number, time: number, cheer: number): void {
    const beat = Math.abs(Math.sin(time * (3 + 5 * cheer) + x));
    this.body.visible = true;
    this.body.scale.setScalar(1.1);
    this.body.rotation.set(0, 0, 0.05 * Math.sin(time * 2 + x));
    this.body.position.set(x, high + (4 + 44 * cheer) * beat, y);
    this.whirling.rotation.y = time * (0.7 + 9 * cheer) + x;
    this.head.rotation.y = -toward;
    this.head.position.y = 0;
    this.hat.rotation.z = 0.1 * Math.sin(time * 6 + x) * (0.4 + cheer);
    this.blades.forEach((blade) => (blade.visible = true));
    const blink = Math.sin(time * 1.3 + x) > 0.98 ? 0.1 : 1;
    this.eyes.forEach((eye, i) => {
      this.irises[i]!.position.set(6, 0, 0);
      eye.scale.set(1, cheer > 0.4 ? 0.55 : blink, 1);
      this.lids[i]!.rotation.x = (i ? -1 : 1) * 0.12;
      this.lids[i]!.position.y = 84 + 3 * cheer;
    });
    this.mouth.scale.set(1.25, 1.1, 1);
  }

  pose(duel: Bout, dt: number, time: number, calm: boolean): void {
    const { body, whirling, head } = this;
    const { mood, does, since, doing, rival } = duel;
    body.visible = mood !== 'empty';
    this.isDizzy = false;
    this.blades.forEach((blade, i) => (blade.visible = i < duel.lives));
    if (!body.visible) return;
    const isOver = mood === 'over';
    const isSpent = mood === 'fights' && does === 'spent';
    const isAiming = mood === 'fights' && does === 'aims';
    const loose = clamp(duel.loose / DUEL.mostLoose, 0, 1);
    const wants = isSpent ? 0.34 : mood === 'out' ? 0.5 : 0.04 + 0.13 * loose;
    this.wobble += (wants - this.wobble) * (1 - Math.exp(-9 * dt));
    let [high, press] = [duel.lift, 0];
    if (mood === 'gloats' || this.joy > 0) high += 34 * Math.abs(Math.sin(time * 9));
    if (mood === 'waits') high += Math.max(0, 16 * Math.sin(time * 6)) * (Math.sin(time * 1.1) > 0 ? 1 : 0);
    if (isAiming) press = 0.22 * clamp(doing / (rival.warn * 0.7), 0, 1);
    if (does === 'dashes' && mood === 'fights') press = -0.1;
    if (this.landed < 0.6) press += 0.45 * Math.exp(-7 * this.landed) * Math.cos(20 * this.landed);
    press += 0.2 * this.jolt * Math.cos(this.jolt * 12);
    const wide = 1 / Math.sqrt(1 - press);
    body.position.set(duel.x, 1 + high, duel.y);
    body.scale.set(1.25 * wide, 1.25 * (1 - press), 1.25 * wide);
    const lean = new THREE.Vector3(duel.vy, 0, -duel.vx).multiplyScalar(0.00042);
    const sway = calm ? 0.4 : 1;
    const pace = isSpent ? 8 : 11;
    body.rotation.set(
      lean.x + this.wobble * Math.sin(time * pace) * sway,
      0,
      lean.z + this.wobble * Math.cos(time * pace) * sway,
    );
    if (isOver) {
      // It rolls to where it stays, on its side, and rocks itself to sleep.
      const share = Math.min(1, since / 0.8);
      const eased = 1 - (1 - share) ** 3;
      body.position.set(
        duel.from.x + (duel.to.x - duel.from.x) * eased,
        1 + 90 * 4 * share * (1 - share) * 0.5 + 26 * eased,
        duel.from.y + (duel.to.y - duel.from.y) * eased,
      );
      body.rotation.set(0, 0, 0);
      const rock = 0.12 * Math.sin(time * 1.7);
      body.quaternion.setFromAxisAngle(UP, -Math.PI / 2);
      body.rotateX(1.2 * eased + rock);
    }
    whirling.rotation.y = isOver ? 0 : -duel.turn;
    head.rotation.y = isOver ? 0 : -duel.angle;
    // Looks where it is going to go, tries to keep upright, and nods in time.
    head.position.y = isOver ? 0 : 1.5 * Math.sin(time * 7);
    this.hat.rotation.z = 0.08 * Math.sin(time * 5) + 0.5 * this.jolt;
    const sleepy = isOver ? clamp((since - 1.2) / 0.8, 0, 1) : 0;
    this.eyes.forEach((eye, i) => {
      const iris = this.irises[i]!;
      const roll = time * 11 + i * 2;
      iris.position.set(6, isSpent ? 3.6 * Math.sin(roll) : 0, isSpent ? 3.6 * Math.cos(roll) : 0);
      const blink = Math.sin(time * 1.4) > 0.98 ? 0.1 : 1;
      const wide = mood === 'out' || this.jolt > 0.4 ? 1.25 : isAiming ? 0.72 : this.joy > 0 ? 0.5 : blink;
      eye.scale.set(1, wide * (1 - 0.88 * sleepy), 1);
      const brow = this.lids[i]!;
      const side = i ? 1 : -1;
      const cross = isAiming || does === 'dashes' ? 0.5 : 0.12 + 0.12 * (DUEL.lives - duel.lives);
      brow.rotation.x = isSpent || isOver || mood === 'out' ? side * 0.45 : -side * cross;
      brow.position.y = 84 + (isSpent || mood === 'out' ? 5 : isAiming ? -3 : 0);
    });
    const isGlad = this.joy > 0 || mood === 'gloats' || isOver || mood === 'waits';
    this.mouth.scale.set(isGlad ? 1.25 : 0.9, isGlad ? 1.2 : isSpent || mood === 'out' ? -1 : 0.45, 1);
    this.isDizzy = isSpent || (isOver && sleepy < 1) || mood === 'out';
  }

  /** One goes flying each time. At the very end everything that is loose does. */
  private loseBlade(left: number, angle: number): void {
    const lost = this.blades[left];
    if (!lost) return;
    this.body.updateMatrixWorld(true);
    const going = [lost, ...(left ? [] : Array.from({ length: 6 }, () => this.balls))];
    going.forEach((part, i) => {
      const it = part.clone();
      if (i) it.position.copy(this.body.position).add(new THREE.Vector3(0, 34, 0));
      else part.matrixWorld.decompose(it.position, it.quaternion, it.scale);
      it.visible = it.castShadow = true;
      this.scene.add(it);
      const way = angle + (i % 2 ? 1 : -1) * (0.3 + 0.32 * i);
      const fast = 260 + 70 * (i % 3);
      this.bits.push({
        it,
        vx: Math.cos(way) * fast,
        vz: Math.sin(way) * fast,
        vy: 460 + 90 * (i % 4),
        spin: new THREE.Vector3(5 + i, 9 - i, 4),
        age: 0,
      });
    });
  }

  private fly(dt: number): void {
    for (const bit of this.bits) {
      const { it, spin } = bit;
      bit.age += dt;
      bit.vy -= 1400 * dt;
      it.position.x += bit.vx * dt;
      it.position.y += bit.vy * dt;
      it.position.z += bit.vz * dt;
      if (it.position.y < 9 && bit.vy < 0) {
        it.position.y = 9;
        bit.vy *= -0.42;
        bit.vx *= 0.55;
        bit.vz *= 0.55;
        spin.multiplyScalar(0.5);
      }
      it.rotateX(spin.x * dt)
        .rotateY(spin.y * dt)
        .rotateZ(spin.z * dt);
      if (bit.age > 3) it.scale.multiplyScalar(Math.exp(-7 * dt));
    }
    for (let i = this.bits.length - 1; i >= 0; i--) {
      if (this.bits[i]!.age < 3.8) continue;
      this.scene.remove(this.bits[i]!.it);
      this.bits.splice(i, 1);
    }
  }
}

const all = new WeakMap<THREE.Scene, readonly RivalBody[]>();
/** Everybody who may come to the dish of this scene. */
export const rivalsIn = (scene: THREE.Scene): readonly RivalBody[] => all.get(scene) ?? [];

/** The dish, whoever is in it, and what it is up to. */
export class DuelView implements Part {
  /** Everybody who may come here. */
  readonly bodies: readonly RivalBody[];
  private readonly stars: THREE.InstancedMesh;
  private readonly lane: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly spot: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly studs: THREE.InstancedMesh;
  private readonly dish = new THREE.Group();
  private readonly matrix = new THREE.Matrix4();
  private readonly plate = new THREE.Group();
  private readonly glaze: THREE.MeshPhysicalMaterial;
  private readonly plain: THREE.Color;
  private readonly lit: THREE.Color;
  private readonly dull: THREE.Color;
  private readonly hot = new THREE.Color(HOT);
  private readonly puddle: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    const { rival = 'pip', guests = [], colours } = PLACE.dish ?? {};
    this.bodies = PLACE.dish ? [rival, ...guests].map((each) => new RivalBody(scene, each)) : [];
    all.set(scene, this.bodies);
    const [coat, trim] = colours ?? COATS[rival];
    this.puddle = new THREE.Mesh(
      new THREE.CircleGeometry((PLACE.dish?.r ?? 1) + 14, 64).rotateX(-Math.PI / 2),
      awake('#ff7a4a'),
    );
    this.lit = new THREE.Color(trim).lerp(new THREE.Color('#ffd84a'), 0.6);
    this.dull = new THREE.Color(coat);
    this.plain = new THREE.Color(trim);
    this.glaze = awake(trim);
    this.floor(awake(coat), this.glaze);
    const flat = new THREE.SphereGeometry(8.5, 14, 10).scale(1, 0.8, 1);
    this.studs = new THREE.InstancedMesh(flat, awake('#ffffff'), STUDS);
    this.studs.frustumCulled = false;
    this.dish.add(this.studs);
    this.stars = new THREE.InstancedMesh(new THREE.OctahedronGeometry(6), glow('#ffd23e', 1.5), 5);
    this.stars.frustumCulled = false;
    this.lane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), laneStuff());
    this.lane.renderOrder = 3;
    this.lane.frustumCulled = false;
    this.spot = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: HOT, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    this.spot.renderOrder = 3;
    this.stars.visible = this.lane.visible = this.spot.visible = false;
    if (PLACE.dish) scene.add(this.puddle, this.dish, this.stars, this.lane, this.spot);
  }

  /** Round the middle of a glazed plate go the rings of an old shield, and round it all a fat rim. */
  private floor(main: THREE.Material, pale: THREE.Material): void {
    const { dish } = PLACE;
    if (!dish) return;
    const { x, y, r } = dish;
    this.dish.position.set(x, 0, y);
    const plate = new THREE.Mesh(new THREE.CircleGeometry(r + 4, 72).rotateX(-Math.PI / 2), pale);
    plate.position.y = 0.4;
    this.puddle.position.set(x, -3, y);
    this.puddle.receiveShadow = true;
    // Only a plate that turns shows its spokes.
    for (let i = 0; i < 12; i++) {
      const spoke = new THREE.Mesh(
        new THREE.RingGeometry(r * 0.7, r * 0.93, 8, 1, (i / 12) * TAU, TAU / 24).rotateX(-Math.PI / 2),
        main,
      );
      spoke.position.y = 0.9;
      this.plate.add(spoke);
    }
    this.dish.add(plate, this.plate);
    for (const [inner, outer] of [
      [0.93, 0.975],
      [0.64, 0.7],
      [0.35, 0.39],
      [0, 0.1],
    ] as const) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r * inner, r * outer, 72).rotateX(-Math.PI / 2),
        main,
      );
      ring.position.y = 1;
      this.dish.add(ring);
    }
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(r + 13, 13, 14, 96).rotateX(Math.PI / 2).scale(1, 0.85, 1),
      main,
    );
    rim.position.y = 3;
    rim.castShadow = true;
    this.dish.add(rim);
    this.dish.traverse((part) => (part.receiveShadow = true));
  }

  update({ world, events, dt, time, focus, calm }: Frame): void {
    const duel = duelOf(world);
    if (!duel) return;
    const { dish } = duel;
    this.dish.visible = Math.hypot(dish.x - focus.x, dish.y - focus.y) < 1900;
    this.stars.visible = this.lane.visible = this.spot.visible = false;
    for (const each of this.bodies) each.rest(dt);
    const body = this.bodies.find(({ who }) => who === duel.who);
    if (body) body.body.visible = this.dish.visible;
    if (!this.dish.visible || !body) return;
    body.feel(duel, events);
    this.light(duel, time);
    body.pose(duel, dt, time, calm);
    if (!duel.second) this.warn(duel, world.top);
    if (body.isDizzy) this.circle(body.body.position, time);
    // What the plate is doing.
    const wide = duel.r / dish.r;
    this.dish.scale.set(wide, 1, wide);
    const { floor } = duel;
    this.plate.rotation.y = -duel.spun;
    this.plate.visible = floor === 'turns';
    this.puddle.visible = floor === 'melts';
    const wants = floor === 'ice' ? ICE : floor === 'melts' ? WARM : this.plain;
    this.glaze.color.lerp(wants, 1 - Math.exp(-4 * dt));
    this.glaze.roughness += ((floor === 'ice' ? 0.04 : 0.3) - this.glaze.roughness) * (1 - Math.exp(-4 * dt));
  }

  private circle({ x, y, z }: THREE.Vector3, time: number): void {
    this.stars.visible = true;
    for (let i = 0; i < 5; i++) {
      const at = time * 5 + (i / 5) * TAU;
      this.matrix.makeRotationY(time * 6 + i);
      this.matrix.setPosition(x + Math.cos(at) * 46, y + 128 + 6 * Math.sin(at * 2), z + Math.sin(at) * 46);
      this.stars.setMatrixAt(i, this.matrix);
    }
    this.stars.instanceMatrix.needsUpdate = true;
  }

  /** The studs on the rim: they run round before it begins, and go red as you get looser. */
  private light(duel: Bout, time: number): void {
    const { mood, since, dish, yours } = duel;
    const color = new THREE.Color();
    for (let i = 0; i < STUDS; i++) {
      const at = (i / STUDS) * TAU;
      let on = 0.15;
      if (mood === 'bows') on = i / STUDS < since / DUEL.bows ? 1 : 0.1;
      else if (mood === 'fights') on = 0.55 + 0.45 * Math.sin(time * 5 + i * 1.6);
      else if (mood === 'over') on = 0.5 + 0.5 * Math.sin(time * 2 - i * 0.8);
      else if (mood === 'waits' || mood === 'gloats') on = (i + Math.floor(time * 4)) % 3 ? 0.15 : 1;
      color.copy(this.dull).lerp(this.lit, on);
      if (mood === 'fights') color.lerp(this.hot, clamp(yours / DUEL.mostLoose, 0, 1) * on);
      const size = 0.85 + 0.35 * on;
      this.matrix.makeScale(size, size, size);
      this.matrix.setPosition(Math.cos(at) * (dish.r + 13), 14, Math.sin(at) * (dish.r + 13));
      this.studs.setMatrixAt(i, this.matrix);
      this.studs.setColorAt(i, color);
    }
    this.studs.instanceMatrix.needsUpdate = true;
    this.studs.instanceColor!.needsUpdate = true;
  }

  /** Where it is about to go. */
  private warn(duel: Bout, top: { x: number; y: number }): void {
    const { rival, dish } = duel;
    const isAiming = duel.mood === 'fights' && duel.does === 'aims';
    const share = clamp(duel.doing / rival.warn, 0, 1);
    const isLeap = rival.trick === 'leaps';
    this.lane.visible = isAiming && !isLeap;
    this.spot.visible = isLeap && duel.mood === 'fights' && (isAiming || duel.does === 'leaps');
    if (this.lane.visible) {
      const long = 330;
      this.lane.position.set(
        duel.x + (Math.cos(duel.angle) * long) / 2,
        4,
        duel.y + (Math.sin(duel.angle) * long) / 2,
      );
      this.lane.rotation.y = -duel.angle;
      this.lane.scale.set(long, 1, 84);
      this.lane.material.uniforms.uFill!.value = share;
    }
    if (!this.spot.visible) return;
    const at = isAiming ? top : duel.to;
    const far = Math.hypot(at.x - dish.x, at.y - dish.y) || 1;
    const back = Math.min(1, (dish.r - 40) / far);
    this.spot.position.set(dish.x + (at.x - dish.x) * back, 4, dish.y + (at.y - dish.y) * back);
    this.spot.scale.setScalar(DUEL.leapHits * (isAiming ? 1.5 - 0.5 * share : 1));
    this.spot.material.opacity = isAiming ? 0.35 + 0.5 * share : 1;
  }
}

const manyColoured = (): THREE.MeshPhysicalMaterial =>
  Object.assign(awake('#ffffff'), { vertexColors: true });

/** A shape that carries the colours of what it would be made of. */
function coloured(
  geometry: THREE.BufferGeometry,
  stuff: THREE.Material | THREE.Material[],
): THREE.BufferGeometry {
  const shape = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const many = shape.getAttribute('position').count;
  const colors = new Float32Array(many * 3);
  const parts = Array.isArray(stuff) ? shape.groups : [{ start: 0, count: many, materialIndex: 0 }];
  for (const { start, count, materialIndex = 0 } of parts) {
    const { color } = (Array.isArray(stuff) ? stuff[materialIndex] : stuff) as THREE.MeshPhysicalMaterial;
    for (let i = start; i < Math.min(many, start + count); i++) color.toArray(colors, i * 3);
  }
  shape.clearGroups();
  return shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Makes one mesh of all that lies directly in a group, but for what has to move by itself. */
function fuse(group: THREE.Group, keeps: readonly THREE.Object3D[]): THREE.Mesh {
  const parts = group.children.filter(
    (each): each is THREE.Mesh => each instanceof THREE.Mesh && !keeps.includes(each),
  );
  const shapes = parts.map((part) => {
    part.updateMatrix();
    // Blades have their colours already.
    const shape = part.geometry.hasAttribute('color')
      ? part.geometry.clone()
      : coloured(part.geometry, part.material);
    return shape.applyMatrix4(part.matrix);
  });
  const whole = new THREE.Mesh(mergeGeometries(shapes), manyColoured());
  group.remove(...parts);
  group.add(whole);
  return whole;
}

type Stuff = Record<'main' | 'pale' | 'bright' | 'gold' | 'ink', THREE.Material>;

/** You know them by their hats. */
function hatFor(who: RivalName, hat: THREE.Group, { main, pale, bright, gold, ink }: Stuff): void {
  const put = (shape: THREE.BufferGeometry, stuff: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
    const mesh = new THREE.Mesh(shape, stuff);
    mesh.position.set(x, y, z);
    hat.add(mesh);
    return mesh;
  };
  const ball = (r: number): THREE.SphereGeometry => new THREE.SphereGeometry(r, 18, 14);
  if (who === 'pip') {
    // A paper-boy's cap with a button, and a propeller.
    put(new THREE.SphereGeometry(23, 28, 12, 0, TAU, 0, Math.PI / 2).scale(1, 0.55, 1), bright, 0, -3);
    put(new THREE.CylinderGeometry(1.8, 1.8, 11, 10), gold, 0, 14);
    for (const side of [-1, 1]) put(ball(1).scale(5, 1.6, 13), main, 0, 19, side * 13);
    put(ball(3.6), gold, 0, 20);
  } else if (who === 'posy') {
    for (let i = 0; i < 6; i++) {
      const at = (i / 6) * TAU;
      const petal = put(ball(1).scale(12, 3.6, 8), bright, Math.cos(at) * 13, 1, Math.sin(at) * 13);
      petal.rotation.set(0, -at, 0.3, 'YXZ');
    }
    put(ball(8).scale(1, 0.7, 1), gold, 0, 4);
  } else if (who === 'twill') {
    // A bobble hat, knitted in rounds.
    for (let i = 0; i < 4; i++)
      put(
        new THREE.TorusGeometry(21 - i * 5, 5.2, 10, 30).rotateX(Math.PI / 2),
        i % 2 ? pale : bright,
        0,
        -4 + i * 7,
      );
    put(ball(9), pale, 0, 27);
  } else if (who === 'clank') {
    put(new THREE.CylinderGeometry(17, 20, 10, 28), bright, 0, 0);
    for (let i = 0; i < 8; i++) {
      const at = (i / 8) * TAU;
      const tooth = put(new THREE.BoxGeometry(8, 9, 8), bright, Math.cos(at) * 20, 0, Math.sin(at) * 20);
      tooth.rotation.y = -at;
    }
    put(ball(7), gold, 0, 8);
  } else if (who === 'drip') {
    // A bathing cap, with a rubber duck for company.
    put(new THREE.SphereGeometry(24, 28, 12, 0, TAU, 0, Math.PI / 2).scale(1, 0.5, 1), bright, 0, -5);
    put(ball(10).scale(1.25, 0.85, 1), gold, -1, 13);
    put(ball(6.6), gold, 6, 23);
    put(ball(1).scale(4.5, 1.8, 3.6), bright, 13, 22);
    for (const side of [-1, 1]) put(ball(1.4), ink, 11, 25.5, side * 3.4);
  } else {
    // A little clock, always at a quarter past.
    put(new THREE.CylinderGeometry(19, 19, 11, 30).rotateZ(Math.PI / 2), bright, 0, 14);
    put(new THREE.CylinderGeometry(15, 15, 12.4, 30).rotateZ(Math.PI / 2), pale, 0, 14);
    put(new THREE.BoxGeometry(2, 11, 2.6), ink, 7, 18, 0);
    put(new THREE.BoxGeometry(2, 2.6, 8), ink, 7, 14, 3.6);
    for (const side of [-1, 1]) put(ball(6), gold, 0, 32, side * 11);
  }
}

/** Fills up from its end toward the far side, with chevrons running along it. */
function laneStuff(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uFill: { value: 0 }, uHot: { value: new THREE.Color(HOT) } },
    vertexShader: `
varying vec2 vAt;
void main() {
  vAt = position.xz + .5;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
    fragmentShader: `
uniform float uFill;
uniform vec3 uHot;
varying vec2 vAt;
void main() {
  float side = abs(vAt.y - .5) * 2.;
  float point = vAt.x + side * .13;
  float body = (1. - smoothstep(.93, .99, side)) * (1. - smoothstep(.97, .99, point)) * smoothstep(.1, .16, vAt.x);
  float full = 1. - smoothstep(uFill - .01, uFill + .01, point);
  float stripe = smoothstep(.42, .5, abs(fract(point * 5. - uFill * 1.6) - .5) + .12);
  float a = body * mix(.16, .52 + .34 * stripe, full);
  if (a < .01) discard;
  gl_FragColor = vec4(uHot, a);
  #include <colorspace_fragment>
}`,
  });
}
