// What stands between the shore and the Still: blank tops that duel you, and rooted pods that spit something to catch.
import type { Foe, World } from '../model/index.ts';
import { outside } from '../model/index.ts';
import { splash } from './paint.ts';
import { addToChain, fire, tell } from './shared.ts';
import { hurtTop } from './hurt.ts';
import { FOES, MOVE } from './tuning.ts';

const PLACES: readonly (readonly [Foe['kind'], number, number])[] = [
  ['pod', 180, 1760],
  ['rival', 560, 1500],
  ['rival', 900, 1330],
  ['pod', 1060, 1240],
  ['pod', 560, 1080],
  ['rival', -900, 1060],
  ['rival', -1100, 960],
  ['pod', -760, 1000],
  ['pod', 180, 830],
];

export function makeFoes(): Foe[] {
  return PLACES.map(([kind, x, y], i) => ({
    id: -100 - i,
    kind,
    x,
    y,
    home: { x, y },
    vx: 0,
    vy: 0,
    r: kind === 'rival' ? 26 : 30,
    life: kind === 'rival' ? FOES.rivalLife : FOES.podLife,
    mood: 'idle',
    since: i * 0.4,
    angle: Math.PI / 2,
    turn: 0,
    full: 0.7,
    isDrinking: false,
  }));
}

export function updateFoes(world: World, dt: number): void {
  for (const foe of world.foes) {
    foe.since += dt;
    if (foe.kind === 'rival') updateRival(world, foe, dt);
    else updatePod(world, foe);
    touch(world, foe);
  }
  world.foes = world.foes.filter((foe) => foe.life > 0);
}

const become = (foe: Foe, mood: Foe['mood']): void => {
  foe.mood = mood;
  foe.since = 0;
};

/** Circles its home; seeing you it digs in, leans back, and comes straight at you. */
function updateRival(world: World, foe: Foe, dt: number): void {
  const { top } = world;
  const [dx, dy] = [top.x - foe.x, top.y - foe.y];
  const away = Math.hypot(dx, dy);
  foe.turn -= (foe.mood === 'dizzy' ? 6 : foe.mood === 'warning' ? 34 : 20) * dt;
  if (foe.mood === 'idle') {
    const around = foe.since * 0.9;
    pullTo(foe, foe.home.x + Math.cos(around) * 80, foe.home.y + Math.sin(around) * 60, 260, dt);
    if (away < FOES.rivalSees && top.down < 0 && foe.since > 0.8) {
      become(foe, 'warning');
      tell(world, 'foe-warn', foe.x, foe.y, { angle: Math.atan2(dy, dx) });
    }
  } else if (foe.mood === 'warning') {
    foe.angle = Math.atan2(dy, dx);
    pullTo(foe, foe.x - Math.cos(foe.angle) * 30, foe.y - Math.sin(foe.angle) * 30, 120, dt);
    if (foe.since > 0.55) {
      become(foe, 'charging');
      foe.vx = Math.cos(foe.angle) * FOES.rivalCharge;
      foe.vy = Math.sin(foe.angle) * FOES.rivalCharge;
    }
  } else {
    const slow = Math.exp(-(foe.mood === 'charging' ? 0.8 : 2.4) * dt);
    foe.vx *= slow;
    foe.vy *= slow;
    if (foe.since > (foe.mood === 'charging' ? 0.9 : 1.1)) become(foe, 'idle');
  }
  foe.x += foe.vx * dt;
  foe.y += foe.vy * dt;
  const over = outside(foe.x, foe.y) + foe.r;
  if (over > 0) {
    const nx = outside(foe.x + 1, foe.y) - outside(foe.x - 1, foe.y);
    const ny = outside(foe.x, foe.y + 1) - outside(foe.x, foe.y - 1);
    const length = Math.hypot(nx, ny) || 1;
    foe.x -= (nx / length) * over;
    foe.y -= (ny / length) * over;
    const into = (foe.vx * nx + foe.vy * ny) / length;
    if (into > 0) {
      foe.vx -= (nx / length) * into * 1.7;
      foe.vy -= (ny / length) * into * 1.7;
    }
  }
}

function pullTo(foe: Foe, x: number, y: number, most: number, dt: number): void {
  const [dx, dy] = [x - foe.x, y - foe.y];
  const away = Math.hypot(dx, dy) || 1;
  const want = Math.min(most, away * 3);
  const share = 1 - Math.exp(-5 * dt);
  foe.vx += ((dx / away) * want - foe.vx) * share;
  foe.vy += ((dy / away) * want - foe.vy) * share;
}

function updatePod(world: World, foe: Foe): void {
  const { top } = world;
  const [dx, dy] = [top.x - foe.x, top.y - foe.y];
  if (foe.mood === 'idle') {
    if (foe.since < FOES.podEvery || Math.hypot(dx, dy) > FOES.podSees || top.down >= 0) return;
    foe.angle = Math.atan2(dy, dx);
    become(foe, 'warning');
    tell(world, 'foe-warn', foe.x, foe.y, { angle: foe.angle });
  } else if (foe.since > 0.6) {
    const at = foe.angle;
    for (const side of [-0.16, 0.16])
      fire(world, 'pellet', foe.x + Math.cos(at) * foe.r, foe.y + Math.sin(at) * foe.r, at + side, 280);
    tell(world, 'foe-spit', foe.x, foe.y, { angle: at });
    become(foe, 'idle');
  }
}

/** Two tops meeting: both are thrown, and whoever came in slower takes the harm. Dashing always wins. */
function touch(world: World, foe: Foe): void {
  const { top } = world;
  if (top.down >= 0) return;
  const [dx, dy] = [top.x - foe.x, top.y - foe.y];
  const away = Math.hypot(dx, dy) || 1;
  const over = foe.r + MOVE.r - away;
  if (over <= 0) return;
  const [nx, ny] = [dx / away, dy / away];
  top.x += nx * over;
  top.y += ny * over;
  const mine = Math.max(0, -(top.vx * nx + top.vy * ny));
  const theirs = Math.max(0, foe.vx * nx + foe.vy * ny);
  const throwApart = 240 + 0.7 * (mine + theirs);
  top.vx += nx * throwApart;
  top.vy += ny * throwApart;
  if (foe.kind === 'rival') {
    foe.vx -= nx * throwApart;
    foe.vy -= ny * throwApart;
  }
  tell(world, 'clash', foe.x + nx * foe.r, foe.y + ny * foe.r, {
    angle: Math.atan2(ny, nx),
    size: Math.min(1, throwApart / 900),
  });
  if (top.dashing > 0 || mine > theirs + 40)
    hitFoe(world, foe, top.dashing > 0 ? 3 : 1 + Math.round(top.spin));
  else if (theirs > 200) hurtTop(world, foe.x, foe.y);
  if (foe.kind === 'rival') become(foe, 'dizzy');
}

export function hitFoe(world: World, foe: Foe, damage: number): void {
  foe.life -= damage;
  addToChain(world);
  tell(world, 'foe-hit', foe.x, foe.y, { n: Math.max(0, foe.life) });
  if (foe.life > 0) return;
  splash(world, foe.x, foe.y, FOES.release * (0.75 + 0.25 * foe.full));
  world.top.spin = Math.min(1, world.top.spin + 0.1);
  tell(world, 'foe-burst', foe.x, foe.y);
}
