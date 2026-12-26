// The Loom's own thieves, and what silk has to do with each of them:
//   bobbin   rides a thread, armoured. Draw its thread and let go: off it flies, into the others
//   pompon   a padded ball on a cord. It drops on you where you stand. Snap its thread and it drops on them
//   tailor   dashes from post to post and leaves a seam in your way. Tug at the seam while it holds the end
import { clamp, shortestTurn } from '../../../math/index.ts';
import type { Vec } from '../../../math/index.ts';
import type { Foe, World } from '../../../engine/model/index.ts';
import { HOLLOWS, outside } from '../../../engine/model/index.ts';
import type { Kind } from '../../../engine/sim/index.ts';
import {
  FOES,
  HOLLOW,
  become,
  daze,
  fire,
  hasTurn,
  hitFoe,
  hollowOf,
  hurtTop,
  pullTo,
  reel,
  roll,
  slow,
  tell,
  warn,
} from '../../../engine/sim/index.ts';
import type { Thread } from './threads.ts';
import { drawnOf, lengthOf, mend, pluck, pointOn, silkOf, snap, spin } from './threads.ts';
import { BOBBIN, POMPON, TAILOR } from './tuning.ts';

/** What one of these thieves remembers besides what every thief does. */
export interface Rider {
  /** The thread it lives on, or the seam it holds. */
  thread?: Thread | undefined;
  /** Where on it, 0 to 1, and which way it strolls. */
  at: number;
  way: 1 | -1;
  /** Bobbin: on its thread. Pompon: hanging, not on the ground. Tailor: holding the end of its seam. */
  isOn: boolean;
  /** Bobbin: winding up to rush rather than to spit. */
  isRush: boolean;
  /** Pompon: 0 up at its thread, 1 on the ground. Where it comes down, and what it is doing. */
  low: number;
  mark: Vec;
  does: 'hang' | 'warn' | 'drop' | 'sit' | 'back' | 'fall';
  isLocked: boolean;
  /** Seconds in that; for a tailor, of breath it still has to catch. */
  since: number;
  /** Tailor: the post it is on its way to. */
  to?: Vec | undefined;
  /** What it had left a tick ago: up there nothing hurts it. */
  life: number;
}

const all = new WeakMap<World, Map<number, Rider>>();

/** What the view needs to know about one of them. */
export const riderOf = (world: World, foe: Foe): Rider => rider(world, foe);

function rider(world: World, foe: Foe): Rider {
  let some = all.get(world);
  if (!some) all.set(world, (some = new Map()));
  let one = some.get(foe.id);
  if (!one) {
    one = {
      at: 0.5,
      way: foe.id % 2 ? 1 : -1,
      isOn: foe.kind !== 'tailor',
      isRush: false,
      low: 0,
      mark: { x: foe.x, y: foe.y },
      does: 'hang',
      isLocked: false,
      since: 0,
      life: foe.life,
    };
    if (foe.kind !== 'tailor') {
      one.thread = nearestThread(world, foe.home);
      // Whoever comes late brings new yarn.
      if (one.thread && !one.thread.isWhole) mend(world, one.thread);
      if (foe.kind === 'bobbin') one.at = shareNear(one.thread, foe.home);
    }
    some.set(foe.id, one);
  }
  return one;
}

function nearestThread(world: World, { x, y }: Vec): Thread | undefined {
  let best: Thread | undefined;
  let nearest = 330;
  for (const thread of silkOf(world).threads) {
    if (thread.lasts || thread.isTail) continue;
    const middle = { x: (thread.a.x + thread.b.x) / 2, y: (thread.a.y + thread.b.y) / 2 };
    const away = Math.hypot(middle.x - x, middle.y - y);
    if (away < nearest) [best, nearest] = [thread, away];
  }
  return best;
}

function shareNear(thread: Thread | undefined, { x, y }: Vec): number {
  if (!thread) return 0.5;
  const { a, b } = thread;
  const long = lengthOf(thread);
  return clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / long / long, 0.12, 0.88);
}

const armour = (world: World, foe: Foe, shot: Vec): true => {
  tell(world, 'foe-block', shot.x, shot.y, { angle: Math.atan2(shot.y - foe.y, shot.x - foe.x) });
  return true;
};

const bobbin: Kind = {
  r: BOBBIN.r,
  life: BOBBIN.life,
  update(world, foe, dt) {
    const me = rider(world, foe);
    const { thread } = me;
    const { riders } = silkOf(world);
    foe.turn += dt * (foe.mood === 'dizzy' ? 14 : 2 + Math.hypot(foe.vx, foe.vy) * 0.03);
    if (me.isOn && !thread?.isWhole) {
      // Its thread is gone from under it.
      fallOff(world, foe, me);
      hitFoe(world, foe, 3);
      if (foe.life <= 0) return;
    }
    if (me.isOn && thread) {
      riders.add(foe.id);
      ride(world, foe, me, thread, dt);
      return;
    }
    riders.delete(foe.id);
    if (foe.mood === 'dizzy') {
      slow(foe, 1.1, dt);
      if (foe.since > BOBBIN.climbs) become(foe, 'idle');
    } else if (foe.mood === 'idle') walkBack(world, foe, me, dt);
    else become(foe, 'idle');
    roll(world, foe, dt);
  },
  isSolid: (world, foe) => rider(world, foe).isOn,
  struck(world, foe, shot) {
    const me = rider(world, foe);
    if (!me.isOn || foe.mood === 'rising') return undefined;
    if (me.thread) pluck(me.thread, me.at, shot.vx / 900, shot.vy / 900, 34);
    if (shot.kind !== 'thrown') return armour(world, foe, shot);
    fallOff(world, foe, me);
    return undefined;
  },
};

function fallOff(world: World, foe: Foe, me: Rider): void {
  me.isOn = false;
  silkOf(world).riders.delete(foe.id);
  daze(foe);
}

function ride(world: World, foe: Foe, me: Rider, thread: Thread, dt: number): void {
  const { top } = world;
  const long = lengthOf(thread);
  const [ux, uy] = [(thread.b.x - thread.a.x) / long, (thread.b.y - thread.a.y) / long];
  const flung = silkOf(world).flung.find((it) => it.thread === thread);
  if (flung && flung.drawn > 0.3) {
    // The bow is let go, and it is the arrow.
    fallOff(world, foe, me);
    const fast = BOBBIN.flies * (0.55 + 0.45 * flung.drawn);
    const [x, y] = atNext(world, foe, flung.x, flung.y);
    Object.assign(foe, { vx: x * fast, vy: y * fast, x: foe.x + x * 34, y: foe.y + y * 34 });
    tell(world, 'clash', foe.x, foe.y, { angle: Math.atan2(y, x), size: flung.drawn });
    hitFoe(world, foe, Math.round(BOBBIN.flick * flung.drawn));
    return;
  }
  const [dx, dy] = [top.x - foe.x, top.y - foe.y];
  const away = Math.hypot(dx, dy);
  const at = ((top.x - thread.a.x) * ux + (top.y - thread.a.y) * uy) / long;
  const across = Math.abs((top.x - thread.a.x) * -uy + (top.y - thread.a.y) * ux);
  const isNear = at > -0.05 && at < 1.05 && (across < BOBBIN.near || drawnOf(thread) > 0);
  let speed = 0;
  if (foe.mood === 'dizzy') {
    // Only a bump: it holds on.
    become(foe, 'idle');
    foe.rest = Math.max(foe.rest, 0.5);
  } else if (foe.mood === 'idle') {
    if (me.at < 0.14) me.way = 1;
    if (me.at > 0.86) me.way = -1;
    speed = me.way * BOBBIN.stroll * (foe.fright > 0 ? 2.4 : 1);
    if (
      away < BOBBIN.sees &&
      hasTurn(world, foe) &&
      foe.since > 0.4 &&
      (isNear || foe.since > BOBBIN.every)
    ) {
      me.isRush = isNear;
      warn(world, foe, isNear ? Math.atan2(uy, ux) + (at < me.at ? Math.PI : 0) : Math.atan2(dy, dx));
    }
  } else if (foe.mood === 'warning') {
    if (foe.since > BOBBIN.warn) {
      if (me.isRush) {
        me.way = Math.cos(foe.angle) * ux + Math.sin(foe.angle) * uy > 0 ? 1 : -1;
        become(foe, 'charging');
      } else {
        const [cos, sin] = [Math.cos(foe.angle), Math.sin(foe.angle)];
        fire(world, 'pellet', foe.x + cos * 34, foe.y + sin * 34, foe.angle, BOBBIN.spit);
        tell(world, 'foe-spit', foe.x, foe.y, { angle: foe.angle });
        become(foe, 'idle');
      }
    } else if (me.isRush) speed = -90 * Math.sign(Math.cos(foe.angle) * ux + Math.sin(foe.angle) * uy);
    else if (foe.since < BOBBIN.warn - 0.2) foe.angle = Math.atan2(dy, dx);
  } else if (foe.mood === 'charging') {
    speed = me.way * BOBBIN.rush;
    if ((me.way > 0 && me.at > 0.93) || (me.way < 0 && me.at < 0.07)) {
      become(foe, 'idle');
      foe.rest = Math.max(foe.rest, 1.1);
      me.way = me.way > 0 ? -1 : 1;
    }
  }
  me.at = clamp(me.at + (speed / long) * dt, 0.06, 0.94);
  const spot = pointOn(thread, me.at);
  Object.assign(foe, { ...spot, vx: ux * speed, vy: uy * speed });
}

/** Off its thread it is only a wooden reel in a hurry to get back. */
function walkBack(world: World, foe: Foe, me: Rider, dt: number): void {
  me.thread = me.thread?.isWhole ? me.thread : (nearestWhole(world, foe) ?? me.thread);
  const { thread } = me;
  if (!thread) return pullTo(foe, foe.home.x, foe.home.y, BOBBIN.walks, dt);
  me.at = shareNear(thread, foe);
  const spot = pointOn(thread, me.at);
  pullTo(foe, spot.x, spot.y, BOBBIN.walks, dt);
  if (thread.isWhole && !thread.held && Math.hypot(spot.x - foe.x, spot.y - foe.y) < 16) {
    me.isOn = true;
    become(foe, 'idle');
  }
}

function nearestWhole(world: World, { x, y }: Vec): Thread | undefined {
  let best: Thread | undefined;
  let nearest = 700;
  for (const thread of silkOf(world).threads) {
    if (!thread.isWhole || thread.lasts || thread.isTail) continue;
    const spot = pointOn(thread, 0.5);
    const away = Math.hypot(spot.x - x, spot.y - y);
    if (away < nearest) [best, nearest] = [thread, away];
  }
  return best;
}

/** The next thief roughly that way, or straight on. */
function atNext({ foes }: World, from: Foe, x: number, y: number): readonly [number, number] {
  const way = Math.atan2(y, x);
  let best = way;
  let nearest = 640;
  for (const foe of foes) {
    const away = Math.hypot(foe.x - from.x, foe.y - from.y);
    if (foe === from || foe.life <= 0 || away > nearest || away < 30) continue;
    const at = Math.atan2(foe.y - from.y, foe.x - from.x);
    if (Math.abs(shortestTurn(way, at)) < 0.75) [best, nearest] = [at, away];
  }
  return [Math.cos(best), Math.sin(best)];
}

const pompon: Kind = {
  r: POMPON.r,
  life: POMPON.life,
  isRooted: true,
  update(world, foe, dt) {
    const me = rider(world, foe);
    const { thread } = me;
    const { top } = world;
    silkOf(world).riders.add(foe.id);
    if (thread) thread.isLaden = true;
    me.since += dt;
    const go = (does: Rider['does']): void => {
      me.does = does;
      me.since = 0;
    };
    const up = thread ? pointOn(thread, me.at) : foe.home;
    // Up there it is all padding.
    if (me.does !== 'sit' && me.does !== 'fall') foe.life = Math.max(foe.life, me.life);
    me.life = foe.life;
    if (!thread?.isWhole && me.does !== 'fall') {
      if (me.does !== 'sit') me.mark = { x: foe.x, y: foe.y };
      go('fall');
      me.since = POMPON.falls * me.low;
      become(foe, 'dizzy');
      tell(world, 'foe-warn', foe.x, foe.y, { angle: Math.PI / 2 });
    }
    const [dx, dy] = [top.x - up.x, top.y - up.y];
    if (me.does === 'hang') {
      me.low = 0;
      const sway = Math.sin(world.time * 1.7 + foe.id) * 10;
      [foe.x, foe.y] = [up.x + sway, up.y + 6];
      if (foe.mood !== 'idle') become(foe, 'idle');
      const away = Math.hypot(dx, dy);
      if (away < POMPON.sees && me.since > POMPON.every && hasTurn(world, foe)) {
        go('warn');
        me.isLocked = false;
        warn(world, foe, Math.atan2(dy, dx));
      }
    } else if (me.does === 'warn') {
      if (!me.isLocked) {
        const reach = Math.min(1, POMPON.reach / (Math.hypot(dx, dy) || 1));
        me.mark = { x: up.x + dx * reach, y: up.y + dy * reach };
        me.isLocked = me.since > POMPON.warn - POMPON.locked;
      }
      // It pulls itself up on its thread, over the place where it will land.
      const share = Math.min(1, me.since / (POMPON.warn - POMPON.locked)) * 0.8;
      foe.x = up.x + (me.mark.x - up.x) * share;
      foe.y = up.y + (me.mark.y - up.y) * share;
      foe.mood = 'warning';
      if (me.since > POMPON.warn) go('drop');
    } else if (me.does === 'drop') {
      const share = Math.min(1, me.since / POMPON.drop);
      me.low = share * share;
      foe.x += (me.mark.x - foe.x) * share;
      foe.y += (me.mark.y - foe.y) * share;
      if (share >= 1) {
        go('sit');
        become(foe, 'dizzy');
        tell(world, 'wall', foe.x, foe.y, { size: 0.9 });
        if (thread) pluck(thread, me.at, dx / 400, dy / 400, 700);
        if (Math.hypot(top.x - foe.x, top.y - foe.y) < POMPON.hits) hurtTop(world, foe.x, foe.y);
      }
    } else if (me.does === 'sit') {
      [me.low, foe.x, foe.y] = [1, me.mark.x, me.mark.y];
      foe.mood = 'dizzy';
      foe.since = Math.min(foe.since, 0.5);
      if (me.since > POMPON.sits) go('back');
    } else if (me.does === 'back') {
      const share = Math.min(1, me.since / POMPON.back);
      me.low = 1 - share;
      foe.x = me.mark.x + (up.x - me.mark.x) * share * share;
      foe.y = me.mark.y + (up.y - me.mark.y) * share * share;
      if (share >= 1) {
        go('hang');
        become(foe, 'idle');
        foe.rest = Math.max(foe.rest, 0.8);
      }
    } else {
      const share = Math.min(1, me.since / POMPON.falls);
      me.low = share * share;
      [foe.x, foe.y] = [me.mark.x, me.mark.y];
      foe.mood = 'dizzy';
      if (share >= 1) burst(world, foe);
    }
    foe.vx = foe.vy = 0;
  },
  isSolid: (world, foe) => rider(world, foe).does !== 'sit',
  struck(world, foe, shot) {
    const { does } = rider(world, foe);
    if (foe.mood === 'rising') return undefined;
    if (does !== 'sit') return armour(world, foe, shot);
    // Soft enough to feel it, thick enough not to feel much.
    hitFoe(world, foe, shot.kind === 'thrown' ? 3 : POMPON.padded * FOES.dizzyHit);
    return true;
  },
};

/** All its stuffing at once, over everybody who stood below. */
function burst(world: World, foe: Foe): void {
  tell(world, 'comet-burst', foe.x, foe.y, { tint: 0 });
  hitFoe(world, foe, 99);
  for (const other of [...world.foes]) {
    const [dx, dy] = [other.x - foe.x, other.y - foe.y];
    const away = Math.hypot(dx, dy) || 1;
    if (other === foe || other.life <= 0 || other.mood === 'rising' || away > POMPON.bursts) continue;
    if (other.kind !== 'pod' && other.kind !== 'pompon') {
      other.vx += (dx / away) * 620;
      other.vy += (dy / away) * 620;
      daze(other);
    }
    if (other.kind === 'pompon') {
      const { thread } = rider(world, other);
      if (thread) snap(world, thread);
    } else hitFoe(world, other, POMPON.hurts);
  }
}

const tailor: Kind = {
  r: TAILOR.r,
  life: TAILOR.life,
  update(world, foe, dt) {
    const me = rider(world, foe);
    const { top } = world;
    const [dx, dy] = [top.x - foe.x, top.y - foe.y];
    me.since = Math.max(0, me.since - dt);
    // It never trips over silk, its own least of all, unless somebody pulls it off its feet.
    const { riders } = silkOf(world);
    if (foe.mood === 'dizzy') riders.delete(foe.id);
    else riders.add(foe.id);
    if (me.isOn && (!me.thread?.isWhole || me.since <= 0 || foe.mood === 'dizzy')) me.isOn = false;
    if (me.isOn && me.thread && drawnOf(me.thread) > 0.5) {
      // You have its thread, and it still has the other end.
      const spot = pointOn(me.thread, me.thread.held!.at);
      const away = Math.hypot(spot.x - foe.x, spot.y - foe.y) || 1;
      me.isOn = false;
      Object.assign(foe, { vx: ((spot.x - foe.x) / away) * 760, vy: ((spot.y - foe.y) / away) * 760 });
      foe.x += foe.vx * dt * 6;
      foe.y += foe.vy * dt * 6;
      daze(foe);
      snap(world, me.thread);
      tell(world, 'clash', foe.x, foe.y, { angle: Math.atan2(foe.vy, foe.vx), size: 0.9 });
      hitFoe(world, foe, TAILOR.yank);
      silkOf(world).tugs++;
      return;
    }
    if (foe.mood === 'idle') {
      if (me.isOn) slow(foe, 9, dt);
      else {
        // Keeps out of your way, near the posts.
        const from = { x: foe.x - top.x, y: foe.y - top.y };
        const away = Math.hypot(from.x, from.y) || 1;
        const isShy = away < 240 && top.down < 0;
        const at = me.since > 0 || !isShy ? foe.home : keepIn(foe, foe.x + from.x, foe.y + from.y);
        const sway = Math.sin(world.time * 2.1 + foe.id) * 40;
        pullTo(foe, at.x + sway, at.y, isShy ? TAILOR.walks : TAILOR.walks * 0.6, dt);
        const to =
          away < TAILOR.sees && foe.since > 0.5 && hasTurn(world, foe) ? postBeyond(world, foe) : undefined;
        if (to) {
          me.to = to;
          warn(world, foe, Math.atan2(to.y - foe.y, to.x - foe.x));
        }
      }
      foe.angle = Math.atan2(dy, dx);
    } else if (foe.mood === 'warning') {
      const { to } = me;
      if (!to) return become(foe, 'idle');
      slow(foe, 9, dt);
      foe.angle = Math.atan2(to.y - foe.y, to.x - foe.x);
      if (foe.since > TAILOR.warn) {
        become(foe, 'charging');
        const tint = ((foe.id % 5) + 5) % 5;
        me.thread = spin(world, foe, foe, tint, { lasts: TAILOR.lasts });
        tell(world, 'thread-hum', foe.x, foe.y, { n: 10, size: 0.7 });
      }
    } else if (foe.mood === 'charging') {
      const { to, thread } = me;
      if (!to) return become(foe, 'idle');
      const [tx, ty] = [to.x - foe.x, to.y - foe.y];
      const left = Math.hypot(tx, ty) || 1;
      [foe.vx, foe.vy] = [(tx / left) * TAILOR.dash, (ty / left) * TAILOR.dash];
      if (thread?.isWhole) [thread.b.x, thread.b.y] = [foe.x, foe.y];
      if (left < 46) {
        // Made it: the end round the post, and out of breath.
        if (thread?.isWhole) [thread.b.x, thread.b.y] = [to.x, to.y];
        foe.vx *= 0.1;
        foe.vy *= 0.1;
        // Its new home is still in its hall, or nobody would count it there.
        foe.home = keepIn(foe, foe.x, foe.y);
        become(foe, 'idle');
        Object.assign(me, { isOn: true, since: TAILOR.pants });
        foe.rest = Math.max(foe.rest, TAILOR.pants + 1);
      } else if (foe.since > 1.1) daze(foe);
    } else reel(foe, dt);
    roll(world, foe, dt);
  },
  isSolid: parries,
  struck: (world, foe, shot) =>
    shot.kind !== 'thrown' && parries(world, foe) ? armour(world, foe, shot) : undefined,
};

/** It backs off, but never out of its own hall with you after it. */
function keepIn({ home }: Foe, x: number, y: number): Vec {
  const hall = HOLLOWS.find((it) => Math.hypot(it.x - home.x, it.y - home.y) < HOLLOW.r);
  if (!hall) return { x, y };
  const share = Math.min(1, TAILOR.roams / (Math.hypot(x - hall.x, y - hall.y) || 1));
  return { x: hall.x + (x - hall.x) * share, y: hall.y + (y - hall.y) * share };
}

/** Up on its toes, thimble first. It cannot keep that up for ever, nor while it sews or pants. */
function parries(world: World, foe: Foe): boolean {
  if (foe.mood !== 'idle' && foe.mood !== 'warning') return false;
  return !rider(world, foe).isOn && foe.since < TAILOR.parries;
}

/** The post for its next seam: the one with you most nearly in between. Never out of its hall: that could not be won. */
function postBeyond(world: World, foe: Foe): Vec | undefined {
  const { top } = world;
  let best: Vec | undefined;
  let least = 210;
  const hall = HOLLOWS[hollowOf(foe)];
  for (const post of silkOf(world).posts) {
    const [dx, dy] = [post.x - foe.x, post.y - foe.y];
    const long = Math.hypot(dx, dy);
    if (long < TAILOR.least || long > TAILOR.most) continue;
    if (hall && Math.hypot(post.x - hall.x, post.y - hall.y) > HOLLOW.r - 60) continue;
    const [ux, uy] = [dx / long, dy / long];
    const [px, py] = [top.x - foe.x, top.y - foe.y];
    const along = clamp(px * ux + py * uy, 0, long);
    const off = Math.hypot(px - ux * along, py - uy * along);
    if (off > least || outside((foe.x + post.x) / 2, (foe.y + post.y) / 2) > -40) continue;
    [best, least] = [post, off];
  }
  return best;
}

export const LOOM_KINDS: Readonly<Record<string, Kind>> = { bobbin, pompon, tailor };
