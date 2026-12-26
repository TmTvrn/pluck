// How the thieves fight. Blank tops wind up and charge; rooted pods spit something to catch; bearers hide behind a shield.
// Who lives where is in thieves.ts, and how a hollow takes turns in hollows.ts.
import { clamp, shortestTurn } from '../../math/index.ts';
import type { Foe, Shot, World } from '../model/index.ts';
import { HOLLOWS, outside } from '../model/index.ts';
import { splash } from './paint.ts';
import { addToChain, fire, tell } from './shared.ts';
import { clearHollow, hasTurn, heatOf, hollowOf, noticeYou, takeTurn } from './hollows.ts';
import { goesThrough } from './hooks.ts';
import { hurtTop } from './hurt.ts';
import { HERE } from './country.ts';
import { COURIER, GUARD } from './white.ts';
import { CHARM, FOES, HOLLOW, MOVE, RAM } from './tuning.ts';

export { makeFoes } from './thieves.ts';

const SIZES: Record<string, number> = { rival: 24, pod: 28, bearer: 26 };

export function updateFoes(world: World, dt: number): void {
  const { kinds } = HERE;
  noticeYou(world);
  // A second wave may join while we go through them.
  for (const foe of [...world.foes]) {
    if (foe.life <= 0) continue;
    if (foe.frozen && foe.frozen > 0 && foe.mood !== 'stuffed') {
      // Stiff as china. You can only knock against it.
      foe.frozen -= dt;
      touch(world, foe);
      continue;
    }
    foe.since += dt;
    foe.rest = Math.max(0, foe.rest - dt);
    foe.fright = Math.max(0, foe.fright - dt);
    if (foe.alert >= 0) foe.alert += dt;
    // Drinking thieves grow fatter and richer as they fill up with stolen colour.
    const own = kinds?.[foe.kind];
    foe.r = (own?.r ?? SIZES[foe.kind]!) + 6 * foe.full;
    if (foe.mood === 'rising') {
      if (foe.since > FOES.rise) become(foe, 'idle');
    } else if (foe.mood === 'stuffed') swell(world, foe);
    else if (own) own.update(world, foe, dt);
    else if (foe.kind === 'pod') updatePod(world, foe);
    else {
      if (foe.kind === 'bearer') updateBearer(world, foe, dt);
      else updateRival(world, foe, dt);
      roll(world, foe, dt);
    }
    if (foe.life > 0) touch(world, foe);
  }
  bowl(world);
  ringOut(world);
  world.foes = world.foes.filter((foe) => foe.life > 0);
}

export const isRooted = ({ kind }: Foe): boolean => kind === 'pod' || !!HERE.kinds?.[kind]?.isRooted;

export const become = (foe: Foe, mood: Foe['mood']): void => {
  foe.mood = mood;
  foe.since = 0;
};

/** Winds up, and the others wait their turn. */
export function warn(world: World, foe: Foe, angle: number): void {
  foe.angle = angle;
  become(foe, 'warning');
  takeTurn(world, foe);
  tell(world, 'foe-warn', foe.x, foe.y, { angle });
}

/** Drinks nearby colour, defends its pool, and charges when it is its turn. */
function updateRival(world: World, foe: Foe, dt: number): void {
  const { top } = world;
  const [dx, dy] = [top.x - foe.x, top.y - foe.y];
  const away = Math.hypot(dx, dy);
  const weight = 1 - 0.2 * foe.full;
  const which = hollowOf(foe);
  const habit = foe.does;
  foe.turn -= (foe.mood === 'dizzy' ? 6 : foe.mood === 'warning' ? 36 : foe.isDrinking ? 14 : 20) * dt;
  if (foe.mood === 'idle') {
    if (foe.fright > 0) slow(foe, 4, dt);
    else if (habit === 'run') return run(world, foe, away, dt);
    else if (foe.id === COURIER) return lug(world, foe, away, weight, dt);
    else if (habit === 'hold') {
      const sway = Math.sin(world.time * 5 + foe.id) * 7;
      pullTo(foe, foe.home.x + sway, foe.home.y, 300, dt);
    } else if (habit === 'skate') skate(foe, HOLLOWS[which]!, dt);
    else if (foe.alert >= 0) prowl(world, foe, HOLLOWS[which]!, dt);
    else if (which < 0 && foe.full >= 0.92 && !foe.isDrinking && Math.hypot(foe.x, foe.y) > 460) {
      // Full thief carries its stolen colour slowly toward the Still so you can catch it on the way.
      pullTo(foe, 0, 0, 150, dt);
    } else if (foe.isDrinking) slow(foe, 5, dt);
    else {
      const around = foe.since * 0.9;
      pullTo(foe, foe.home.x + Math.cos(around) * 80, foe.home.y + Math.sin(around) * 60, 260 * weight, dt);
    }
    const sight = (foe.isDrinking ? 1.15 : 1) * (habit === 'hold' ? 1.45 : 1) * FOES.rivalSees;
    if (away < sight && foe.since > 0.8 && hasTurn(world, foe)) warn(world, foe, Math.atan2(dy, dx));
  } else if (foe.mood === 'warning') {
    // For the last moment it no longer follows you: that is when to step aside.
    if (foe.since < FOES.warn - FOES.locked) foe.angle = Math.atan2(dy, dx);
    pullTo(foe, foe.x - Math.cos(foe.angle) * 34, foe.y - Math.sin(foe.angle) * 34, 130, dt);
    if (foe.since > FOES.warn)
      charge(foe, (which < 0 ? FOES.rivalCharge : heatOf(world, which).charge) * weight);
  } else if (foe.mood === 'charging') {
    slow(foe, 0.8, dt);
    // It met nothing and has lost its balance: hit it now.
    if (foe.since > FOES.charge) daze(foe, FOES.spent);
  } else reel(foe, dt);
}

export function charge(foe: Foe, speed: number): void {
  become(foe, 'charging');
  foe.vx = Math.cos(foe.angle) * speed;
  foe.vy = Math.sin(foe.angle) * speed;
}

export function daze(foe: Foe, seconds = FOES.dizzy): void {
  become(foe, 'dizzy');
  foe.since = FOES.dizzy - seconds;
}

export function reel(foe: Foe, dt: number): void {
  slow(foe, 2.4, dt);
  if (foe.since > FOES.dizzy) become(foe, 'idle');
}

/** The courier avoids a fight. Chase it through the orchard, or cut it off from the meadow. */
function lug({ top }: World, foe: Foe, away: number, weight: number, dt: number): void {
  // Commit to the run once startled. A hit from another rival still leaves it dizzy.
  if (away < 390 && top.down < 0 && foe.y > 1370) foe.angle = -Math.PI / 2;
  const fleeing = foe.angle < 0;
  const weave = Math.sin(foe.since * 4) * 66;
  pullTo(foe, foe.home.x + weave, fleeing ? 1280 : foe.home.y, 415 * weight, dt);
  if (foe.y < 1310 && away > 520) foe.angle = Math.PI / 2;
}

/** A runner bolts along the road ahead of you, weaving, and looks back for you if you are slow. Out of breath at the end. */
function run(world: World, foe: Foe, away: number, dt: number): void {
  const way = foe.way!;
  if (foe.leg === 0) {
    pullTo(foe, foe.home.x + Math.sin(foe.since * 3) * 40, foe.home.y, 160, dt);
    if (away > FOES.runnerSees || world.top.down >= 0 || world.thrown >= 0) return;
    foe.leg = 1;
    foe.alert = 0;
    tell(world, 'foe-notice', foe.x, foe.y, { n: 1 });
    return;
  }
  const next = way[foe.leg - 1];
  if (!next || away > FOES.runnerWaits) return slow(foe, 5, dt);
  const [dx, dy] = [next.x - foe.x, next.y - foe.y];
  const left = Math.hypot(dx, dy) || 1;
  const weave = Math.min(1, left / 200) * Math.sin(foe.since * 7) * 90;
  // Full speed right up to the corner.
  pullTo(
    foe,
    next.x + (dx / left) * 160 - (dy / left) * weave,
    next.y + (dy / left) * 160 + (dx / left) * weave,
    FOES.runner,
    dt,
  );
  if (left > 90) return;
  foe.leg++;
  if (foe.leg > way.length) daze(foe);
}

/** Round and round the lake. */
function skate(foe: Foe, middle: { x: number; y: number }, dt: number): void {
  const at = Math.atan2(foe.y - middle.y, foe.x - middle.x) - 0.5;
  const speed = foe.alert >= 0 ? FOES.skateFast : FOES.skate;
  pullTo(foe, middle.x + Math.cos(at) * FOES.skateR, middle.y + Math.sin(at) * FOES.skateR, speed, dt);
}

/** Circles you at arm's length while it waits for its turn, and stays in its hollow. */
function prowl({ top }: World, foe: Foe, middle: { x: number; y: number }, dt: number): void {
  const at = Math.atan2(foe.y - top.y, foe.x - top.x) + (foe.id % 2 ? 0.6 : -0.6);
  const [x, y] = [top.x + Math.cos(at) * 290 - middle.x, top.y + Math.sin(at) * 290 - middle.y];
  const inside = Math.min(1, 620 / (Math.hypot(x, y) || 1));
  pullTo(foe, middle.x + x * inside, middle.y + y * inside, 250, dt);
}

/** Turns its shield to you, comes on slowly, and shoves. Get round it, knock it over, or give it something back. */
function updateBearer(world: World, foe: Foe, dt: number): void {
  const { top } = world;
  const [dx, dy] = [top.x - foe.x, top.y - foe.y];
  const away = Math.hypot(dx, dy) || 1;
  const off = shortestTurn(foe.angle, Math.atan2(dy, dx));
  const sees = top.down < 0 && (foe.alert >= 0 || away < FOES.podSees);
  if (foe.mood === 'idle') {
    if (!sees) return pullTo(foe, foe.home.x, foe.home.y, FOES.bearerWalk, dt);
    foe.angle += clamp(off, -FOES.shieldTurn * dt, FOES.shieldTurn * dt);
    const wants = foe.fright > 0 ? -1 : away > 190 ? 1 : 0;
    pullTo(foe, foe.x + (dx / away) * 90 * wants, foe.y + (dy / away) * 90 * wants, FOES.bearerWalk, dt);
    if (away < FOES.bearerSees && Math.abs(off) < 0.5 && foe.since > 0.8 && hasTurn(world, foe))
      warn(world, foe, foe.angle);
  } else if (foe.mood === 'warning') {
    if (foe.since < FOES.bearerWarn - FOES.locked)
      foe.angle += clamp(off, -FOES.shieldTurn * dt, FOES.shieldTurn * dt);
    pullTo(foe, foe.x - Math.cos(foe.angle) * 30, foe.y - Math.sin(foe.angle) * 30, 90, dt);
    if (foe.since > FOES.bearerWarn) charge(foe, FOES.bearerShove);
  } else if (foe.mood === 'charging') {
    slow(foe, 1.6, dt);
    if (foe.since < 0.5) return;
    become(foe, 'idle');
    foe.rest = Math.max(foe.rest, FOES.bearerRest);
  } else reel(foe, dt);
}

/** Whether a bearer's shield is between it and something that comes from there. */
const isShielded = (foe: Foe, x: number, y: number): boolean =>
  foe.kind === 'bearer' &&
  foe.mood !== 'dizzy' &&
  foe.mood !== 'rising' &&
  Math.abs(shortestTurn(foe.angle, Math.atan2(y - foe.y, x - foe.x))) < FOES.shieldHalf;

/** Moves it on, and keeps it on the land. */
export function roll(world: World, foe: Foe, dt: number): void {
  foe.x += foe.vx * dt;
  foe.y += foe.vy * dt;
  const over = outside(foe.x, foe.y) + foe.r;
  if (over <= 0) return;
  const nx = outside(foe.x + 1, foe.y) - outside(foe.x - 1, foe.y);
  const ny = outside(foe.x, foe.y + 1) - outside(foe.x, foe.y - 1);
  const length = Math.hypot(nx, ny) || 1;
  foe.x -= (nx / length) * over;
  foe.y -= (ny / length) * over;
  const into = (foe.vx * nx + foe.vy * ny) / length;
  if (into <= 0) return;
  foe.vx -= (nx / length) * into * 1.7;
  foe.vy -= (ny / length) * into * 1.7;
  if (into <= 260) return;
  // Knocking a dizzy one hard into a bank cracks it; and a charge that ends in one goes to its head.
  if (foe.mood === 'charging') daze(foe);
  if (foe.mood === 'dizzy') hitFoe(world, foe, 1);
}

/** One flying out of control into another bowls them both over. The harder it flies, the harder it hits. */
function bowl(world: World): void {
  const { foes } = world;
  for (const a of foes) {
    if (a.life <= 0 || (a.mood !== 'dizzy' && a.mood !== 'charging')) continue;
    const speed = Math.hypot(a.vx, a.vy);
    if (speed < (a.mood === 'charging' ? 420 : 220)) continue;
    for (const b of foes) {
      if (a === b || b.life <= 0 || a.life <= 0 || b.mood === 'rising') continue;
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const away = Math.hypot(dx, dy) || 1;
      const over = a.r + b.r - away;
      if (over <= 0) continue;
      const [nx, ny] = [dx / away, dy / away];
      // Already past it and on its way out.
      if (a.vx * nx + a.vy * ny <= 0) continue;
      a.x -= nx * over * 0.5;
      a.y -= ny * over * 0.5;
      if (!isRooted(b)) {
        b.x += nx * over * 0.5;
        b.y += ny * over * 0.5;
        b.vx += nx * speed * 0.7;
        b.vy += ny * speed * 0.7;
        daze(b);
      }
      a.vx *= -0.4;
      a.vy *= -0.4;
      if (a.mood === 'charging') daze(a);
      hitFoe(world, b, FOES.bowlHit + Math.max(0, Math.round((speed - 500) / FOES.bowlStep)));
      tell(world, 'clash', (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, {
        angle: Math.atan2(ny, nx),
        size: Math.min(1, speed / 700),
      });
    }
  }
}

export function slow(foe: Foe, drag: number, dt: number): void {
  const left = Math.exp(-drag * dt);
  foe.vx *= left;
  foe.vy *= left;
}

export function pullTo(foe: Foe, x: number, y: number, most: number, dt: number): void {
  const [dx, dy] = [x - foe.x, y - foe.y];
  const away = Math.hypot(dx, dy) || 1;
  const want = Math.min(most, away * 3);
  const share = 1 - Math.exp(-5 * dt);
  foe.vx += ((dx / away) * want - foe.vx) * share;
  foe.vy += ((dy / away) * want - foe.vy) * share;
}

/** First pod on the slope spits one slow pellet to teach catching safely; later pods spit a pair. */
function updatePod(world: World, foe: Foe): void {
  const { top } = world;
  const [dx, dy] = [top.x - foe.x, top.y - foe.y];
  const isFirst = foe.id === -100;
  const every = isFirst ? FOES.podEvery * 1.25 : FOES.podEvery;
  if (foe.mood === 'idle') {
    if (foe.since < every || Math.hypot(dx, dy) > FOES.podSees || !hasTurn(world, foe)) return;
    warn(world, foe, Math.atan2(dy, dx));
  } else if (foe.since > 0.65) {
    const at = foe.angle;
    const sides = isFirst ? [0] : [-0.16, 0.16];
    const speed = isFirst ? 220 : 280;
    for (const side of sides)
      fire(world, 'pellet', foe.x + Math.cos(at) * foe.r, foe.y + Math.sin(at) * foe.r, at + side, speed);
    tell(world, 'foe-spit', foe.x, foe.y, { angle: at });
    become(foe, 'idle');
  }
}

/** It has swallowed its own shot. Bigger, bigger, and then its seeds are yours. */
function swell(world: World, foe: Foe): void {
  foe.r += 16 * Math.min(1, foe.since / FOES.stuffed);
  if (foe.since < FOES.stuffed) return;
  hitFoe(world, foe, foe.life);
  for (let i = 0; i < FOES.seeds; i++) {
    const angle = (i / FOES.seeds) * Math.PI * 2;
    fire(world, 'chip', foe.x + Math.cos(angle) * 30, foe.y + Math.sin(angle) * 30, angle, 820);
  }
}

/** Two tops meeting: speed, angle and spin decide the clash; both are flung. Dashing always wins. */
function touch(world: World, foe: Foe): void {
  const { top } = world;
  if (top.down >= 0 || world.thrown >= 0) return;
  const [dx, dy] = [top.x - foe.x, top.y - foe.y];
  const away = Math.hypot(dx, dy) || 1;
  const over = foe.r + MOVE.r - away;
  if (over <= 0) return;
  if (HERE.kinds?.[foe.kind]?.touched?.(world, foe) || top.lift > 0) return;
  const [nx, ny] = [dx / away, dy / away];
  if (top.ram > 0) {
    // Straight through, one after the other.
    tell(world, 'clash', foe.x + nx * foe.r, foe.y + ny * foe.r, { angle: Math.atan2(ny, nx), size: 1 });
    hitFoe(world, foe, RAM.foeHit);
    return;
  }
  if (foe.mood === 'rising') return;
  if (goesThrough(world, foe)) {
    if (world.time < (foe.cutAt ?? -1)) return;
    foe.cutAt = world.time + CHARM.needle.rest;
    top.dashRest = 0;
    tell(world, 'charm-act', foe.x, foe.y, { charm: 'needle', angle: Math.atan2(top.vy, top.vx) });
    if (!isRooted(foe)) daze(foe);
    hitFoe(world, foe, FOES.dashHit);
    return;
  }
  top.x += nx * over;
  top.y += ny * over;
  const mine = Math.max(0, -(top.vx * nx + top.vy * ny)) + top.spin * 110;
  const theirs = Math.max(0, foe.vx * nx + foe.vy * ny);
  const throwApart = 240 + 0.7 * (mine + theirs);
  const isDash = top.dashing > 0;
  const isSolid = !!HERE.kinds?.[foe.kind]?.isSolid?.(world, foe);
  const isBlocked = isSolid || (!isDash && isShielded(foe, top.x, top.y));
  top.vx += nx * throwApart;
  top.vy += ny * throwApart;
  if (!isRooted(foe)) knock(world, foe, -nx, -ny, throwApart * (isBlocked ? 0.4 : 1), isDash);
  tell(world, 'clash', foe.x + nx * foe.r, foe.y + ny * foe.r, {
    angle: Math.atan2(ny, nx),
    size: Math.min(1, throwApart / 900),
  });
  if (isSolid && isDash)
    tell(world, 'foe-block', foe.x + nx * foe.r, foe.y + ny * foe.r, { angle: Math.atan2(ny, nx) });
  else if (isDash || (!isBlocked && mine > theirs + 40))
    hitFoe(world, foe, isDash ? FOES.dashHit : 1 + Math.round(top.spin));
  // Only a charge can hurt you. Anything else is a bump.
  else if (foe.mood === 'charging' && theirs > 200) hurtTop(world, foe.x, foe.y);
  if (!isRooted(foe) && !isBlocked) daze(foe);
}

/** Sends it flying. A dash finds the next one roughly behind it, the way you meant it. */
function knock(world: World, foe: Foe, x: number, y: number, speed: number, isAimed: boolean): void {
  let way = Math.atan2(y, x);
  let nearest = FOES.bowlReach;
  if (isAimed)
    for (const other of world.foes) {
      const away = Math.hypot(other.x - foe.x, other.y - foe.y);
      if (other === foe || other.life <= 0 || away > nearest) continue;
      const at = Math.atan2(other.y - foe.y, other.x - foe.x);
      if (Math.abs(shortestTurn(Math.atan2(y, x), at)) > FOES.bowlHelp) continue;
      [way, nearest] = [at, away];
    }
  foe.vx += Math.cos(way) * speed;
  foe.vy += Math.sin(way) * speed;
}

/** Its mouth is full: the rest of what you threw goes to the next one, so that catching more feeds more. */
function passOn({ foes }: World, full: Foe, shot: Shot): void {
  let nearest = FOES.passOn;
  let next: Foe | undefined;
  for (const foe of foes) {
    const away = Math.hypot(foe.x - full.x, foe.y - full.y);
    if (foe.life <= 0 || foe.mood === 'stuffed' || away > nearest) continue;
    [next, nearest] = [foe, away];
  }
  if (!next) return;
  const [speed, angle] = [Math.hypot(shot.vx, shot.vy), Math.atan2(next.y - shot.y, next.x - shot.x)];
  [shot.vx, shot.vy] = [Math.cos(angle) * speed, Math.sin(angle) * speed];
}

/** One of your shots meets a thief. False if it flies on. */
export function strikeFoe(world: World, foe: Foe, shot: Shot, damage: number): boolean {
  const isThrown = shot.kind === 'thrown';
  if (foe.mood !== 'stuffed') {
    const own = HERE.kinds?.[foe.kind]?.struck?.(world, foe, shot, damage);
    if (own !== undefined) return own;
  }
  if (foe.mood === 'stuffed') {
    if (isThrown) passOn(world, foe, shot);
    return false;
  }
  if (isThrown && foe.id === GUARD) {
    // A return breaks the entire pot.
    hitFoe(world, foe, foe.life);
    world.top.spin = 1;
    world.top.dashRest = 0;
    return true;
  }
  if (isThrown && foe.kind === 'pod') {
    become(foe, 'stuffed');
    addToChain(world);
    tell(world, 'foe-gulp', foe.x, foe.y);
    return true;
  }
  if (!isThrown && isShielded(foe, shot.x - shot.vx * 0.05, shot.y - shot.vy * 0.05)) {
    tell(world, 'foe-block', shot.x, shot.y, { angle: Math.atan2(shot.y - foe.y, shot.x - foe.x) });
    return true;
  }
  const isOpen = foe.mood === 'dizzy' && !isThrown;
  if (isThrown) {
    // It bowls them over, shield and all.
    if (!isRooted(foe)) {
      daze(foe);
      knock(world, foe, shot.vx, shot.vy, 420, false);
    }
  }
  hitFoe(world, foe, damage * (isOpen ? FOES.dizzyHit : 1));
  return true;
}

export function hitFoe(world: World, foe: Foe, damage: number): void {
  foe.life -= foe.frozen && foe.frozen > 0 ? damage * CHARM.globe.hit : damage;
  addToChain(world);
  tell(world, 'foe-hit', foe.x, foe.y, { n: Math.max(0, foe.life) });
  if (foe.life <= 0) burst(world, foe);
}

/** Knocked clean out of its hollow: it bursts, however much was left of it. */
function ringOut(world: World): void {
  for (const foe of world.foes) {
    if (foe.life <= 0 || foe.does === 'run' || foe.id === COURIER || isRooted(foe)) continue;
    const hall = HOLLOWS[hollowOf(foe)];
    if (!hall) continue;
    const [dx, dy] = [foe.x - hall.x, foe.y - hall.y];
    if (Math.hypot(dx, dy) < HOLLOW.out) continue;
    foe.life = 0;
    addToChain(world);
    tell(world, 'ring-out', foe.x, foe.y, { angle: Math.atan2(dy, dx) });
    burst(world, foe);
  }
}

function burst(world: World, foe: Foe): void {
  // The courier and the runners are caches of colour. Their larger splash wakes both banks of the pass.
  const isRunner = foe.does === 'run';
  const release = foe.id === COURIER || isRunner ? FOES.release * 1.45 : FOES.release;
  splash(world, foe.x, foe.y, release * (0.65 + 0.55 * foe.full));
  world.top.spin = Math.min(1, world.top.spin + 0.1);
  tell(world, 'foe-burst', foe.x, foe.y);
  frighten(world, foe);
  clearHollow(world, foe);
  if (isRunner) giveBlade(world);
  // The sentry's last cell splits open and releases the honey stored inside the comb.
  if (foe.id === GUARD) {
    splash(world, 465, 5430, 590);
    world.top.dashRest = 0;
  }
  // Catch the courier as it passes the twin stone ribs. Its hoard makes the top whole again.
  if (foe.id === COURIER && Math.hypot(foe.x + 1080, foe.y - 1730) < 143 && world.top.down < 0) {
    const { top } = world;
    top.spin = 1;
    if (top.blades.includes(false)) {
      top.blades.fill(true);
      world.loose.length = 0;
      tell(world, 'blade-back', top.x, top.y, { n: top.blades.length });
    }
    // A second burst runs up the bank, waking the flowers and the little spectators.
    splash(world, -1340, 1750, 380);
  }
}

/** What a runner was carrying. */
function giveBlade(world: World): void {
  const { top } = world;
  const gap = top.blades.indexOf(false);
  if (gap < 0 || top.down >= 0) return;
  top.blades[gap] = true;
  tell(world, 'blade-back', top.x, top.y, { n: top.blades.filter(Boolean).length });
}

/** The others jump out of their skins, and forget what they were about to do. */
function frighten({ foes }: World, burst: Foe): void {
  for (const foe of foes) {
    const [dx, dy] = [foe.x - burst.x, foe.y - burst.y];
    const away = Math.hypot(dx, dy) || 1;
    if (foe === burst || foe.life <= 0 || away > FOES.frightNear) continue;
    if (foe.mood !== 'idle' && foe.mood !== 'warning') continue;
    if (foe.mood === 'warning') become(foe, 'idle');
    foe.fright = FOES.fright;
    foe.rest = Math.max(foe.rest, FOES.fright);
    if (isRooted(foe) || foe.kind === 'bearer' || foe.id === COURIER) continue;
    foe.vx += (dx / away) * 300;
    foe.vy += (dy / away) * 300;
  }
}
