// The Still. It cannot reach you, so it throws; and if you open a way in to its heart, you have opened a way out for it.
import { clamp, shortestTurn } from '../../math/index.ts';
import type { Boss, BossAct, World } from '../model/index.ts';
import { splash, spread } from './paint.ts';
import { hasClearLine, makeRing, touchBoss } from './rings.ts';
import { addToChain, chance, fire, tell } from './shared.ts';
import { hurtTop } from './hurt.ts';
import { BOSS, MOVE } from './tuning.ts';

export function makeBoss(): Boss {
  return {
    x: 0,
    y: 0,
    r: BOSS.r,
    mood: 'asleep',
    act: 'fan',
    since: 0,
    gaze: Math.PI / 2,
    life: BOSS.lifePerWound,
    wounds: 0,
    clear: 0,
    rest: 1,
    rings: [makeRing(-1, 0), makeRing(-2, 1), makeRing(-3, 2)],
    hasSpare: true,
    isBare: false,
  };
}

const become = (boss: Boss, mood: Boss['mood']): void => {
  boss.mood = mood;
  boss.since = 0;
  boss.isBare = mood === 'reeling' || (mood === 'warning' && boss.act === 'blast');
};

export function updateBoss(world: World, dt: number): void {
  const { boss, top } = world;
  boss.since += dt;
  if (boss.mood === 'freed') {
    if (boss.since > 6 && world.phase === 'play') {
      world.phase = 'won';
      world.phaseTime = 0;
      tell(world, 'won', boss.x, boss.y);
    }
    return;
  }
  const away = Math.hypot(top.x - boss.x, top.y - boss.y);
  const toTop = Math.atan2(top.y - boss.y, top.x - boss.x);
  if (boss.mood === 'asleep') {
    if (away < BOSS.wakeWithin && top.down < 0) {
      become(boss, 'awake');
      boss.rest = 1.4;
      tell(world, 'boss-wake', boss.x, boss.y);
    }
    return;
  }
  // Its eye is always on you, except in the last moment of the big one: that is when to get out of the way.
  const isSet =
    boss.mood === 'blasting' || (boss.act === 'blast' && boss.mood === 'warning' && boss.since > 0.6);
  const isLeading = boss.mood === 'warning' && boss.act === 'fan';
  const wanted = isLeading ? toTop + leadOn(world, away) : toTop;
  if (!isSet) boss.gaze += clamp(shortestTurn(boss.gaze, wanted), -4 * dt, 4 * dt);
  touchBoss(world);
  const canSee = top.down < 0 && away < 1000;
  boss.clear = canSee && hasClearLine(world, top) ? boss.clear + dt : 0;

  if (boss.mood === 'awake') {
    boss.rest -= dt;
    if (!canSee) return;
    if (boss.clear > BOSS.clearFor) warn(world, 'blast');
    else if (boss.rest <= 0) warn(world, chance(world) < 0.4 && countMotes(world) < 3 ? 'motes' : 'fan');
  } else if (boss.mood === 'warning') {
    if (boss.since > BOSS.warn[boss.act]) act(world);
  } else if (boss.mood === 'blasting') {
    blast(world, dt);
    if (boss.since > BOSS.blastFor) settle(boss);
  } else if (boss.since > BOSS.reel) settle(boss);
}

/** How far round you will have gone by the time a pellet gets there. */
function leadOn({ boss, top }: World, away: number): number {
  const round = ((top.x - boss.x) * top.vy - (top.y - boss.y) * top.vx) / (away * away || 1);
  return round * (Math.max(0, away - boss.r) / BOSS.fanSpeed) * BOSS.lead;
}

const countMotes = ({ shots }: World): number => shots.filter(({ kind }) => kind === 'mote').length;

function warn(world: World, act: BossAct): void {
  const { boss } = world;
  boss.act = act;
  become(boss, 'warning');
  tell(world, 'boss-warn', boss.x, boss.y, { act, angle: boss.gaze });
}

function settle(boss: Boss): void {
  become(boss, 'awake');
  boss.rest = BOSS.rest - 0.25 * boss.wounds;
  boss.clear = 0;
}

/** What it throws passes between its own arcs as if they were not there. */
function act(world: World): void {
  const { boss } = world;
  const [x, y] = [boss.x + Math.cos(boss.gaze) * boss.r, boss.y + Math.sin(boss.gaze) * boss.r];
  if (boss.act === 'blast') {
    become(boss, 'blasting');
    tell(world, 'boss-blast', boss.x, boss.y, { angle: boss.gaze });
    return;
  }
  if (boss.act === 'fan') {
    const count = 3 + boss.wounds;
    for (let i = 0; i < count; i++)
      fire(world, 'pellet', x, y, boss.gaze + (i - (count - 1) / 2) * 0.2, BOSS.fanSpeed);
  } else for (const side of [-0.5, 0.5]) fire(world, 'mote', x, y, boss.gaze + side, 170);
  tell(world, 'boss-spit', x, y, { act: boss.act, angle: boss.gaze });
  settle(boss);
}

/** A wall of blank straight down its gaze. It takes two blades, and the colour with them. */
function blast(world: World, dt: number): void {
  const { boss, top } = world;
  const [cos, sin] = [Math.cos(boss.gaze), Math.sin(boss.gaze)];
  const reach = Math.min(1200, 200 + boss.since * 5200);
  for (let far = 420; far < reach; far += 70)
    spread(world, boss.x + cos * far, boss.y + sin * far, BOSS.blastHalf + 25, -7 * dt);
  const along = (top.x - boss.x) * cos + (top.y - boss.y) * sin;
  const across = Math.abs((top.y - boss.y) * cos - (top.x - boss.x) * sin);
  if (along > 0 && along < reach && across < BOSS.blastHalf + MOVE.r) hurtTop(world, boss.x, boss.y, 2);
}

export function hitBoss(world: World, damage: number): void {
  const { boss } = world;
  if (boss.mood === 'freed' || boss.mood === 'asleep') return;
  boss.life -= damage * (boss.isBare ? 2 : 1);
  addToChain(world);
  tell(world, 'boss-hit', boss.x, boss.y, { n: Math.max(0, boss.life), angle: boss.gaze });
  if (boss.life > 0) return;
  boss.wounds++;
  if (boss.wounds >= BOSS.wounds) {
    become(boss, 'freed');
    world.shots.length = 0;
    tell(world, 'boss-freed', boss.x, boss.y);
    return;
  }
  boss.life = BOSS.lifePerWound;
  boss.hasSpare = true;
  splash(world, boss.x, boss.y, 300 + 160 * boss.wounds);
  tell(world, 'boss-wound', boss.x, boss.y, { n: boss.wounds });
  // Its shield closes again, and you are thrown clear of it.
  for (const ring of boss.rings)
    for (const arc of ring.arcs) if (arc.life <= 0) Object.assign(arc, { life: BOSS.arcLife, grown: 0 });
  const { top } = world;
  const away = Math.hypot(top.x, top.y) || 1;
  if (away < 440) {
    [top.x, top.y] = [(top.x / away) * 440, (top.y / away) * 440];
    [top.vx, top.vy] = [(top.x / 440) * 700, (top.y / 440) * 700];
    top.safe = Math.max(top.safe, 1);
  }
  become(boss, 'reeling');
}
