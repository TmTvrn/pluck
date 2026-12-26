// The floor that turns. It carries you a little and thieves altogether. Run round its rim and it turns with you; run long
// enough and everything on it loses its hold and flies: that is what this land is about.
import { clamp } from '../../../math/index.ts';
import type { World } from '../../../engine/model/index.ts';
import { GROOVES } from '../../../engine/model/index.ts';
import { daze, hitFoe, isRooted, tell } from '../../../engine/sim/index.ts';
import type { Wheel, Works } from './state.ts';
import { WHEEL } from './tuning.ts';

export const isOn = ({ x, y, r0, r }: Wheel, px: number, py: number): boolean => {
  const away = Math.hypot(px - x, py - y);
  return away < r && away >= r0;
};

export function updateWheels(world: World, works: Works, dt: number): void {
  const { top } = world;
  const { wheels } = works;
  for (const wheel of wheels) wheel.held = 0;
  for (const foe of world.foes)
    if (foe.kind === 'clinger' && foe.life > 0 && foe.mood !== 'rising' && foe.mood !== 'dizzy') {
      const on = wheels.find((wheel) => isOn(wheel, foe.x, foe.y));
      if (on) on.held++;
    }
  for (const wheel of wheels) {
    if (wheel.gear !== undefined) continue;
    // Holding a wheel in the middle of a train of gears holds them all.
    const held = wheel.held + wheels.reduce((n, w) => n + (wheels[w.gear ?? -1] === wheel ? w.held : 0), 0);
    drive(world, wheel, held, dt);
  }
  for (const wheel of wheels) {
    const by = wheel.gear === undefined ? undefined : wheels[wheel.gear]!;
    if (by) wheel.speed = (-by.speed * by.r) / wheel.r;
    wheel.turn += wheel.speed * dt;
    wheel.flung = Math.max(0, wheel.flung - 1.6 * dt);
    wheel.share = clamp((Math.abs(wheel.speed) * wheel.r) / WHEEL.whirls, 0, 1);
    carryThieves(world, wheel, wheel.speed * dt);
  }
  for (const wheel of wheels) if (wheel.gear === undefined && wheel.share >= 1) fling(world, works, wheel);
  carryYou(works, top, dt);
}

function drive({ top }: World, wheel: Wheel, held: number, dt: number): void {
  const isDriven = top.groove >= 0 && top.groove === wheel.groove && top.down < 0;
  if (!isDriven) {
    wheel.speed += (wheel.rest - wheel.speed) * (1 - Math.exp(-WHEEL.calm * dt));
    return;
  }
  const { r } = GROOVES[top.groove]!;
  const [dx, dy] = [top.x - wheel.x, top.y - wheel.y];
  const yours = (dx * top.vy - dy * top.vx) / (Math.hypot(dx, dy) || 1);
  // As fast as you or a little faster, rim against rim.
  const most = (WHEEL.whirls / wheel.r) * (held ? WHEEL.heldMost : 1.05);
  const wanted = clamp((yours / r) * WHEEL.ahead * (442 / r) ** 0.25, -most, most);
  const step = ((WHEEL.drive * 400) / wheel.r) * wheel.gives * (held ? WHEEL.held : 1) * dt;
  wheel.speed += clamp(wanted - wheel.speed, -step, step);
}

function carryThieves(world: World, wheel: Wheel, turn: number): void {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const carry = (at: { x: number; y: number }): void => {
    const [dx, dy] = [at.x - wheel.x, at.y - wheel.y];
    [at.x, at.y] = [wheel.x + dx * cos - dy * sin, wheel.y + dx * sin + dy * cos];
  };
  for (const foe of world.foes) {
    if (!isOn(wheel, foe.x, foe.y)) continue;
    // One that slides about has lost its hold already.
    if (foe.mood === 'dizzy' && !isRooted(foe)) continue;
    carry(foe);
    foe.angle += turn;
    if (isOn(wheel, foe.home.x, foe.home.y)) carry(foe.home);
  }
  for (const blade of world.loose) if (isOn(wheel, blade.x, blade.y)) carry(blade);
}

/** Round and round and off they go. */
function fling(world: World, works: Works, wheel: Wheel): void {
  const train = works.wheels.filter((w) => w === wheel || works.wheels[w.gear ?? -1] === wheel);
  let count = 0;
  for (const each of train) {
    for (const foe of world.foes) {
      if (foe.life <= 0 || foe.mood === 'rising' || !isOn(each, foe.x, foe.y)) continue;
      count++;
      const [dx, dy] = [foe.x - each.x, foe.y - each.y];
      const away = Math.hypot(dx, dy) || 1;
      const [nx, ny] = [dx / away, dy / away];
      if (!isRooted(foe)) {
        const on = each.speed * each.r * WHEEL.on;
        foe.vx = nx * WHEEL.out - ny * on;
        foe.vy = ny * WHEEL.out + nx * on;
      }
      daze(foe);
      hitFoe(world, foe, WHEEL.hurts);
    }
    each.flung = 1;
    tell(world, 'whirl', each.x, each.y, { size: each.r, n: count, angle: Math.sign(each.speed) });
    each.speed *= WHEEL.left;
  }
  world.top.spin = Math.min(1, world.top.spin + 0.12);
}

/** You are light on your point: it takes you along by half, and what it gave you is yours when you leave. */
function carryYou(works: Works, top: World['top'], dt: number): void {
  const before = works.riding;
  const isFree = top.down < 0 && top.groove < 0 && !top.lift;
  works.riding = isFree ? works.wheels.findIndex((wheel) => isOn(wheel, top.x, top.y)) : -1;
  if (works.riding !== before) {
    const [left, came] = [works.wheels[before], works.wheels[works.riding]];
    // Momentum stays what it was, seen from the ground.
    for (const [wheel, way] of [
      [left, 1],
      [came, -0.6],
    ] as const) {
      if (!wheel || top.down >= 0) continue;
      top.vx += -(top.y - wheel.y) * wheel.speed * WHEEL.grip * way;
      top.vy += (top.x - wheel.x) * wheel.speed * WHEEL.grip * way;
    }
  }
  const wheel = works.wheels[works.riding];
  if (!wheel) return;
  const turn = wheel.speed * WHEEL.grip * dt;
  const [dx, dy] = [top.x - wheel.x, top.y - wheel.y];
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  [top.x, top.y] = [wheel.x + dx * cos - dy * sin, wheel.y + dx * sin + dy * cos];
}
