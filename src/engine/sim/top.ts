// How you move. The one rule above all others: whatever you are doing, pushing a way takes you that way at once.
import { clamp, shortestTurn } from '../../math/index.ts';
import type { Vec } from '../../math/index.ts';
import type { Intent, Top, World } from '../model/index.ts';
import { GROOVES, GROOVE_HALF, RESTS, outside } from '../model/index.ts';
import { winds } from './hooks.ts';
import { paintAt } from './paint.ts';
import { isTheirs, tell } from './shared.ts';
import { FIGHT, GROOVE, MOVE, RAM, RISE } from './tuning.ts';

export function makeTop({ x, y }: Vec): Top {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    aim: -Math.PI / 2,
    turn: 0,
    spin: 0.5,
    blades: [true, true, true, true, true, true],
    held: 0,
    isOpen: false,
    groove: -1,
    dashing: 0,
    charge: 0,
    ram: 0,
    dashRest: 0,
    safe: 0,
    lift: 0,
    shootRest: 0,
    down: -1,
    rest: 0,
  };
}

export function updateTop(world: World, intent: Intent, dt: number): void {
  const { top } = world;
  for (const key of ['dashing', 'ram', 'dashRest', 'safe', 'shootRest'] as const)
    top[key] = Math.max(0, top[key] - dt);
  if (top.down >= 0) {
    top.down += dt;
    if (top.down > RISE.after) rise(world);
    return;
  }
  // Thrown into the air by something of this land, which also brings you down.
  if (top.lift > 0) return updateSpin(world, dt);
  const length = Math.hypot(intent.x, intent.y);
  const isPushing = length > 0.15;
  const push = isPushing ? { x: intent.x / length, y: intent.y / length } : { x: 0, y: 0 };

  if (intent.dash && top.dashRest <= 0) dash(world, push, isPushing);
  if (top.dashing > 0) {
    if (isPushing) carveDash(top, push, dt);
  } else {
    const wasGroove = top.groove;
    top.groove = findGroove(top, push);
    if (top.groove >= 0 && wasGroove < 0) {
      const speed = Math.hypot(top.vx, top.vy);
      tell(world, 'groove-in', top.x, top.y, {
        angle: Math.atan2(top.vy, top.vx),
        size: clamp(speed / GROOVE.run, 0.2, 1),
      });
    }
    if (top.groove >= 0) whirl(top, push, isPushing, dt);
    else if (isPushing) steer(top, push, dt);
    else coast(top, dt);
  }
  windUp(world, dt);
  limit(top);
  top.x += top.vx * dt;
  top.y += top.vy * dt;
  if (top.dashing <= 0 && top.groove < 0 && !intent.hold) poppyDraw(world, push, dt);
  stayOnLand(world);
  updateSpin(world, dt);
  RESTS.forEach((rest, i) => {
    if (Math.hypot(top.x - rest.x, top.y - rest.y) < 240) top.rest = i;
  });
}

/** Whirling loads you. It holds for a moment after you leave the groove, so that turning inward first costs nothing. */
function windUp(world: World, dt: number): void {
  const { top } = world;
  // A charm may wind you up without one.
  const elsewhere = top.groove < 0 && top.ram <= 0 ? winds(world) : 0;
  if (top.groove < 0 && !elsewhere) {
    top.charge = top.charge > 1 ? top.charge - dt / RAM.keep : Math.max(0, top.charge - 3 * dt);
    return;
  }
  const isLoaded = top.charge > 1;
  top.charge += ((elsewhere || 1) * dt) / RAM.wind;
  if (top.charge < 1 && !isLoaded) return;
  top.charge = 2;
  if (!isLoaded) tell(world, 'charged', top.x, top.y);
}

/** Where a loaded slingshot goes: the heart, when that is roughly where you push, or when you push nowhere. */
function findHeart({ top, boss }: World, push: Vec, isPushing: boolean): Vec | undefined {
  if (boss.mood === 'asleep' || boss.mood === 'drinking' || boss.mood === 'freed') return undefined;
  const [dx, dy] = [boss.x - top.x, boss.y - top.y];
  const away = Math.hypot(dx, dy) || 1;
  if (away > 800) return undefined;
  const off = isPushing ? Math.abs(shortestTurn(Math.atan2(push.y, push.x), Math.atan2(dy, dx))) : 0;
  return off < RAM.help ? { x: dx / away, y: dy / away } : undefined;
}

export function carveDash(top: Pick<Top, 'vx' | 'vy'>, push: Vec, dt: number): void {
  const speed = Math.hypot(top.vx, top.vy);
  if (speed < 1) return;
  const heading = Math.atan2(top.vy, top.vx);
  const turn = shortestTurn(heading, Math.atan2(push.y, push.x));
  // Subtle lean during a dash keeps it alive without stealing its commitment.
  const next = heading + clamp(turn, -MOVE.turn * 0.3 * dt, MOVE.turn * 0.3 * dt);
  top.vx = Math.cos(next) * speed;
  top.vy = Math.sin(next) * speed;
}

/** Push somewhere and go there, keeping what speed you have. */
export function steer(top: Pick<Top, 'vx' | 'vy'>, push: Vec, dt: number): void {
  const speed = Math.hypot(top.vx, top.vy);
  const agree = speed > 1 ? (top.vx * push.x + top.vy * push.y) / speed : 1;
  if (speed > MOVE.cruise && agree > -0.35) {
    // Fast: turn the momentum and keep the speed.
    const heading = Math.atan2(top.vy, top.vx);
    const turn = shortestTurn(heading, Math.atan2(push.y, push.x));
    const next = heading + clamp(turn, -MOVE.turn * dt, MOVE.turn * dt);
    const left = MOVE.cruise + (speed - MOVE.cruise) * Math.exp(-MOVE.bleed * dt);
    top.vx = Math.cos(next) * left;
    top.vy = Math.sin(next) * left;
    return;
  }
  const dx = push.x * MOVE.cruise - top.vx;
  const dy = push.y * MOVE.cruise - top.vy;
  const step = ((agree < 0 ? MOVE.reverse : MOVE.start) * dt) / (Math.hypot(dx, dy) || 1);
  top.vx += dx * Math.min(1, step);
  top.vy += dy * Math.min(1, step);
}

function coast(top: Top, dt: number): void {
  const speed = Math.hypot(top.vx, top.vy);
  if (speed < 1) {
    top.vx = top.vy = 0;
    return;
  }
  // Above cruise, glide across the glaze instead of braking hard; below cruise, settle crisply.
  const drop =
    speed > MOVE.cruise
      ? (speed - MOVE.cruise) * (1 - Math.exp(-MOVE.bleed * 1.35 * dt)) + MOVE.stop * 0.55 * dt
      : MOVE.stop * dt;
  const left = Math.max(0, speed - drop) / speed;
  top.vx *= left;
  top.vy *= left;
}

/** Which groove has you: only if you are moving along it, and not pushing across it. */
function findGroove(top: Top, push: Vec): number {
  return GROOVES.findIndex((groove) => {
    const dx = top.x - groove.x;
    const dy = top.y - groove.y;
    const away = Math.hypot(dx, dy) || 1;
    if (Math.abs(away - groove.r) > GROOVE_HALF) return false;
    const across = (push.x * dx + push.y * dy) / away;
    if (Math.abs(across) > GROOVE.escape) return false;
    return Math.abs(top.vy * dx - top.vx * dy) / away > 160;
  });
}

/** Round and round: hands-off holds a steady cruise; leaning forward surges, pushing back whip-reverses. */
function whirl(top: Top, push: Vec, isPushing: boolean, dt: number): void {
  const groove = GROOVES[top.groove]!;
  const dx = top.x - groove.x;
  const dy = top.y - groove.y;
  const away = Math.hypot(dx, dy) || 1;
  const way = top.vy * dx - top.vx * dy > 0 ? 1 : -1;
  const along = { x: (-dy / away) * way, y: (dx / away) * way };
  const pushAlong = push.x * along.x + push.y * along.y;
  let speed = Math.hypot(top.vx, top.vy);
  if (isPushing && pushAlong < -0.3) {
    // Whip-reverse along the trough so you can dodge a locked lane without drifting off the groove.
    const nextSpeed = Math.max(0, speed - GROOVE.whipBrake * dt);
    top.vx = along.x * nextSpeed;
    top.vy = along.y * nextSpeed;
    const radial = (top.vx * dx + top.vy * dy) / away;
    const pull = clamp((groove.r - away) * 55 - radial * 6, -GROOVE.centre, GROOVE.centre) * dt;
    top.vx += (dx / away) * pull;
    top.vy += (dy / away) * pull;
    return;
  }
  const leaning = isPushing && pushAlong > 0.2;
  const target = leaning ? GROOVE.run : GROOVE.cruise;
  if (speed < target) {
    const gain = GROOVE.gain + (leaning ? GROOVE.leanGain * pushAlong : 0);
    speed = Math.min(target, speed + gain * dt);
  } else {
    speed = target + (speed - target) * Math.exp(-MOVE.bleed * 0.7 * dt);
  }
  const heading = Math.atan2(top.vy, top.vx);
  const turn = shortestTurn(heading, Math.atan2(along.y, along.x));
  const next = heading + (speed / away) * way * dt + turn * (1 - Math.exp(-GROOVE.follow * dt));
  top.vx = Math.cos(next) * speed;
  top.vy = Math.sin(next) * speed;
  // Damped centring seats the top smoothly into the trough of the groove.
  const radial = (top.vx * dx + top.vy * dy) / away;
  const pull = clamp((groove.r - away) * 55 - radial * 6, -GROOVE.centre, GROOVE.centre) * dt;
  top.vx += (dx / away) * pull;
  top.vy += (dy / away) * pull;
}

function dash(world: World, push: Vec, isPushing: boolean): void {
  const { top } = world;
  const speed = Math.hypot(top.vx, top.vy);
  const isRam = top.charge > 1;
  const heart = isRam ? findHeart(world, push, isPushing) : undefined;
  const way = heart
    ? heart
    : isPushing
      ? push
      : speed > 30
        ? { x: top.vx / speed, y: top.vy / speed }
        : { x: Math.cos(top.aim), y: Math.sin(top.aim) };
  const isSling = isRam || top.groove >= 0;
  // Slingshot rewards the speed you built while whirling round.
  const charge = isSling ? clamp((speed - MOVE.cruise * 0.7) / (GROOVE.run - MOVE.cruise * 0.7), 0.25, 1) : 0;
  const fast = Math.max(
    isRam ? RAM.speed : MOVE.dash,
    isSling ? speed + GROOVE.sling * (0.45 + 0.55 * charge) : 0,
  );
  top.vx = way.x * fast;
  top.vy = way.y * fast;
  top.dashing = isRam ? RAM.lasts : isSling ? MOVE.dashTime * 1.25 : MOVE.dashTime;
  top.ram = isRam ? RAM.lasts : 0;
  top.charge = 0;
  top.dashRest = MOVE.dashRest;
  top.safe = Math.max(top.safe, top.dashing + 0.05);
  if (isSling) top.spin = Math.min(1, top.spin + 0.14 * charge);
  top.groove = -1;
  tell(world, isSling ? 'slingshot' : 'dash', top.x, top.y, {
    angle: Math.atan2(way.y, way.x),
    size: isRam ? 1 : isSling ? charge : 0.6,
  });
}

/** What is left for the heart, by how fast you still are. */
export const ramDamage = (top: Top): number =>
  Math.max(2, Math.round((RAM.hit * (Math.hypot(top.vx, top.vy) - 760)) / (RAM.speed - 760)));

/** Back out the way you came, still fast enough to break what has turned into your path. */
export function rebound(world: World, damage: number): void {
  const { top, boss } = world;
  const away = Math.hypot(top.x - boss.x, top.y - boss.y) || 1;
  const [nx, ny] = [(top.x - boss.x) / away, (top.y - boss.y) / away];
  [top.vx, top.vy] = [nx * RAM.rebound, ny * RAM.rebound];
  top.dashing = top.ram = 0.25;
  top.dashRest = 0.1;
  top.safe = Math.max(top.safe, 0.8);
  tell(world, 'ram', top.x, top.y, { n: damage, angle: Math.atan2(-ny, -nx) });
}

/** A piece of shield broken on the way costs some of it. True while there is enough left to go on. */
export function drill(top: Top): boolean {
  const speed = Math.hypot(top.vx, top.vy);
  if (speed <= RAM.through) return false;
  if (top.ram > 0) {
    top.vx *= 1 - RAM.perArc / speed;
    top.vy *= 1 - RAM.perArc / speed;
  }
  return true;
}

function limit(top: Top): void {
  const speed = Math.hypot(top.vx, top.vy);
  if (speed <= MOVE.most) return;
  top.vx *= MOVE.most / speed;
  top.vy *= MOVE.most / speed;
}

/** The banks turn you along them and give a little back, so that you slide and never stick. */
function stayOnLand(world: World): void {
  const { top } = world;
  const over = outside(top.x, top.y) + MOVE.r;
  if (over <= 0) return;
  const nx = outside(top.x + 1, top.y) - outside(top.x - 1, top.y);
  const ny = outside(top.x, top.y + 1) - outside(top.x, top.y - 1);
  const length = Math.hypot(nx, ny) || 1;
  top.x -= (nx / length) * over;
  top.y -= (ny / length) * over;
  const into = (top.vx * nx + top.vy * ny) / length;
  if (into <= 0) return;
  top.vx -= (nx / length) * into * 1.35;
  top.vy -= (ny / length) * into * 1.35;
  if (into > 220) tell(world, 'wall', top.x, top.y, { size: Math.min(1, into / 700) });
}

/** Whirling and running over colour wind you up. Standing still costs nothing below half. */
function updateSpin(world: World, dt: number): void {
  const { top } = world;
  const speed = Math.hypot(top.vx, top.vy);
  if (top.groove >= 0) top.spin += (0.18 + 0.16 * clamp(speed / GROOVE.run, 0, 1)) * dt;
  if (speed > 120) top.spin += 0.05 * paintAt(world.paint, top.x, top.y) * dt;
  if (top.spin > 0.5) top.spin -= 0.02 * dt;
  top.spin = clamp(top.spin, 0.25, 1);
  top.turn += (9 + 26 * top.spin) * dt;
}

/** Up again, whole, where you fell: clear of the shield, and with a wave that sweeps the shots away. The boss keeps its wounds. */
function rise(world: World): void {
  const { x, y, rest, spin } = world.top;
  const away = Math.hypot(x, y) || 1;
  const out = away < RISE.clear ? RISE.clear / away : 1;
  const at = { x: away > 1 ? x * out : 0, y: away > 1 ? y * out : RISE.clear };
  Object.assign(world.top, makeTop(at), { rest, spin: Math.max(0.4, spin), safe: FIGHT.safeAfterRise });
  world.loose.length = 0;
  world.shots = world.shots.filter((shot) => !isTheirs(shot));
  // Whoever stood over you is thrown back, and has to start again.
  for (const foe of world.foes) {
    const [dx, dy] = [foe.x - at.x, foe.y - at.y];
    const far = Math.hypot(dx, dy) || 1;
    if (far > RISE.sweeps) continue;
    if (foe.kind === 'rival')
      Object.assign(foe, { vx: (dx / far) * 520, vy: (dy / far) * 520, mood: 'dizzy' });
    else foe.mood = 'idle';
    foe.since = 0;
  }
  tell(world, 'rise', at.x, at.y);
  tell(world, 'bloom', at.x, at.y, { size: 300 });
}

/** The first pod inhales before it spits. Opening the catch field or riding the lip resists it.
 * Only cross the player's line, never oppose a push or steal the momentum of a sling. */
function poppyDraw({ top, foes }: World, push: Vec, dt: number): void {
  const pod = foes.find((f) => f.id === -110);
  if (!pod || pod.mood !== 'warning') return;
  const dx = pod.x - top.x,
    dy = pod.y - top.y;
  const away = Math.hypot(dx, dy);
  if (away < 100 || away > 650) return;
  const along = dx * push.x + dy * push.y;
  const draw = (145 * Math.sin((Math.PI * pod.since) / 0.65) * dt) / away;
  top.x += (dx - push.x * along) * draw;
  top.y += (dy - push.y * along) * draw;
}
