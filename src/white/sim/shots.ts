// Everything in flight, yours and theirs.
import { clamp, shortestTurn } from '../../math/index.ts';
import type { Shot, World } from '../model/index.ts';
import { outside } from '../model/index.ts';
import { hitBoss } from './boss.ts';
import { paceOf, struck } from './hooks.ts';
import { strikeFoe } from './foes.ts';
import { splash } from './paint.ts';
import { arcAt, hitArc } from './rings.ts';
import { addToChain, fire, isTheirs, tell } from './shared.ts';
import { hurtTop } from './hurt.ts';
import { BOSS, FIGHT, MOVE } from './tuning.ts';

const LASTS: Record<Shot['kind'], number> = {
  bolt: 5,
  thrown: 5,
  chip: FIGHT.chipLasts,
  pellet: 5,
  mote: 12,
  comet: BOSS.comet.lasts,
};

export function updateShots(world: World, dt: number): void {
  const { top } = world;
  const theirs = dt * paceOf(world);
  // Hits can clear the list, so go through a copy.
  const gone = new Set<Shot>();
  for (const shot of [...world.shots]) {
    if (gone.has(shot)) continue;
    // A winning hit clears the live list. Never resolve the remainder of its snapshot.
    if (world.shots.length === 0) break;
    const step = isTheirs(shot) ? theirs : dt;
    shot.age += step;
    if (shot.kind === 'mote') hunt(world, shot, step);
    else if (shot.kind === 'comet') loom(world, shot, step);
    shot.x += shot.vx * step;
    shot.y += shot.vy * step;
    if (shot.kind === 'comet' && shot.age > LASTS.comet) burstComet(world, shot, gone);
    else if (outside(shot.x, shot.y) > 60 || shot.age > LASTS[shot.kind]) gone.add(shot);
    else if (!isTheirs(shot)) {
      if (strike(world, shot, gone)) gone.add(shot);
    } else if (Math.hypot(shot.x - top.x, shot.y - top.y) < shot.r + MOVE.r - 5 && !isCaught(top)) {
      if (hurtTop(world, shot.x - shot.vx, shot.y - shot.vy)) gone.add(shot);
    }
  }
  if (gone.size) world.shots = world.shots.filter((shot) => !gone.has(shot));
}

/** Open hands take whatever comes, until they are full. Whoever never throws cannot hide behind them for ever. */
const isCaught = ({ isOpen, held }: World['top']): boolean => isOpen && held < FIGHT.mostHeld;

/** Motes swing round to your side when you are aiming at them, and only then come in. From Star Castle's sparks. */
function hunt({ top }: World, shot: Shot, dt: number): void {
  const [dx, dy] = [top.x - shot.x, top.y - shot.y];
  const inSights = Math.max(0, 1 - Math.abs(shortestTurn(top.aim, Math.atan2(-dy, -dx))) / 0.87);
  const farOff = clamp((Math.hypot(dx, dy) - 170) / 90, 0, 1);
  const side = shot.id % 2 ? 1 : -1;
  turnTo(shot, Math.atan2(dy, dx) + side * 0.8 * inSights * farOff, 1.9, BOSS.moteSpeed, dt);
}

/** A comet comes on slower and slower, and shooting it shoves it back. It passes through the shield and shakes it. */
function loom(world: World, shot: Shot, dt: number): void {
  const { top, boss } = world;
  const { speed, least, drag, turn } = BOSS.comet;
  const wanted = Math.max(least, speed * Math.exp(-drag * shot.age));
  const now = Math.hypot(shot.vx, shot.vy);
  const eased = now + (wanted - now) * (1 - Math.exp(-2.5 * dt));
  turnTo(shot, Math.atan2(top.y - shot.y, top.x - shot.x), turn, eased, dt);
  const arc = arcAt(boss, shot.x, shot.y, 0);
  if (!arc) return;
  // One knock on entry. A comet held against the glaze by rapid fire can linger for seconds.
  const previous = arcAt(boss, shot.x - shot.vx * dt, shot.y - shot.vy * dt, 0);
  if (previous?.ring === arc.ring && previous.slot === arc.slot) return;
  const struck = arc.ring.arcs[arc.slot]!;
  if (struck.pushSpeed < 60)
    tell(world, 'comet-through', shot.x, shot.y, { ring: arc.place, slot: arc.slot });
  struck.pushSpeed = Math.max(struck.pushSpeed, 160);
}

function turnTo(shot: Shot, wanted: number, most: number, speed: number, dt: number): void {
  const heading = Math.atan2(shot.vy, shot.vx);
  const next = heading + clamp(shortestTurn(heading, wanted), -most * dt, most * dt);
  shot.vx = Math.cos(next) * speed;
  shot.vy = Math.sin(next) * speed;
}

function burstComet(world: World, comet: Shot, gone: Set<Shot>): void {
  gone.add(comet);
  splash(world, comet.x, comet.y, 190, 4);
  tell(world, 'comet-burst', comet.x, comet.y, { tint: 4 });
}

/** What one of yours meets. True if that is the end of it. */
function strike(world: World, shot: Shot, gone: Set<Shot>): boolean {
  const { boss } = world;
  const damage = shot.kind === 'thrown' ? FIGHT.thrownHit : FIGHT.boltHit;
  for (const other of world.shots) {
    if ((other.kind !== 'mote' && other.kind !== 'comet') || gone.has(other)) continue;
    if (Math.hypot(other.x - shot.x, other.y - shot.y) > other.r + shot.r + 6) continue;
    strikeTheirs(world, shot, other, damage, gone);
    struck(world, shot);
    return true;
  }
  for (const foe of world.foes)
    if (foe.life > 0 && Math.hypot(foe.x - shot.x, foe.y - shot.y) < foe.r + shot.r) {
      if (!strikeFoe(world, foe, shot, damage)) continue;
      glance(world, shot, foe.x, foe.y);
      struck(world, shot, foe);
      return true;
    }
  if (boss.mood === 'freed' || boss.wounds >= BOSS.wounds) return false;
  const arc = arcAt(boss, shot.x, shot.y, shot.r);
  if (arc) {
    // Off the outside of a ring it glances away; off the inside, back toward the middle.
    const isOutside = Math.hypot(shot.x - boss.x, shot.y - boss.y) >= arc.ring.r;
    hitArc(world, arc.place, arc.slot, damage);
    struck(world, shot);
    glance(world, shot, boss.x, boss.y, isOutside ? 1 : -1);
    // A piercing throw punches straight through the gap it just broke.
    if (shot.kind === 'thrown' && shot.life > 1 && arc.ring.arcs[arc.slot]!.life <= 0) {
      shot.life--;
      return false;
    }
    return true;
  }
  if (Math.hypot(shot.x - boss.x, shot.y - boss.y) > boss.r + shot.r) return false;
  // A bolt from far out arrives tired. Come closer.
  const isTired = shot.kind === 'bolt' && shot.age * FIGHT.boltSpeed > BOSS.boltReach;
  hitBoss(world, isTired ? damage * BOSS.tired : damage, shot.kind === 'thrown' ? 'thrown' : 'bolt');
  if (boss.wounds < BOSS.wounds) glance(world, shot, boss.x, boss.y);
  return true;
}

function strikeTheirs(world: World, shot: Shot, other: Shot, damage: number, gone: Set<Shot>): void {
  addToChain(world);
  other.life -= damage;
  if (other.kind === 'mote') {
    gone.add(other);
    tell(world, 'mote-burst', other.x, other.y);
  } else if (other.life <= 0) burstComet(world, other, gone);
  else {
    const speed = Math.hypot(shot.vx, shot.vy) || 1;
    other.vx += (shot.vx / speed) * 70 * damage;
    other.vy += (shot.vy / speed) * 70 * damage;
    other.r = 20 + 4 * other.life;
    tell(world, 'comet-hit', other.x, other.y, { n: other.life });
  }
}

/** A bolt breaks in two on whatever it hits, and the halves fly on for a moment and count as hits. They break no further. */
function glance(world: World, shot: Shot, x: number, y: number, side = 1): void {
  if (shot.kind !== 'bolt' || shot.isChild) return;
  const out = Math.atan2((shot.y - y) * side, (shot.x - x) * side);
  const mirrored = 2 * out - Math.atan2(shot.vy, shot.vx) + Math.PI;
  for (let i = 0; i < FIGHT.chips; i++) {
    const fan = ((i / (FIGHT.chips - 1)) * 2 - 1) * FIGHT.chipApart;
    const angle = out + clamp(shortestTurn(out, mirrored + fan), -1.4, 1.4);
    const [px, py] = [shot.x + Math.cos(out) * 16, shot.y + Math.sin(out) * 16];
    fire(world, 'chip', px, py, angle, FIGHT.chipSpeed);
  }
  tell(world, 'ricochet', shot.x, shot.y, { angle: out });
}
