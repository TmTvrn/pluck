// The bars in the floor. Roll over one and it rings and hurries you along; roll over a whole row, one after the other, and
// the chord of it runs out from you and bowls over whoever it meets. Playing music is how you fight here.
import type { World } from '../../../engine/model/index.ts';
import { tintAt } from '../../../engine/model/index.ts';
import {
  MOVE,
  addToChain,
  daze,
  hitFoe,
  hurtTop,
  isRooted,
  splash,
  tell,
} from '../../../engine/sim/index.ts';
import type { Box, Row } from './state.ts';
import { CHIME, DRUMMER } from './tuning.ts';

/** `struckHum`: what a chord does to whoever lives in the middle. */
export function updateChimes(world: World, box: Box, struckHum: (angle: number) => void, dt: number): void {
  const { top } = world;
  const canPlay = top.down < 0 && !top.lift;
  const speed = Math.hypot(top.vx, top.vy);
  for (const row of box.rows) {
    row.rest = Math.max(0, row.rest - dt);
    if (row.count && world.time - row.struck[row.last]! > CHIME.between) row.count = 0;
    const [a, b] = [row.bars[0]!, row.bars[row.bars.length - 1]!];
    // Far from all of it.
    if (Math.hypot((a.x + b.x) / 2 - top.x, (a.y + b.y) / 2 - top.y) > 520) continue;
    if (!canPlay || speed < CHIME.least || row.rest > 0) continue;
    row.bars.forEach((bar, i) => {
      const [dx, dy] = [top.x - bar.x, top.y - bar.y];
      const [cos, sin] = [Math.cos(bar.angle), Math.sin(bar.angle)];
      if (Math.abs(dx * cos + dy * sin) > CHIME.deep || Math.abs(dy * cos - dx * sin) > CHIME.half) return;
      if (world.time - row.struck[i]! < 0.35 || (row.count && row.last === i)) return;
      strike(world, box, row, i, struckHum);
    });
  }
  updateRipples(world, box, dt);
}

function strike(world: World, box: Box, row: Row, i: number, struckHum: (angle: number) => void): void {
  const { top } = world;
  const bar = row.bars[i]!;
  const step = i - row.last;
  if (row.count === 1 && Math.abs(step) === 1) row.way = step;
  const isNext = row.count > 0 && step === row.way;
  row.count = isNext ? row.count + 1 : 1;
  row.last = i;
  row.struck[i] = world.time;
  const speed = Math.hypot(top.vx, top.vy);
  if (speed < CHIME.most) {
    top.vx *= CHIME.gives;
    top.vy *= CHIME.gives;
  }
  tell(world, 'chime', bar.x, bar.y, { n: row.count, angle: bar.angle, size: row.count / row.bars.length });
  if (row.count < row.bars.length) return;
  row.count = 0;
  row.rest = row.isLast ? CHIME.bossRest : CHIME.rest;
  addToChain(world);
  splash(world, top.x, top.y, 210);
  const tint = Math.round(tintAt(top.x, top.y));
  box.ripples.push({
    x: top.x,
    y: top.y,
    r: 20,
    to: CHIME.reach,
    speed: CHIME.speed,
    isYours: true,
    met: [],
    tint,
  });
  tell(world, 'chord', top.x, top.y, { size: CHIME.reach, tint });
  if (row.isLast) struckHum(Math.atan2(top.y, top.x));
}

function updateRipples(world: World, box: Box, dt: number): void {
  const { top } = world;
  for (const ripple of box.ripples) {
    ripple.r += ripple.speed * dt;
    if (!ripple.isYours) {
      const off = Math.abs(Math.hypot(top.x - ripple.x, top.y - ripple.y) - ripple.r);
      if (ripple.met.length || top.down >= 0 || off > DRUMMER.half + MOVE.r * 0.6) continue;
      ripple.met.push(-1);
      if (top.dashing > 0 || top.lift > 0 || top.safe > 0) {
        addToChain(world);
        tell(world, 'near', top.x, top.y);
      } else hurtTop(world, ripple.x, ripple.y);
      continue;
    }
    for (const foe of [...world.foes]) {
      if (foe.life <= 0 || foe.mood === 'rising' || ripple.met.includes(foe.id)) continue;
      const [dx, dy] = [foe.x - ripple.x, foe.y - ripple.y];
      const away = Math.hypot(dx, dy) || 1;
      if (away > ripple.r + foe.r) continue;
      ripple.met.push(foe.id);
      if (!isRooted(foe)) {
        foe.vx = (dx / away) * CHIME.throws;
        foe.vy = (dy / away) * CHIME.throws;
      }
      daze(foe);
      hitFoe(world, foe, CHIME.hurts);
    }
    // Whatever flies at you is blown away by it.
    world.shots = world.shots.filter((shot) => {
      if (shot.kind !== 'pellet' && shot.kind !== 'mote') return true;
      if (Math.hypot(shot.x - ripple.x, shot.y - ripple.y) > ripple.r) return true;
      tell(world, 'mote-burst', shot.x, shot.y);
      return false;
    });
  }
  box.ripples = box.ripples.filter(({ r, to }) => r < to);
}
