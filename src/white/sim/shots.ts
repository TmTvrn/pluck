// Everything in flight, yours and theirs.
import { clamp, shortestTurn } from '../../math/index.ts';
import type { Shot, World } from '../model/index.ts';
import { outside } from '../model/index.ts';
import { hitBoss } from './boss.ts';
import { hitFoe } from './foes.ts';
import { arcAt, hitArc } from './rings.ts';
import { addToChain, tell } from './shared.ts';
import { hurtTop } from './hurt.ts';
import { FIGHT, MOVE } from './tuning.ts';

export function updateShots(world: World, dt: number): void {
  const { top } = world;
  // Hits can clear the list, so go through a copy.
  const gone = new Set<Shot>();
  for (const shot of [...world.shots]) {
    if (gone.has(shot)) continue;
    shot.age += dt;
    if (shot.kind === 'mote') home(world, shot, dt);
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    if (outside(shot.x, shot.y) > 60 || shot.age > (shot.kind === 'mote' ? 12 : 5)) gone.add(shot);
    else if (shot.kind === 'bolt' || shot.kind === 'thrown') {
      if (strike(world, shot, gone)) gone.add(shot);
    } else if (Math.hypot(shot.x - top.x, shot.y - top.y) < shot.r + MOVE.r - 5 && !top.isOpen) {
      if (hurtTop(world, shot.x - shot.vx, shot.y - shot.vy)) gone.add(shot);
    }
  }
  if (gone.size) world.shots = world.shots.filter((shot) => !gone.has(shot));
}

/** Motes drift after you, slow to turn. */
function home({ top }: World, shot: Shot, dt: number): void {
  const heading = Math.atan2(shot.vy, shot.vx);
  const wanted = Math.atan2(top.y - shot.y, top.x - shot.x);
  const next = heading + clamp(shortestTurn(heading, wanted), -1.5 * dt, 1.5 * dt);
  const speed = 170;
  shot.vx = Math.cos(next) * speed;
  shot.vy = Math.sin(next) * speed;
}

/** What one of yours meets. True if that is the end of it. */
function strike(world: World, shot: Shot, gone: Set<Shot>): boolean {
  const { boss } = world;
  const damage = shot.kind === 'thrown' ? FIGHT.thrownHit : FIGHT.boltHit;
  for (const other of world.shots) {
    if (other.kind !== 'mote' || gone.has(other)) continue;
    if (Math.hypot(other.x - shot.x, other.y - shot.y) > other.r + shot.r + 6) continue;
    gone.add(other);
    addToChain(world);
    tell(world, 'mote-burst', other.x, other.y);
    return true;
  }
  for (const foe of world.foes)
    if (foe.life > 0 && Math.hypot(foe.x - shot.x, foe.y - shot.y) < foe.r + shot.r) {
      hitFoe(world, foe, damage);
      return true;
    }
  if (boss.mood === 'freed') return false;
  const arc = arcAt(boss, shot.x, shot.y, shot.r);
  if (arc) {
    hitArc(world, arc.place, arc.slot, damage);
    return true;
  }
  if (Math.hypot(shot.x - boss.x, shot.y - boss.y) > boss.r + shot.r) return false;
  hitBoss(world, damage);
  return true;
}
