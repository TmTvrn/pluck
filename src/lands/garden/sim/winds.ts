// Ribbons of warm wind, full of pollen. They carry you, thieves and shots along their bends. Pushing against one always
// wins at once: then it does nothing to you at all.
import { clamp, shortestTurn } from '../../../math/index.ts';
import type { Intent, World } from '../../../engine/model/index.ts';
import type { Toys, Wind } from './state.ts';
import { WIND } from './tuning.ts';

export interface Blow {
  /** The way it goes here, how far off its middle you are and to which side, and 0..1 how strong it is. */
  tx: number;
  ty: number;
  off: number;
  strength: number;
  /** Units along it. */
  along: number;
}

/** What a wind does at a point, if it blows there. */
export function blowAt(wind: Wind, x: number, y: number, room = 0): Blow | undefined {
  const [x0, y0, x1, y1] = wind.box;
  if (x < x0 - room || x > x1 + room || y < y0 - room || y > y1 + room || wind.strength < 0.05)
    return undefined;
  let nearest = Infinity;
  let at = 0;
  wind.points.forEach((p, i) => {
    const away = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (away < nearest) [nearest, at] = [away, i];
  });
  const { x: px, y: py, tx, ty } = wind.points[at]!;
  const [dx, dy] = [x - px, y - py];
  const off = dx * -ty + dy * tx;
  const past = dx * tx + dy * ty;
  const reach = wind.half + room;
  if (Math.abs(off) > reach || Math.abs(past) > wind.step + room) return undefined;
  const soft = clamp((reach - Math.abs(off)) / (wind.half * 0.45), 0, 1);
  const { way } = wind;
  return {
    tx: tx * way,
    ty: ty * way,
    off: off * way,
    strength: wind.strength * soft,
    along: at * wind.step + past,
  };
}

export function updateWinds(world: World, toys: Toys, { x, y }: Intent, dt: number): void {
  for (const wind of toys.winds) wind.drift += wind.way * wind.strength * WIND.ride * 0.55 * dt;
  carryYou(world, toys, x, y, dt);
  for (let i = 0; i < toys.winds.length; i++) {
    const wind = toys.winds[i]!;
    if (wind.strength < 0.05) continue;
    carryShots(world, toys, wind, i, dt);
    for (const foe of world.foes) {
      const blow = foe.mood === 'rising' ? undefined : blowAt(wind, foe.x, foe.y);
      if (!blow || foe.home === undefined) continue;
      const { tx, ty, strength } = blow;
      if (foe.mood === 'dizzy' || foe.mood === 'charging') {
        // Out of control: swept along. Their own speed is left alone if it is higher.
        const lacks = WIND.sweeps * strength - (foe.vx * tx + foe.vy * ty);
        if (lacks <= 0) continue;
        foe.vx += tx * Math.min(lacks, 2200 * dt);
        foe.vy += ty * Math.min(lacks, 2200 * dt);
      } else if (foe.kind !== 'pod' && foe.kind !== 'sneezer' && foe.kind !== 'kite') {
        foe.x += tx * WIND.leans * strength * dt;
        foe.y += ty * WIND.leans * strength * dt;
      }
    }
  }
}

function carryYou({ top }: World, toys: Toys, px: number, py: number, dt: number): void {
  toys.inside = -1;
  toys.isRiding = false;
  if (top.down >= 0 || top.lift || top.groove >= 0) return;
  const push = Math.hypot(px, py);
  const [nx, ny] = push > 0.15 ? [px / push, py / push] : [0, 0];
  for (let i = 0; i < toys.winds.length; i++) {
    const blow = blowAt(toys.winds[i]!, top.x, top.y);
    if (!blow) continue;
    toys.inside = i;
    const { tx, ty, off, strength } = blow;
    // Nor does it get in the way of a dash across it.
    if (nx * tx + ny * ty < WIND.against || top.ram > 0) continue;
    if (top.dashing > 0 && Math.abs(nx * -ty + ny * tx) > 0.5) continue;
    toys.isRiding = true;
    const along = top.vx * tx + top.vy * ty;
    const lacks = WIND.ride * strength - along;
    if (lacks > 0) {
      const gain = Math.min(lacks, WIND.gain * strength * dt);
      top.vx += tx * gain;
      top.vy += ty * gain;
    }
    top.spin = Math.min(1, top.spin + WIND.spin * strength * dt);
    // It keeps you in its middle and round its bends, unless you steer out of it.
    const across = nx * -ty + ny * tx;
    if (Math.abs(across) > 0.5 || top.dashing > 0) return;
    const side = top.vx * -ty + top.vy * tx;
    const change = (-off * WIND.centre - side) * (1 - Math.exp(-WIND.settle * strength * dt));
    top.vx += -ty * change;
    top.vy += tx * change;
    const draw = -off * WIND.draws * strength * dt;
    top.x += -ty * draw;
    top.y += tx * draw;
    return;
  }
}

function carryShots(world: World, toys: Toys, wind: Wind, index: number, dt: number): void {
  for (const shot of world.shots) {
    if (shot.kind === 'comet' || shot.kind === 'chip') continue;
    const isYours = shot.kind === 'bolt' || shot.kind === 'thrown';
    if (isYours && shot.age > WIND.bolts) continue;
    const blow = blowAt(wind, shot.x, shot.y, 10);
    if (!blow) continue;
    const { tx, ty, off, strength } = blow;
    // Whatever you fire in the wind is up there with you.
    const isFresh = isYours && shot.age < 0.02 && toys.inside === index;
    if (isFresh) toys.lifted.add(shot);
    if (shot.kind !== 'mote' && wind.isBud) continue;
    if (shot.kind === 'mote') {
      // They fly themselves; it only drifts them along.
      shot.x += tx * WIND.motes * strength * dt;
      shot.y += ty * WIND.motes * strength * dt;
      continue;
    }
    const speed = Math.hypot(shot.vx, shot.vy) || 1;
    const lean = clamp(-off / wind.half, -1, 1) * 0.55;
    const wanted = Math.atan2(ty + tx * lean, tx - ty * lean);
    const heading = Math.atan2(shot.vy, shot.vx);
    const turn = shortestTurn(heading, wanted);
    // Fired while you ride it, a bolt goes with the wind from the start.
    if (isYours) {
      // It lifts what goes its way. What crosses it flies straight on underneath.
      if (Math.abs(shortestTurn(heading, Math.atan2(ty, tx))) > WIND.lifts) continue;
      toys.lifted.add(shot);
    }
    const most = (WIND.bend + speed * WIND.bendPer) * strength * dt;
    const next = heading + (isFresh ? turn : clamp(turn, -most, most));
    const fast = isYours ? speed : Math.max(speed, Math.min(speed + 300 * dt, WIND.pellets));
    shot.vx = Math.cos(next) * fast;
    shot.vy = Math.sin(next) * fast;
  }
}
