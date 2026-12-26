// Lump's shield: coils of wet clay on a turning wheel. Bolts pock it, throws punch through it, and leaning your blades
// against it as it goes round shaves it off like a lathe. Left alone it is smoothed over again.
import { TAU, clamp } from '../../../math/index.ts';
import type { World } from '../../../engine/model/index.ts';
import { MOVE, addToChain, drill, tell } from '../../../engine/sim/index.ts';
import type { Coil, Works } from './state.ts';
import { lumpsWheel } from './state.ts';
import { CLAY } from './tuning.ts';

const { slots } = CLAY;

export const rollOut = (place: number, tint: number): Coil => ({
  place,
  r: CLAY.radii[place]!,
  tint,
  thick: new Float32Array(slots).fill(1),
  alone: new Float32Array(slots).fill(9),
  grown: -0.35 * place,
});

const slotAt = (angle: number, turn: number): number => ((((angle - turn) / TAU) % 1) + 1) * slots;

/** How thick the clay is at an angle, seen from outside. */
export function thickAt(coil: Coil, angle: number, turn: number): number {
  const at = slotAt(angle, turn);
  const i = Math.floor(at);
  const share = at - i;
  const { thick, grown } = coil;
  return (
    (thick[i % slots]! * (1 - share) + thick[(i + 1) % slots]! * share) * clamp(grown / CLAY.grows, 0, 1)
  );
}
export const depthOf = (thick: number): number => (thick < CLAY.smear ? 0 : CLAY.thin + CLAY.thick * thick);

/** Takes some off, most in the middle. Returns how much came away. */
export function cut(coil: Coil, angle: number, turn: number, much: number, spread: number): number {
  const middle = slotAt(angle, turn);
  let lost = 0;
  for (let i = Math.floor(middle - spread * 1.6); i <= Math.ceil(middle + spread * 1.6); i++) {
    const k = ((i % slots) + slots) % slots;
    const off = (i - middle) / spread;
    const off2 = Math.min(coil.thick[k]!, much * Math.exp(-off * off * 1.4));
    coil.thick[k]! -= off2;
    coil.alone[k] = 0;
    lost += off2;
  }
  return lost;
}

export function updateClay(world: World, works: Works, isHealing: boolean, dt: number): void {
  const { boss } = world;
  const wheel = lumpsWheel(works);
  works.sinceCurl += dt;
  const heals = CLAY.heals[Math.min(2, boss.wounds)]!;
  for (const coil of works.coils) {
    coil.grown = Math.min(CLAY.grows, coil.grown + dt);
    for (let i = 0; i < slots; i++) {
      coil.alone[i]! += dt;
      if (!isHealing || coil.alone[i]! < CLAY.healsAfter) continue;
      // Clay is pushed in from the sides: a hole closes from its edges.
      const beside = Math.max(coil.thick[(i + 1) % slots]!, coil.thick[(i + slots - 1) % slots]!);
      if (beside > 0.3) coil.thick[i] = Math.min(1, coil.thick[i]! + heals * (0.4 + beside) * dt);
    }
  }
  lean(world, works, wheel.turn, wheel.speed, dt);
}

/** You against the coils. They hold you up, and pay for it. */
function lean(world: World, works: Works, turn: number, speed: number, dt: number): void {
  const { top } = world;
  if (top.down >= 0 || top.lift) return;
  for (const coil of works.coils) {
    const away = Math.hypot(top.x, top.y) || 1;
    const angle = Math.atan2(top.y, top.x);
    const depth = depthOf(thickAt(coil, angle, turn));
    const off = away - coil.r;
    const over = depth + MOVE.r * 0.8 - Math.abs(off);
    if (!depth || over <= 0) continue;
    const [nx, ny] = [top.x / away, top.y / away];
    if (top.dashing > 0) {
      const lost = cut(coil, angle, turn, top.ram > 0 ? CLAY.ram : 0.5, top.ram > 0 ? CLAY.wide : 2.4);
      if (lost > 0.35) curl(world, works, coil, angle, lost, 0);
      if (drill(top) || top.ram > 0) continue;
    }
    const side = off >= 0 ? 1 : -1;
    top.x += nx * over * side;
    top.y += ny * over * side;
    const into = (top.vx * nx + top.vy * ny) * side;
    if (into < 0) {
      top.vx -= nx * side * into * 1.05;
      top.vy -= ny * side * into * 1.05;
    }
    // The lathe: what counts is how fast the clay runs past your blades.
    const along = Math.abs(top.x * top.vy - top.y * top.vx) / away;
    const past = Math.abs((top.x * top.vy - top.y * top.vx) / away - speed * away * 0.5);
    const bites = clamp(past / CLAY.latheAt, 0, 1.6) * (0.6 + 0.8 * top.spin);
    if (bites < 0.12) continue;
    cut(coil, angle, turn, CLAY.lathe * bites * dt, CLAY.spread);
    top.spin = Math.min(1, top.spin + 0.05 * bites * dt);
    if (works.sinceCurl > 0.075) curl(world, works, coil, angle, bites, along);
  }
}

function curl(world: World, works: Works, coil: Coil, angle: number, bites: number, along: number): void {
  works.sinceCurl = 0;
  addToChain(world);
  tell(world, 'carve', Math.cos(angle) * coil.r, Math.sin(angle) * coil.r, {
    ring: coil.place,
    tint: coil.tint,
    angle,
    size: Math.min(1, bites),
    n: Math.round(along),
  });
}

/** One of your shots on its way in. True if the clay took it. */
export function stopShot(
  world: World,
  works: Works,
  x: number,
  y: number,
  r: number,
  isThrown: boolean,
): boolean {
  const { turn } = lumpsWheel(works);
  const away = Math.hypot(x, y);
  const angle = Math.atan2(y, x);
  for (const coil of works.coils) {
    const thick = thickAt(coil, angle, turn);
    const depth = depthOf(thick);
    if (!depth || Math.abs(away - coil.r) > depth + r) continue;
    const was = thick;
    cut(coil, angle, turn, isThrown ? CLAY.thrown : CLAY.bolt, isThrown ? CLAY.wide * 0.8 : CLAY.spread);
    addToChain(world);
    const isThrough = was - (isThrown ? CLAY.thrown : CLAY.bolt) < CLAY.smear;
    tell(world, isThrough ? 'arc-burst' : 'arc-hit', x, y, {
      ring: coil.place,
      tint: coil.tint,
      angle,
      size: isThrough ? 0.5 : 0.25,
    });
    return true;
  }
  return false;
}

/** Whether you can see it through all of its coils. */
export const isClear = (works: Works, angle: number): boolean =>
  works.coils.every((coil) => !depthOf(thickAt(coil, angle, lumpsWheel(works).turn)));
