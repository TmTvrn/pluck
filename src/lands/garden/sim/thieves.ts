// The garden's own thieves. The answer to each of them is being thrown or being carried:
//   sneezer   a rooted puffball. It breathes in and blows everything away. Bolts only tickle it, until it sneezes too soon
//             and lies there gasping. Come down on it from above and it bursts at once
//   gardener  rolls about behind shut petals. Nothing gets in, but everything shoves it: into a flower, into the wind, into
//             the next thief. Thrown, or bumped against a bank, it lies on its back and kicks
//   kite      a seed that hangs in the wind and lets motes fall. Shots from the ground go under it. Shots the wind has
//             lifted reach it, and so do you when you ride up into it or fly past
import { clamp, shortestTurn } from '../../../math/index.ts';
import type { Foe, World } from '../../../engine/model/index.ts';
import type { Kind } from '../../../engine/sim/index.ts';
import {
  FIGHT,
  FOES,
  MOVE,
  addToChain,
  become,
  daze,
  fire,
  hasTurn,
  hitFoe,
  hurtTop,
  pullTo,
  reel,
  roll,
  slow,
  tell,
  warn,
} from '../../../engine/sim/index.ts';
import { flip } from './cups.ts';
import type { Toys } from './state.ts';
import { mindOf, toysOf } from './state.ts';
import { blowAt } from './winds.ts';
import { GARDENER, KITE, SNEEZER } from './tuning.ts';

const toYou = ({ top }: World, foe: Foe): { away: number; angle: number } => ({
  away: Math.hypot(top.x - foe.x, top.y - foe.y),
  angle: Math.atan2(top.y - foe.y, top.x - foe.x),
});

const sneezer: Kind = {
  r: SNEEZER.r,
  life: SNEEZER.life,
  isRooted: true,
  update(world, foe, dt) {
    const mind = mindOf(toysOf(world), foe.id);
    const { away, angle } = toYou(world, foe);
    if (foe.mood === 'idle') {
      mind.tickled = Math.max(0, mind.tickled - 0.8 * dt);
      const cannotHold = mind.tickled >= SNEEZER.tickles;
      const wants = foe.since > SNEEZER.every && away < SNEEZER.sees && hasTurn(world, foe);
      if (!cannotHold && !wants) return;
      warn(world, foe, angle);
      // Tickled, it is half way there already.
      if (cannotHold) foe.since = SNEEZER.warn * 0.4;
      tell(world, 'puff', foe.x, foe.y);
    } else if (foe.mood === 'warning') {
      const t = clamp(foe.since / SNEEZER.warn, 0, 1);
      foe.r += 15 * t;
      if (foe.since < SNEEZER.warn - SNEEZER.locked) foe.angle += 0.9 * dt;
      if (foe.since > SNEEZER.warn) sneeze(world, foe);
    } else {
      foe.r -= 6;
      if (foe.since > FOES.dizzy) become(foe, 'idle');
    }
  },
  struck(world, foe, shot) {
    if (shot.kind === 'chip') return false;
    const mind = mindOf(toysOf(world), foe.id);
    if (foe.mood === 'dizzy') {
      // Flat, a bolt counts, but no more than that: it is all down.
      hitFoe(world, foe, shot.kind === 'thrown' ? FIGHT.thrownHit : FIGHT.boltHit);
      return true;
    }
    if (shot.kind === 'thrown') {
      addToChain(world);
      // Something up its nose as it breathes in: it bursts. Otherwise it has to sneeze that very moment.
      if (foe.mood === 'warning') hitFoe(world, foe, foe.life);
      else {
        hitFoe(world, foe, 3);
        if (foe.life > 0) sneeze(world, foe);
      }
      return true;
    }
    mind.tickled++;
    if (foe.mood === 'warning') foe.since += 0.05;
    tell(world, 'foe-block', shot.x, shot.y, { angle: Math.atan2(shot.y - foe.y, shot.x - foe.x) });
    return true;
  },
  /** On the ground you only bounce off its down, the faster the farther, and that tickles too. Flat, a dash does go home. */
  touched(world, foe) {
    const { top } = world;
    if (top.lift > 0 || top.ram > 0) return false;
    if (foe.mood === 'rising') return true;
    const isDash = top.dashing > 0;
    const [dx, dy] = [top.x - foe.x, top.y - foe.y];
    const away = Math.hypot(dx, dy) || 1;
    const over = foe.r + MOVE.r - away;
    const [nx, ny] = [dx / away, dy / away];
    top.x += nx * over;
    top.y += ny * over;
    const mine = Math.max(0, -(top.vx * nx + top.vy * ny));
    top.vx += nx * (mine * 1.6 + 200);
    top.vy += ny * (mine * 1.6 + 200);
    top.dashing = 0;
    if (foe.mood === 'dizzy') {
      if (isDash) hitFoe(world, foe, SNEEZER.dashed);
    } else mindOf(toysOf(world), foe.id).tickled += 2;
    tell(world, 'clash', foe.x + nx * foe.r, foe.y + ny * foe.r, {
      angle: Math.atan2(ny, nx),
      size: Math.min(0.6, (mine + 200) / 900),
    });
    return true;
  },
};

/** Out it comes: everyone is blown back, and seeds fly along the lanes it showed. */
function sneeze(world: World, foe: Foe): void {
  const { top } = world;
  tell(world, 'sneeze', foe.x, foe.y, { size: 0.6 });
  const { away, angle } = toYou(world, foe);
  if (away < SNEEZER.blows && !top.lift && top.down < 0 && top.ram <= 0) {
    const force = SNEEZER.force * (1 - 0.4 * (away / SNEEZER.blows));
    top.vx += Math.cos(angle) * force;
    top.vy += Math.sin(angle) * force;
    top.dashing = 0;
    top.groove = -1;
  }
  for (const shot of world.shots) {
    const [dx, dy] = [shot.x - foe.x, shot.y - foe.y];
    const far = Math.hypot(dx, dy) || 1;
    if (far > SNEEZER.blows || shot.kind === 'comet') continue;
    const speed = Math.max(420, Math.hypot(shot.vx, shot.vy));
    [shot.vx, shot.vy] = [(dx / far) * speed, (dy / far) * speed];
  }
  for (const other of world.foes) {
    const [dx, dy] = [other.x - foe.x, other.y - foe.y];
    const far = Math.hypot(dx, dy) || 1;
    if (other === foe || other.life <= 0 || far > SNEEZER.blows) continue;
    if (other.kind === 'pod' || other.kind === 'sneezer' || other.kind === 'kite') continue;
    [other.vx, other.vy] = [(dx / far) * 720, (dy / far) * 720];
    if (other.kind === 'gardener') flip(world, toysOf(world), other);
    else daze(other);
  }
  for (let i = 0; i < SNEEZER.seeds; i++) {
    const at = laneOf(foe, i);
    const out = foe.r + 14;
    fire(world, 'pellet', foe.x + Math.cos(at) * out, foe.y + Math.sin(at) * out, at, SNEEZER.seedSpeed);
  }
  // A sneeze it was tickled into takes less out of it than a whole one.
  const mind = mindOf(toysOf(world), foe.id);
  daze(foe, mind.tickled >= SNEEZER.tickles ? SNEEZER.shortFlat : SNEEZER.flat);
  mind.tickled = 0;
}
/** Which way its seeds will fly. */
export const laneOf = (foe: Foe, i: number): number => foe.angle + ((i + 0.5) / SNEEZER.seeds) * Math.PI * 2;

const gardener: Kind = {
  r: GARDENER.r,
  life: GARDENER.life,
  update(world, foe, dt) {
    const { top } = world;
    const mind = mindOf(toysOf(world), foe.id);
    const { away, angle } = toYou(world, foe);
    if (mind.tossed >= 0) mind.tossed += dt;
    if (foe.mood === 'idle') {
      Object.assign(mind, { isKicked: false, tossed: -1 });
      const sees = top.down < 0 && (foe.alert >= 0 || away < GARDENER.sees);
      if (foe.fright > 0 || !sees) {
        const around = foe.since * 0.7;
        pullTo(foe, foe.home.x + Math.cos(around) * 90, foe.home.y + Math.sin(around) * 70, 90, dt);
        foe.angle += shortestTurn(foe.angle, Math.atan2(foe.vy, foe.vx)) * 3 * dt;
      } else {
        // It keeps its shut side to you and trundles nearer.
        foe.angle += clamp(shortestTurn(foe.angle, angle), -3 * dt, 3 * dt);
        const near = away > 230 ? 1 : -0.4;
        const side = foe.id % 2 ? 0.7 : -0.7;
        const at = angle + side;
        pullTo(foe, foe.x + Math.cos(at) * 90 * near, foe.y + Math.sin(at) * 90 * near, GARDENER.walk, dt);
        if (away < GARDENER.sees && foe.since > 0.9 && hasTurn(world, foe)) warn(world, foe, angle);
      }
    } else if (foe.mood === 'warning') {
      if (foe.since < GARDENER.warn - GARDENER.locked) foe.angle = angle;
      pullTo(foe, foe.x - Math.cos(foe.angle) * 40, foe.y - Math.sin(foe.angle) * 40, 120, dt);
      if (foe.since > GARDENER.warn) {
        become(foe, 'charging');
        foe.vx = Math.cos(foe.angle) * GARDENER.rolls;
        foe.vy = Math.sin(foe.angle) * GARDENER.rolls;
      }
    } else if (foe.mood === 'charging') {
      slow(foe, 0.35, dt);
      if (foe.since > GARDENER.rollFor) {
        // It has rolled itself silly.
        mind.tossed = 0.5;
        daze(foe, GARDENER.bumped);
        foe.rest = Math.max(foe.rest, GARDENER.rest);
      }
    } else {
      reel(foe, dt);
    }
    const wasRolling = foe.mood === 'charging';
    roll(world, foe, dt);
    // Bonk: against a bank it falls over for a moment.
    if (wasRolling && foe.life > 0 && foe.mood === 'dizzy') {
      mind.tossed = 0.5;
      daze(foe, GARDENER.bumped);
    }
  },
  struck(world, foe, shot) {
    if (foe.mood === 'dizzy') return undefined;
    if (shot.kind === 'chip') return false;
    const speed = Math.hypot(shot.vx, shot.vy) || 1;
    const [nx, ny] = [shot.vx / speed, shot.vy / speed];
    tell(world, 'foe-block', shot.x, shot.y, { angle: Math.atan2(shot.y - foe.y, shot.x - foe.x) });
    if (shot.kind === 'thrown') kick(world, foe, nx, ny);
    else if (foe.mood !== 'charging') {
      foe.vx += nx * GARDENER.nudge;
      foe.vy += ny * GARDENER.nudge;
    }
    return true;
  },
  touched(world, foe) {
    const { top } = world;
    if (top.lift > 0 || top.ram > 0 || foe.mood === 'dizzy' || top.down >= 0) return false;
    if (foe.mood === 'rising') return true;
    const [dx, dy] = [foe.x - top.x, foe.y - top.y];
    const away = Math.hypot(dx, dy) || 1;
    const over = foe.r + MOVE.r - away;
    const [nx, ny] = [dx / away, dy / away];
    const theirs = -(foe.vx * nx + foe.vy * ny);
    const { isKicked } = mindOf(toysOf(world), foe.id);
    top.x -= nx * over;
    top.y -= ny * over;
    const mine = Math.max(0, top.vx * nx + top.vy * ny);
    tell(world, 'clash', foe.x - nx * foe.r, foe.y - ny * foe.r, {
      angle: Math.atan2(-ny, -nx),
      size: Math.min(1, (mine + Math.max(0, theirs)) / 900),
    });
    // The shut shell is a ball: dash into it, and off it goes.
    if (top.dashing > 0) {
      const way = bestLine(world, foe, nx, ny);
      kick(world, foe, Math.cos(way), Math.sin(way));
      addToChain(world);
    } else if (foe.mood === 'charging' && theirs > 200 && !isKicked) {
      hurtTop(world, foe.x, foe.y);
      mindOf(toysOf(world), foe.id).tossed = 0.5;
      daze(foe, GARDENER.bumped);
      foe.rest = GARDENER.rest;
      [foe.vx, foe.vy] = [nx * 220, ny * 220];
    } else {
      foe.vx += nx * (120 + mine * 0.5);
      foe.vy += ny * (120 + mine * 0.5);
    }
    top.vx -= nx * (mine + 220);
    top.vy -= ny * (mine + 220);
    return true;
  },
};

/** Off it rolls, still shut, and bowls over whoever is in the way: then it falls open itself. */
function kick(world: World, foe: Foe, nx: number, ny: number): void {
  become(foe, 'charging');
  [foe.vx, foe.vy] = [nx * GARDENER.kicked, ny * GARDENER.kicked];
  foe.angle = Math.atan2(ny, nx);
  mindOf(toysOf(world), foe.id).isKicked = true;
}

/** A dash means the flower or the thief that is roughly behind it. */
function bestLine(world: World, foe: Foe, nx: number, ny: number): number {
  const way = Math.atan2(ny, nx);
  let best = way;
  let nearest = 620;
  const open = toysOf(world).cups.filter(({ isOpen }) => isOpen);
  for (const it of [...open, ...world.foes]) {
    if (it === foe) continue;
    const [dx, dy] = [it.x - foe.x, it.y - foe.y];
    const away = Math.hypot(dx, dy);
    if (away < 60 || away > nearest || Math.abs(shortestTurn(way, Math.atan2(dy, dx))) > 0.62) continue;
    [best, nearest] = [Math.atan2(dy, dx), away];
  }
  return best;
}

/** Hangs somewhere along the wind nearest to where it was born. */
function hang(toys: Toys, foe: Foe): { x: number; y: number } {
  const mind = mindOf(toys, foe.id);
  if (mind.wind < 0) {
    let nearest = Infinity;
    toys.winds.forEach((wind, w) => {
      if (wind.isBud) return;
      wind.points.forEach((p, i) => {
        const away = Math.hypot(p.x - foe.home.x, p.y - foe.home.y);
        if (away < nearest) [nearest, mind.wind, mind.along] = [away, w, i * wind.step];
      });
    });
  }
  const wind = toys.winds[mind.wind]!;
  const long = wind.points.length * wind.step;
  const at = mind.along;
  const i = wind.isLoop
    ? Math.floor(((at % long) + long) / wind.step) % wind.points.length
    : clamp(Math.round(at / wind.step), 0, wind.points.length - 1);
  return wind.points[i]!;
}

const kite: Kind = {
  r: KITE.r,
  life: KITE.life,
  isRooted: true,
  update(world, foe, dt) {
    const toys = toysOf(world);
    const mind = mindOf(toys, foe.id);
    mind.tickled = Math.max(0, mind.tickled - 2.4 * dt);
    const { x, y } = hang(toys, foe);
    const wind = toys.winds[mind.wind]!;
    // Round and round, or to and fro where the wind has an end.
    mind.along += wind.isLoop
      ? KITE.drifts * wind.way * dt
      : Math.cos(world.time * 0.55 + foe.id) * KITE.sways * 0.55 * dt;
    const share = 1 - Math.exp(-3.5 * dt);
    foe.vx = (x - foe.x) * 3.5;
    foe.vy = (y - foe.y) * 3.5;
    foe.x += (x - foe.x) * share;
    foe.y += (y - foe.y) * share;
    const { away, angle } = toYou(world, foe);
    foe.angle += shortestTurn(foe.angle, angle) * (1 - Math.exp(-6 * dt));
    if (foe.mood === 'idle') {
      const many = world.shots.filter(({ kind }) => kind === 'mote').length;
      if (foe.since < KITE.every || away > KITE.sees || many >= KITE.most || !hasTurn(world, foe)) return;
      warn(world, foe, angle);
    } else if (foe.mood === 'warning') {
      if (foe.since < KITE.warn) return;
      for (let i = 0; i < KITE.motes; i++)
        fire(world, 'mote', foe.x, foe.y, angle + (i - (KITE.motes - 1) / 2) * 1.5, 190);
      tell(world, 'foe-spit', foe.x, foe.y, { angle });
      become(foe, 'idle');
    } else if (foe.since > FOES.dizzy) become(foe, 'idle');
  },
  struck(world, foe, shot) {
    if (shot.kind === 'chip') return false;
    if (shot.kind === 'bolt' && !toysOf(world).lifted.has(shot)) {
      // It pulls up its feet and lets the bolt go by below.
      mindOf(toysOf(world), foe.id).tickled = 1;
      return false;
    }
    hitFoe(world, foe, shot.kind === 'thrown' ? foe.life : KITE.bolt);
    return true;
  },
  canAim: (world, foe) => {
    const toys = toysOf(world);
    return world.top.lift > 0 || (toys.inside >= 0 && toys.inside === mindOf(toys, foe.id).wind);
  },
  touched(world, foe) {
    const { top } = world;
    const toys = toysOf(world);
    if (foe.mood === 'rising') return true;
    const isUp =
      top.lift > 0 || top.ram > 0 || (toys.inside >= 0 && toys.inside === mindOf(toys, foe.id).wind);
    if (!isUp || top.down >= 0) return true;
    tell(world, 'clash', foe.x, foe.y, { size: 1, angle: Math.atan2(top.vy, top.vx) });
    hitFoe(world, foe, foe.life);
    // Its colour is wind in your sails.
    top.dashRest = 0;
    top.safe = Math.max(top.safe, 0.25);
    return true;
  },
};

export const KINDS: Readonly<Record<string, Kind>> = { sneezer, gardener, kite };

/** Whether a kite could be reached from here at this moment. For the picture. */
export const isLiftedAt = (toys: Toys, x: number, y: number): boolean =>
  toys.winds.some((wind) => blowAt(wind, x, y) !== undefined);
