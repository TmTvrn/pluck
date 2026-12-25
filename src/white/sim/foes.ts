// What stands between the shore and the Still: blank tops that duel you, and rooted pods that spit something to catch.
import type { Foe, World } from '../model/index.ts';
import { outside } from '../model/index.ts';
import { splash } from './paint.ts';
import { addToChain, fire, tell } from './shared.ts';
import { clearHollow } from './hollows.ts';
import { hurtTop } from './hurt.ts';
import { FOES, MOVE, RAM } from './tuning.ts';

const COURIER = -109;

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
  ['rival', -1080, 1940], // the courier
  // Poppy cup: easy catches on the way in, rivals defending the pool and its outer lip.
  ['pod', -60, 7970],
  ['rival', -700, 7650],
  ['rival', -320, 7420],
  ['pod', -850, 7150],
  ['pod', 1000, 7520],
  ['rival', 850, 7000],
  // Honeycomb: crossfire from opposite lobes.
  ['pod', 660, 5960],
  ['pod', 1050, 5340],
  ['rival', 490, 5410],
  ['pod', -450, 5470],
  ['rival', -850, 5790],
  ['rival', -890, 5120],
  // Fern lake: a pair of ambushers and the sentries on the two outside paths.
  ['rival', -490, 4030],
  ['rival', -610, 3290],
  ['pod', -910, 3590],
  ['pod', -130, 3060],
  ['rival', 1010, 3730],
  ['pod', -960, 2480],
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
    // Drinking thieves grow fatter and richer as they fill up with stolen colour.
    foe.r = (foe.kind === 'rival' ? 24 : 28) + 6 * foe.full;
    if (foe.kind === 'rival') updateRival(world, foe, dt);
    else updatePod(world, foe);
    touch(world, foe);
  }
  knockDizzyIntoFoes(world);
  world.foes = world.foes.filter((foe) => foe.life > 0);
}

const become = (foe: Foe, mood: Foe['mood']): void => {
  foe.mood = mood;
  foe.since = 0;
};

/** Drinks nearby colour, defends its pool, and once full lugs its stolen load toward the Still. */
function updateRival(world: World, foe: Foe, dt: number): void {
  const { top } = world;
  const [dx, dy] = [top.x - foe.x, top.y - foe.y];
  const away = Math.hypot(dx, dy);
  const weight = 1 - 0.2 * foe.full;
  foe.turn -= (foe.mood === 'dizzy' ? 6 : foe.mood === 'warning' ? 36 : foe.isDrinking ? 14 : 20) * dt;
  if (foe.mood === 'idle') {
    if (foe.id === COURIER) {
      // The courier avoids a fight. Chase it through the orchard, or cut it off from the meadow.
      // Commit to the run once startled. A hit from another rival still leaves it dizzy.
      if (away < 390 && top.down < 0 && foe.y > 1370) foe.angle = -Math.PI / 2;
      const fleeing = foe.angle < 0;
      const weave = Math.sin(foe.since * 4) * 66;
      pullTo(foe, foe.home.x + weave, fleeing ? 1280 : foe.home.y, 415 * weight, dt);
      if (foe.y < 1310 && away > 520) foe.angle = Math.PI / 2;
    } else if (foe.full >= 0.92 && !foe.isDrinking && Math.hypot(foe.x, foe.y) > 460) {
      // Full thief carries its stolen colour slowly toward the Still so you can catch it on the way.
      pullTo(foe, 0, 0, 150, dt);
    } else if (foe.isDrinking) {
      // Stop and savour the pool while drinking, defending it if you close in.
      foe.vx *= Math.exp(-5 * dt);
      foe.vy *= Math.exp(-5 * dt);
    } else {
      const around = foe.since * 0.9;
      pullTo(foe, foe.home.x + Math.cos(around) * 80, foe.home.y + Math.sin(around) * 60, 260 * weight, dt);
    }
    const sight = foe.isDrinking ? FOES.rivalSees * 1.15 : FOES.rivalSees;
    if (foe.id !== COURIER && away < sight && top.down < 0 && foe.since > 0.8) {
      become(foe, 'warning');
      tell(world, 'foe-warn', foe.x, foe.y, { angle: Math.atan2(dy, dx) });
    }
  } else if (foe.mood === 'warning') {
    foe.angle = Math.atan2(dy, dx);
    pullTo(foe, foe.x - Math.cos(foe.angle) * 34, foe.y - Math.sin(foe.angle) * 34, 130, dt);
    if (foe.since > 0.55) {
      become(foe, 'charging');
      const charge = FOES.rivalCharge * weight;
      foe.vx = Math.cos(foe.angle) * charge;
      foe.vy = Math.sin(foe.angle) * charge;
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
      // Knocking a dizzy rival hard into a bank cracks it.
      if (foe.mood === 'dizzy' && into > 260) hitFoe(world, foe, 1);
    }
  }
}

/** A dizzy rival knocked into another foe bowls them both over. */
function knockDizzyIntoFoes(world: World): void {
  const { foes } = world;
  for (let i = 0; i < foes.length; i++) {
    const a = foes[i]!;
    if (a.life <= 0 || a.mood !== 'dizzy') continue;
    const speed = Math.hypot(a.vx, a.vy);
    if (speed < 220) continue;
    for (let j = 0; j < foes.length; j++) {
      if (i === j) continue;
      const b = foes[j]!;
      if (b.life <= 0) continue;
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const away = Math.hypot(dx, dy) || 1;
      const over = a.r + b.r - away;
      if (over <= 0) continue;
      const [nx, ny] = [dx / away, dy / away];
      a.x -= nx * over * 0.5;
      a.y -= ny * over * 0.5;
      if (b.kind === 'rival') {
        b.x += nx * over * 0.5;
        b.y += ny * over * 0.5;
        b.vx += nx * speed * 0.7;
        b.vy += ny * speed * 0.7;
        become(b, 'dizzy');
      }
      a.vx *= -0.4;
      a.vy *= -0.4;
      hitFoe(world, b, 2);
      tell(world, 'clash', (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, {
        angle: Math.atan2(ny, nx),
        size: Math.min(1, speed / 700),
      });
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

/** First pod on the slope spits one slow pellet to teach catching safely; later pods spit a pair. */
function updatePod(world: World, foe: Foe): void {
  const { top } = world;
  const [dx, dy] = [top.x - foe.x, top.y - foe.y];
  const isFirst = foe.id === -100;
  const every = isFirst ? FOES.podEvery * 1.25 : FOES.podEvery;
  if (foe.mood === 'idle') {
    if (foe.since < every || Math.hypot(dx, dy) > FOES.podSees || top.down >= 0) return;
    foe.angle = Math.atan2(dy, dx);
    become(foe, 'warning');
    tell(world, 'foe-warn', foe.x, foe.y, { angle: foe.angle });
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

/** Two tops meeting: speed, angle and spin decide the clash; both are flung. Dashing always wins. */
function touch(world: World, foe: Foe): void {
  const { top } = world;
  if (top.down >= 0 || world.thrown >= 0) return;
  const [dx, dy] = [top.x - foe.x, top.y - foe.y];
  const away = Math.hypot(dx, dy) || 1;
  const over = foe.r + MOVE.r - away;
  if (over <= 0) return;
  const [nx, ny] = [dx / away, dy / away];
  if (top.ram > 0) {
    // Straight through, one after the other.
    tell(world, 'clash', foe.x + nx * foe.r, foe.y + ny * foe.r, { angle: Math.atan2(ny, nx), size: 1 });
    hitFoe(world, foe, RAM.foeHit);
    return;
  }
  top.x += nx * over;
  top.y += ny * over;
  const mine = Math.max(0, -(top.vx * nx + top.vy * ny)) + top.spin * 110;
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
  // The courier is a cache of colour. Its larger splash wakes both banks of the pass.
  const release = foe.id === COURIER ? FOES.release * 1.45 : FOES.release;
  splash(world, foe.x, foe.y, release * (0.65 + 0.55 * foe.full));
  world.top.spin = Math.min(1, world.top.spin + 0.1);
  tell(world, 'foe-burst', foe.x, foe.y);
  clearHollow(world, foe);
  // The sentry's last cell splits open and releases the honey stored inside the comb.
  if (foe.id === -116) {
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
