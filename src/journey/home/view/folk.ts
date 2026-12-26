// The creatures at home: each is the very same creature as in its land, small, with a little world of its own in which it
// has long been free. Whatever you do to it here it feels there.
import * as THREE from 'three';
import type { Hum } from '../../../lands/box/sim/index.ts';
import { HumBody } from '../../../lands/box/view/index.ts';
import type { Bud } from '../../../lands/garden/sim/index.ts';
import { Heart, Petals } from '../../../lands/garden/view/index.ts';
import type { Weaver } from '../../../lands/loom/sim/index.ts';
import { Silk, WeaverBody } from '../../../lands/loom/view/index.ts';
import type { Gulp } from '../../../lands/pool/sim/index.ts';
import { GulpBody } from '../../../lands/pool/view/index.ts';
import type { Lump } from '../../../lands/wheel/sim/index.ts';
import { LumpBody } from '../../../lands/wheel/view/index.ts';
import { clamp } from '../../../math/index.ts';
import type { World } from '../../../engine/model/index.ts';
import { heightAt } from '../../../engine/model/index.ts';
import type { Country, Creature } from '../../../engine/sim/index.ts';
import { Game } from '../../../engine/sim/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { Still } from '../../../lands/white/view/index.ts';
import type { Resident } from '../home.ts';
import type { Seat } from '../land.ts';
import { SEATS } from '../land.ts';
import { STAND_HIGH } from './stands.ts';

/** A creature and the little world it thinks it is in. */
export interface Soul {
  seat: Seat;
  world: World;
  creature: Creature;
}

/** Wakes one of them up. It enters its land for that, so whoever calls has to come home again afterwards. */
export function soul(country: Country): Soul {
  const seat = SEATS.find(({ land }) => land === country.land.id)!;
  const { world, creature } = new Game(7, country);
  world.phase = 'play';
  world.foes.length = world.drops.length = world.shots.length = 0;
  const it = { seat, world, creature };
  setFree(it);
  return it;
}

export function setFree({ world, creature }: Soul): void {
  Object.assign(world.boss, { mood: 'freed', since: 20, wounds: 3, full: 0 });
  const whole = creature as {
    flower?: Bud['flower'];
    coats?: Weaver['coats'];
    box?: Hum['box'];
    mood?: string;
    since?: number;
  };
  const mind: { mood?: string; since?: number } = whole.flower ?? whole;
  if ('mood' in mind) Object.assign(mind, { mood: 'freed', since: 20 });
  if (whole.flower) for (const layer of whole.flower.layers) Object.assign(layer, { open: 1, openSpeed: 0 });
  // One warm round for the Weaver, now that it need not hide.
  whole.coats?.splice(0, 9, { place: 0, r: 128, tint: 1, left: 1, head: 0, idle: 0, grown: 1 });
  // Old Hum has put his blades away.
  for (const blade of whole.box?.blades ?? []) Object.assign(blade, { holds: 0, isOut: true });
}

/** How small each has to be, and how it is turned. */
const SIZES: Record<string, readonly [size: number, turn: number]> = {
  // Its big hand lies before it, and not in the gate next door.
  white: [0.39, 0.62],
  garden: [0.5, 0],
  // Its face between two of its legs, and not behind one.
  loom: [0.43, 0.39],
  wheel: [0.62, 0],
  pool: [0.55, 0],
  box: [0.62, 0],
};

export class Toy implements Part {
  readonly soul: Soul;
  readonly group = new THREE.Group();
  /** Goes with its size, for the opening and the dance. */
  size = 1;
  /** Where it hops to and which way it turns, for the dance. */
  readonly move = { x: 0, y: 0, up: 0, turn: 0, squash: 0 };
  private readonly parts: Part[];
  private readonly resident: () => Resident | undefined;
  private greeting = 0;
  /** How full of stolen colour it is, and so how frightened. Only in the story of how it began. */
  full = 0;

  private isNew = true;

  constructor(scene: THREE.Scene, its: Soul, resident: () => Resident | undefined) {
    this.soul = its;
    this.resident = resident;
    const own = this.group as unknown as THREE.Scene;
    this.parts = bodies(own, its);
    scene.add(this.group);
    // One shadow each is enough: that of its largest piece.
    let largest: THREE.Mesh | undefined;
    let most = 0;
    this.group.traverse((it) => {
      if (!(it instanceof THREE.Mesh)) return;
      const isOne = it.castShadow;
      it.castShadow = false;
      it.geometry.computeBoundingSphere();
      const r = it.geometry.boundingSphere?.radius ?? 0;
      if (!isOne || r <= most) return;
      [largest, most] = [it, r];
    });
    if (largest) largest.castShadow = true;
  }

  update(frame: Frame): void {
    const { soul: its, group, move } = this;
    const { seat, world, creature } = its;
    const { dt, time, calm } = frame;
    const it = this.resident();
    const [small, turned] = SIZES[seat.land]!;
    const size = small * this.size;
    const since = it?.since ?? 99;
    const force = it?.force ?? 0;
    // Bumped into, it gives like jelly.
    const jelly = force * 0.34 * Math.exp(-4.2 * since) * Math.cos(since * 19) * (calm ? 0.4 : 1);
    const flat = seat.land === 'wheel' && since < 2 ? 0.5 * Math.exp(-6 * Math.max(0, since - 0.18)) : 0;
    const high = Math.max(0.25, 1 - jelly - flat - move.squash);
    group.position.set(seat.x + move.x, heightAt(seat.x, seat.y) + STAND_HIGH + move.up, seat.y + move.y);
    group.scale.set(size / Math.sqrt(high), size * high, size / Math.sqrt(high));
    const twirl = seat.land === 'box' && since < 1.3 ? since * 5.6 : 0;
    group.rotation.y = turned + move.turn + twirl;

    // You, as it sees you from up there.
    // As long as you are far away it looks about it, more this way than that.
    const { top } = frame.world;
    const far = clamp((Math.hypot(top.x - seat.x - move.x, top.y - seat.y - move.y) - 170) / 260, 0, 1);
    const [dx, dy] = [(top.x - seat.x - move.x) / size, (top.y + 620 * far - seat.y - move.y) / size];
    const [cos, sin] = [Math.cos(turned + move.turn), Math.sin(turned + move.turn)];
    Object.assign(world.top, {
      x: dx * cos - dy * sin,
      y: dx * sin + dy * cos,
      vx: top.vx,
      vy: top.vy,
      lift: top.lift,
    });
    world.boss.gaze = Math.atan2(world.top.y, world.top.x);
    if (world.boss.mood === 'freed') world.boss.since += dt;
    const mind = creature as Partial<Weaver> & { since?: number };
    if (seat.land === 'loom')
      mind.giggle = since < 1.4 ? 1.4 - since : Math.max(0, Math.sin(time * 0.7) - 0.9) * 6;
    if (seat.land === 'white') world.thrown = since < 1.2 ? since : -1;
    // Now and then Old Hum sees to his whiskers.
    this.greeting = (time * 0.09) % 1;
    let greets = seat.land === 'box' && this.greeting < 0.26 ? this.greeting / 0.26 : undefined;
    if (this.full > 0) greets = this.fill(this.full, time);
    const own: Frame = { ...frame, world, events: [], focus: { x: 0, y: 0 } };
    if (greets === undefined) delete own.greets;
    else own.greets = greets;
    // Whoever lives here has long been as it is now: it does not dry before your eyes.
    if (this.isNew)
      for (let i = 0; i < 24; i++) for (const part of this.parts) part.update({ ...own, dt: 0.1 });
    this.isNew = false;
    for (const part of this.parts) part.update(own);
  }

  /** Fuller and fuller, and more and more afraid of itself. Each does what it does when it is. */
  private fill(full: number, time: number): number | undefined {
    const { world, creature, seat } = this.soul;
    const { boss } = world;
    const shiver = Math.sin(time * 47 + seat.x) * 2.4 * full;
    this.group.position.x += shiver;
    this.group.scale.multiplyScalar(1 + 0.3 * full);
    boss.full = full;
    boss.mood = seat.land === 'white' ? 'asleep' : 'awake';
    switch (seat.land) {
      case 'white':
        return full > 0.5 ? 0.62 : 0.2;
      case 'garden': {
        const { flower } = creature as Bud;
        flower.mood = 'shut';
        for (const layer of flower.layers) layer.open = 1 - 0.8 * full;
        break;
      }
      case 'loom':
        (creature as Weaver).bare = 2;
        break;
      case 'wheel':
        Object.assign(creature as Lump, { mood: 'dizzy', since: 1 + full });
        break;
      case 'pool':
        Object.assign(creature as Gulp, { mood: 'choking', since: 1 });
        break;
      default:
        Object.assign(creature as Hum, { mood: 'reeling', since: 0.4 });
    }
    return undefined;
  }
}

function bodies(scene: THREE.Scene, { seat, creature }: Soul): Part[] {
  switch (seat.land) {
    case 'white':
      return [new Still(scene)];
    case 'garden': {
      const { flower } = creature as Bud;
      return [new Heart(scene, flower), new Petals(scene, flower)];
    }
    case 'loom': {
      const silk = new Silk(scene);
      return [new WeaverBody(scene, silk, creature as Weaver), silk];
    }
    case 'wheel':
      return [new LumpBody(scene, creature as Lump)];
    case 'pool':
      return [new GulpBody(scene, creature as Gulp)];
    default:
      return [new HumBody(scene, creature as Hum)];
  }
}
