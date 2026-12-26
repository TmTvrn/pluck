// Flowers that throw you. Roll into the cup, it gives under you for a blink, and up you go, the way you push. In the air
// nothing touches you and you can still steer; dash, and you dive. You come down in a splash of petals that bowls thieves over.
import { clamp, shortestTurn } from '../../math/index.ts';
import type { Vec } from '../../math/index.ts';
import type { Foe, Intent, World } from '../../white/model/index.ts';
import { outside } from '../../white/model/index.ts';
import { MOVE, addToChain, daze, hitFoe, tell } from '../../white/sim/index.ts';
import type { Cup, Toys } from './state.ts';
import { mindOf } from './state.ts';
import { blowAt } from './winds.ts';
import { BUD, CUP, GARDENER, WIND } from './tuning.ts';

const isRooted = ({ kind }: Foe): boolean => kind === 'pod' || kind === 'sneezer' || kind === 'kite';

export function updateCups(world: World, toys: Toys, intent: Intent, dt: number): void {
  const { top } = world;
  toys.landed = undefined;
  if (toys.flight) fly(world, toys, intent, dt);
  // Up in the air, or lying down, no cup can take you.
  for (const cup of toys.cups) {
    cup.rest = Math.max(0, cup.rest - dt);
    cup.flung = Math.max(0, cup.flung - dt / 0.9);
    if (!cup.isOpen && cup.held < 0) continue;
    takeThieves(world, toys, cup);
    if (top.lift || top.down >= 0 || world.thrown >= 0) {
      cup.held = -1;
      continue;
    }
    const away = Math.hypot(top.x - cup.x, top.y - cup.y);
    if (cup.held >= 0) hold(world, toys, cup, intent, dt);
    // It wants to be rolled into anew, but out of its middle is enough.
    else if (away > CUP.takes + (cup.rest > 0 ? 48 : 12)) cup.isLeft = true;
    else if (away < CUP.takes && cup.isLeft && cup.rest <= 0 && top.ram <= 0) {
      const isFast = Math.hypot(top.vx, top.vy) > CUP.fast || top.dashing > 0;
      Object.assign(cup, { held: 0, isLeft: false, isFast });
      cup.came = Math.hypot(top.vx, top.vy) > 40 ? Math.atan2(top.vy, top.vx) : top.aim;
      tell(world, 'cup', cup.x, cup.y, { size: clamp(Math.hypot(top.vx, top.vy) / 900, 0.3, 1) });
    }
  }
}

function hold(world: World, toys: Toys, cup: Cup, { x, y }: Intent, dt: number): void {
  const { top } = world;
  const push = Math.hypot(x, y);
  const isPushing = push > 0.15;
  const way = isPushing ? Math.atan2(y, x) : cup.came;
  cup.held += dt;
  const far = cup.isFast ? CUP.farther : CUP.far;
  // Changed your mind: out you roll, the way you push. Unless a thief is there, or the Bud: then that is whom you mean.
  const isBack = isPushing && !cup.isRim && Math.cos(way - cup.came) < CUP.refuse;
  if (isBack && !aimToss(world, toys, cup, way, isPushing, far).prey) {
    [top.vx, top.vy] = [(x / push) * MOVE.cruise, (y / push) * MOVE.cruise];
    Object.assign(cup, { held: -1, rest: CUP.rests });
    return;
  }
  // You sink into its middle instead of rolling on.
  const share = 1 - Math.exp(-18 * dt);
  top.x += (cup.x - top.x) * share - top.vx * dt;
  top.y += (cup.y - top.y) * share - top.vy * dt;
  if (cup.held >= CUP.holds) toss(world, toys, cup, way, isPushing, far);
}

/** Where a throw comes down, whether it was aimed there, and at which thief. */
type Aimed = Vec & { isAimed: boolean; prey?: Foe };

/** Where a throw that way comes down: on a thief, in the next cup, at the place it likes best, or simply that far off. */
export function aimToss(
  world: World,
  toys: Toys,
  cup: Cup,
  way: number,
  isPushing: boolean,
  far: number,
): Aimed {
  const roomy = (at: Vec): boolean => outside(at.x, at.y) < -MOVE.r - 8;
  let best: Aimed = { x: cup.x, y: cup.y, isAimed: true };
  let cost = Infinity;
  const consider = ({ x, y }: Vec, off: number, extra: number, prey?: Foe): void => {
    const [dx, dy] = [x - cup.x, y - cup.y];
    const away = Math.hypot(dx, dy);
    const turn = Math.abs(shortestTurn(way, Math.atan2(dy, dx)));
    if (turn > off || away < CUP.helpNear || away > CUP.helpFar) return;
    const costs = turn * 700 + Math.abs(away - far) * 0.5 + extra;
    if (costs < cost && roomy({ x, y }))
      [best, cost] = [{ x, y, isAimed: true, ...(prey && { prey }) }, costs];
  };
  for (const foe of world.foes) if (foe.life > 0) consider(foe, CUP.help, 0, foe);
  // The flowers at the rim only ever mean one thing.
  if (cup.isRim) return { x: 0, y: 0, isAimed: true };
  if (cost < Infinity) return best;
  if (cup.to) consider(cup.to, isPushing ? CUP.likes : 2.2, -400);
  for (const other of toys.cups) if (other !== cup && other.isOpen) consider(other, 0.34, 60);
  if (cost < Infinity) return best;
  // Nothing there: that far, or a little to the side, wherever there is floor.
  for (let step = 0; step <= 14; step++)
    for (const side of step ? [1, -1] : [1])
      for (const reach of [1, 0.75, 0.5]) {
        const angle = way + side * step * 0.22;
        const at = { x: cup.x + Math.cos(angle) * far * reach, y: cup.y + Math.sin(angle) * far * reach };
        if (outside(at.x, at.y) < -60) return { ...at, isAimed: false };
      }
  return { x: cup.x, y: cup.y, isAimed: false };
}

function toss(world: World, toys: Toys, cup: Cup, way: number, isPushing: boolean, far: number): void {
  const { top } = world;
  const { isAimed, prey, ...to } = aimToss(world, toys, cup, way, isPushing, far);
  const [dx, dy] = [to.x - cup.x, to.y - cup.y];
  const lasts = CUP.up + Math.hypot(dx, dy) * CUP.perUnit;
  toys.hops++;
  toys.flight = {
    from: { x: cup.x, y: cup.y },
    to,
    isAimed,
    ...(prey && { prey }),
    since: 0,
    lasts,
    dives: 0,
    hops: toys.hops,
  };
  Object.assign(cup, { held: -1, rest: cup.isRim ? BUD.rimRests : CUP.rests, flung: 1 });
  Object.assign(top, { x: cup.x, y: cup.y, vx: dx / lasts, vy: dy / lasts, groove: -1, dashing: 0, lift: 1 });
  top.safe = Math.max(top.safe, 0.2);
  top.spin = Math.min(1, top.spin + 0.12);
  top.dashRest = 0;
  // From flower to flower without touching the ground.
  if (toys.hops > 1) addToChain(world);
  tell(world, 'toss', cup.x, cup.y, {
    angle: Math.atan2(dy, dx),
    size: far > CUP.far ? 1 : 0.7,
    n: toys.hops,
  });
}

function fly(world: World, toys: Toys, { x, y, dash }: Intent, dt: number): void {
  const { top } = world;
  const flight = toys.flight!;
  if (top.down >= 0 || world.phase !== 'play') {
    toys.flight = undefined;
    top.lift = 0;
    return;
  }
  flight.since += dt;
  const push = Math.hypot(x, y);
  // Up there you still steer. The place you will come down on always has floor.
  if (push > 0.15 && !flight.dives) {
    const [sx, sy] = [(x / push) * CUP.steer * dt, (y / push) * CUP.steer * dt];
    const { to } = flight;
    const [ux, uy] = [top.vx, top.vy];
    const fast = Math.hypot(ux, uy) || 1;
    const agrees = (ux * x + uy * y) / fast / push;
    if (flight.isAimed && agrees < 0.5) flight.isAimed = false;
    // Pushing on the way you fly adds little, and nothing to a throw that was aimed: you would fly past. Back or aside, a lot.
    const share = flight.isAimed ? 0 : agrees > 0.8 ? 0.35 : 1;
    if (outside(to.x + sx * share, to.y + sy * share) < -MOVE.r - 10)
      Object.assign(to, { x: to.x + sx * share, y: to.y + sy * share });
  }
  const { prey } = flight;
  if (flight.isAimed && prey && prey.life > 0 && !flight.dives) {
    const [dx, dy] = [prey.x - flight.to.x, prey.y - flight.to.y];
    const share = Math.min(1, (CUP.follows * dt) / (Math.hypot(dx, dy) || 1));
    if (outside(flight.to.x + dx * share, flight.to.y + dy * share) < -MOVE.r - 8)
      Object.assign(flight.to, { x: flight.to.x + dx * share, y: flight.to.y + dy * share });
  }
  for (const wind of toys.winds) {
    const blow = blowAt(wind, top.x, top.y);
    if (!blow || flight.dives || flight.isAimed) continue;
    const by = WIND.motes * blow.strength * dt;
    if (outside(flight.to.x + blow.tx * by, flight.to.y + blow.ty * by) < -MOVE.r - 10)
      Object.assign(flight.to, { x: flight.to.x + blow.tx * by, y: flight.to.y + blow.ty * by });
  }
  if (dash && !flight.dives && flight.since > 0.12) dive(world, flight, x, y);
  // What is left of the way in what is left of the time.
  const left = Math.max(dt, flight.lasts - flight.since);
  top.vx = (flight.to.x - top.x) / left;
  top.vy = (flight.to.y - top.y) / left;
  top.x += top.vx * dt;
  top.y += top.vy * dt;
  const t = Math.min(1, flight.since / flight.lasts);
  top.lift = flight.dives ? Math.max(1, flight.dives * (1 - t * t)) : Math.max(1, 4 * CUP.high * t * (1 - t));
  top.safe = Math.max(top.safe, 0.2);
  if (flight.since >= flight.lasts) land(world, toys);
}

/** Straight down: on the nearest thief below you, or where you are. */
function dive(world: World, flight: NonNullable<Toys['flight']>, x: number, y: number): void {
  const { top } = world;
  const ahead = { x: top.x + top.vx * CUP.dive + x * 40, y: top.y + top.vy * CUP.dive + y * 40 };
  let nearest = CUP.diveFinds;
  let to = outside(ahead.x, ahead.y) < -MOVE.r - 10 ? ahead : flight.to;
  for (const foe of world.foes) {
    const away = Math.hypot(foe.x - ahead.x, foe.y - ahead.y);
    if (foe.life <= 0 || away > nearest) continue;
    [to, nearest] = [{ x: foe.x, y: foe.y }, away];
  }
  const { boss } = world;
  if (boss.mood !== 'asleep' && boss.mood !== 'freed' && Math.hypot(ahead.x, ahead.y) < CUP.diveFinds + 60)
    to = { x: 0, y: 0 };
  // Over a hedge there is nowhere to dive to: you go on to where you were going.
  const isFar = Math.hypot(to.x - top.x, to.y - top.y) > 330;
  Object.assign(flight, {
    to: { ...to },
    dives: Math.max(40, top.lift ?? 0),
    since: 0,
    lasts: isFar ? 0.24 : CUP.dive,
  });
  tell(world, 'dash', top.x, top.y, { angle: Math.atan2(to.y - top.y, to.x - top.x), size: 1 });
}

/** Down in a splash of petals: whoever stands there is bowled over, and harder if you dived. */
function land(world: World, toys: Toys): void {
  const { top } = world;
  const isDive = toys.flight!.dives > 0;
  const { hops } = toys.flight!;
  toys.flight = undefined;
  const speed = Math.hypot(top.vx, top.vy) || 1;
  const keeps = Math.min(speed, isDive ? 120 : CUP.leaves) / speed;
  Object.assign(top, { lift: 0, vx: top.vx * keeps, vy: top.vy * keeps, dashRest: 0 });
  top.safe = Math.max(top.safe, CUP.safe);
  const r = isDive ? CUP.diveSplash : CUP.splash;
  toys.landed = { x: top.x, y: top.y, isDive, r };
  tell(world, 'land', top.x, top.y, { size: isDive ? 1 : 0.6, n: hops });
  let felled = 0;
  for (const foe of [...world.foes]) {
    if (foe.life <= 0 || foe.mood === 'rising') continue;
    const away = Math.hypot(foe.x - top.x, foe.y - top.y);
    if (away > r + foe.r) continue;
    fell(world, toys, foe, top, isDive || away < 70);
    felled++;
  }
  const inCup = toys.cups.some((cup) => cup.isOpen && Math.hypot(cup.x - top.x, cup.y - top.y) < CUP.takes);
  if (!inCup) toys.hops = 0;
  if (felled > 1) addToChain(world);
}

/** One of them, right under the splash. */
function fell(world: World, toys: Toys, foe: Foe, from: Vec, isFull: boolean): void {
  const [dx, dy] = [foe.x - from.x, foe.y - from.y];
  const away = Math.hypot(dx, dy) || 1;
  const [nx, ny] = away > 1 ? [dx / away, dy / away] : [1, 0];
  if (foe.kind === 'sneezer' && isFull) {
    // Right on top of the puffball: all of it comes out at once.
    tell(world, 'sneeze', foe.x, foe.y, { size: 1 });
    return hitFoe(world, foe, foe.life);
  }
  if (!isRooted(foe)) {
    foe.vx = nx * CUP.bowls;
    foe.vy = ny * CUP.bowls;
    if (foe.kind === 'gardener') flip(world, toys, foe);
    else daze(foe);
  }
  hitFoe(world, foe, isFull ? CUP.diveHit : CUP.hit);
}

/** A gardener thrown in the air lands on its back, belly up. */
export function flip(world: World, toys: Toys, foe: Foe): void {
  const mind = mindOf(toys, foe.id);
  Object.assign(mind, { tossed: 0, isKicked: false });
  daze(foe, GARDENER.tossed);
  tell(world, 'toss', foe.x, foe.y, { size: 0.4 });
}

/** A thief that tumbles in is thrown as well, at the next thief if there is one. */
function takeThieves(world: World, toys: Toys, cup: Cup): void {
  if (cup.rest > 0) return;
  for (const foe of world.foes) {
    if (isRooted(foe) || foe.life <= 0 || (foe.mood !== 'dizzy' && foe.mood !== 'charging')) continue;
    if (Math.hypot(foe.x - cup.x, foe.y - cup.y) > CUP.r * 0.8) continue;
    const speed = Math.hypot(foe.vx, foe.vy);
    if (speed < 120) continue;
    let way = Math.atan2(foe.vy, foe.vx);
    let nearest = 640;
    for (const other of world.foes) {
      const away = Math.hypot(other.x - foe.x, other.y - foe.y);
      if (other === foe || other.life <= 0 || other.kind === 'kite' || away > nearest || away < 90) continue;
      [way, nearest] = [Math.atan2(other.y - foe.y, other.x - foe.x), away];
    }
    foe.vx = Math.cos(way) * CUP.flings;
    foe.vy = Math.sin(way) * CUP.flings;
    if (foe.kind === 'gardener') flip(world, toys, foe);
    else daze(foe);
    addToChain(world);
    Object.assign(cup, { rest: CUP.rests, flung: 1 });
    tell(world, 'toss', cup.x, cup.y, { angle: way, size: 0.5 });
    return;
  }
}
