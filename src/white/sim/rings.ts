// The Still's shield: three rings of porcelain, each turning against the next. Every arc is on a spring.
import { TAU, mod } from '../../math/index.ts';
import type { Vec } from '../../math/index.ts';
import type { Arc, Boss, Ring, World } from '../model/index.ts';
import { splash } from './paint.ts';
import { addToChain, tell } from './shared.ts';
import { hurtTop } from './hurt.ts';
import { BOSS, MOVE } from './tuning.ts';

const ARC = TAU / BOSS.arcs;

export function makeRing(id: number, place: number, grown = 1): Ring {
  const arc = (): Arc => ({ life: BOSS.arcLife, push: 0, pushSpeed: 0, grown, sinceHit: 99 });
  const arcs = Array.from({ length: BOSS.arcs }, arc);
  return { id, r: BOSS.ringRadii[place]!, turn: place * 0.4, speed: BOSS.ringSpeeds[place]!, arcs };
}

export function updateRings(world: World, dt: number): void {
  const { boss } = world;
  boss.rings.forEach((ring, place) => {
    ring.turn = mod(ring.turn + ring.speed * (1 + 0.35 * boss.wounds) * dt, TAU);
    ring.r += (BOSS.ringRadii[place]! - ring.r) * (1 - Math.exp(-2.5 * dt));
    ring.arcs.forEach((arc, slot) => {
      arc.sinceHit += dt;
      arc.pushSpeed += (-arc.push * 420 - arc.pushSpeed * 9) * dt;
      arc.push += arc.pushSpeed * dt;
      if (arc.life > 0) arc.grown = Math.min(1, arc.grown + dt * 1.6);
      else if (arc.sinceHit > BOSS.regrow && boss.mood !== 'freed') {
        Object.assign(arc, { life: BOSS.arcLife, grown: 0 });
        const at = arcMiddle(boss, ring, slot);
        tell(world, 'arc-grow', at.x, at.y, { ring: place, slot });
      }
    });
  });
  touchTop(world);
}

export function arcMiddle(boss: Boss, ring: Ring, slot: number): Vec {
  const angle = ring.turn + (slot + 0.5) * ARC;
  const r = ring.r + ring.arcs[slot]!.push;
  return { x: boss.x + Math.cos(angle) * r, y: boss.y + Math.sin(angle) * r };
}

/** The arc at a point, if one stands there. */
export function arcAt(
  boss: Boss,
  x: number,
  y: number,
  r: number,
): { ring: Ring; place: number; slot: number } | undefined {
  const dx = x - boss.x;
  const dy = y - boss.y;
  const away = Math.hypot(dx, dy);
  for (let place = boss.rings.length - 1; place >= 0; place--) {
    const ring = boss.rings[place]!;
    if (Math.abs(away - ring.r) > BOSS.arcHalf + r) continue;
    const slot = Math.floor(mod(Math.atan2(dy, dx) - ring.turn, TAU) / ARC);
    if (ring.arcs[slot]!.life > 0 && ring.arcs[slot]!.grown > 0.5) return { ring, place, slot };
  }
  return undefined;
}

export function hitArc(world: World, place: number, slot: number, damage: number): void {
  const { boss } = world;
  const ring = boss.rings[place]!;
  const arc = ring.arcs[slot]!;
  const at = arcMiddle(boss, ring, slot);
  arc.life = Math.max(0, arc.life - damage);
  arc.pushSpeed -= 130 * damage;
  arc.sinceHit = 0;
  addToChain(world);
  const more = { ring: place, slot, n: arc.life, angle: Math.atan2(at.y - boss.y, at.x - boss.x) };
  if (arc.life > 0) {
    tell(world, arc.life === BOSS.arcLife - 1 ? 'arc-crack' : 'arc-hit', at.x, at.y, more);
    return;
  }
  tell(world, 'arc-burst', at.x, at.y, more);
  splash(world, at.x, at.y, 120);
  if (ring.arcs.every(({ life }) => life <= 0)) loseRing(world, place);
}

/** As in Star Castle: lose the outermost whole ring and the others move out, and a new one grows in the middle. */
function loseRing(world: World, place: number): void {
  const { boss } = world;
  tell(world, 'ring-gone', boss.x, boss.y, { ring: place, size: boss.rings[place]!.r });
  splash(world, boss.x, boss.y, boss.rings[place]!.r + 130);
  if (place !== boss.rings.length - 1 || !boss.hasSpare) return;
  boss.hasSpare = false;
  boss.rings.pop();
  boss.rings.unshift(makeRing(world.nextId++, 0, 0));
  boss.rings.forEach((ring, i) => {
    ring.speed = BOSS.ringSpeeds[i]!;
  });
  boss.rings[0]!.r = BOSS.r;
}

/** Nothing whole stands between it and a point. */
export function hasClearLine({ boss }: World, to: Vec): boolean {
  const angle = Math.atan2(to.y - boss.y, to.x - boss.x);
  return boss.rings.every((ring) => {
    const slot = Math.floor(mod(angle - ring.turn, TAU) / ARC);
    return ring.arcs[slot]!.life <= 0;
  });
}

/** You bounce off it. Ram it hard and it feels that too. */
function touchTop(world: World): void {
  const { top, boss } = world;
  if (top.down >= 0 || boss.mood === 'freed') return;
  const hit = arcAt(boss, top.x, top.y, MOVE.r);
  if (!hit) return;
  const dx = top.x - boss.x;
  const dy = top.y - boss.y;
  const away = Math.hypot(dx, dy) || 1;
  const side = away >= hit.ring.r ? 1 : -1;
  const [nx, ny] = [(dx / away) * side, (dy / away) * side];
  const clear = hit.ring.r + side * (BOSS.arcHalf + MOVE.r + 1);
  top.x = boss.x + (dx / away) * clear;
  top.y = boss.y + (dy / away) * clear;
  const into = -(top.vx * nx + top.vy * ny);
  if (into <= 0) return;
  top.vx += nx * into * 1.7;
  top.vy += ny * into * 1.7;
  const isRam = top.dashing > 0;
  if (isRam) hitArc(world, hit.place, hit.slot, 2);
  else if (into > 200) tell(world, 'wall', top.x, top.y, { size: Math.min(1, into / 700) });
}

/** The organ itself is hard and hot. */
export function touchBoss(world: World): void {
  const { top, boss } = world;
  if (boss.mood === 'freed' || top.down >= 0) return;
  const away = Math.hypot(top.x - boss.x, top.y - boss.y) || 1;
  const over = boss.r + MOVE.r - away;
  if (over <= 0) return;
  top.x += ((top.x - boss.x) / away) * over;
  top.y += ((top.y - boss.y) / away) * over;
  hurtTop(world, boss.x, boss.y);
}
