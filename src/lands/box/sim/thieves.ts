// The Music Box's own thieves. The answer to both is a row of chimes played to its end:
//   drummer   a tin toy that cannot leave its drum alone. Every beat sends a ring over the floor: dash through it
//   spinner   a little stray top, like you once. Bolts glance off it while it spins. Meet it faster than it is, and it is
//             the one that flies
import { shortestTurn } from '../../../math/index.ts';
import type { World } from '../../../engine/model/index.ts';
import type { Kind } from '../../../engine/sim/index.ts';
import {
  addToChain,
  become,
  daze,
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
import { boxOf } from './state.ts';
import { DRUMMER, SPINNER } from './tuning.ts';

const drummer: Kind = {
  r: DRUMMER.r,
  life: DRUMMER.life,
  isRooted: true,
  update(world, foe, dt) {
    const { top } = world;
    const [dx, dy] = [top.x - foe.x, top.y - foe.y];
    foe.angle += shortestTurn(foe.angle, Math.atan2(dy, dx)) * 3 * dt;
    if (foe.mood === 'idle') {
      if (foe.since > DRUMMER.every && Math.hypot(dx, dy) < DRUMMER.sees && hasTurn(world, foe))
        warn(world, foe, foe.angle);
    } else if (foe.mood === 'warning') {
      if (foe.since > DRUMMER.warn) become(foe, 'charging');
    } else if (foe.mood === 'charging') {
      const beat = (since: number): number => Math.floor(since / DRUMMER.beat);
      if (foe.since <= dt || (beat(foe.since) !== beat(foe.since - dt) && beat(foe.since) < DRUMMER.beats)) {
        boxOf(world).ripples.push({
          x: foe.x,
          y: foe.y,
          r: foe.r,
          to: DRUMMER.reach,
          speed: DRUMMER.speed,
          isYours: false,
          met: [],
          tint: 0,
        });
        tell(world, 'drum', foe.x, foe.y, { size: DRUMMER.reach });
      }
      if (foe.since > DRUMMER.beat * DRUMMER.beats) become(foe, 'idle');
    } else if (foe.since > 1.6) become(foe, 'idle');
  },
};

const spinner: Kind = {
  r: SPINNER.r,
  life: SPINNER.life,
  update(world, foe, dt) {
    const { top } = world;
    const [dx, dy] = [top.x - foe.x, top.y - foe.y];
    if (foe.mood === 'dizzy') reel(foe, dt);
    else if (foe.mood === 'idle') {
      const at = Math.atan2(foe.y - foe.home.y, foe.x - foe.home.x) + 0.5;
      const { round, speed } = SPINNER;
      pullTo(foe, foe.home.x + Math.cos(at) * round, foe.home.y + Math.sin(at) * round, speed, dt);
      foe.angle = Math.atan2(foe.vy, foe.vx);
      if (foe.since > SPINNER.every && Math.hypot(dx, dy) < SPINNER.sees && hasTurn(world, foe))
        warn(world, foe, Math.atan2(dy, dx));
    } else if (foe.mood === 'warning') {
      slow(foe, 7, dt);
      if (foe.since < SPINNER.warn * 0.6) foe.angle = Math.atan2(dy, dx);
      if (foe.since > SPINNER.warn) become(foe, 'charging');
    } else {
      foe.vx = Math.cos(foe.angle) * SPINNER.charge;
      foe.vy = Math.sin(foe.angle) * SPINNER.charge;
      if (foe.since > SPINNER.lasts) become(foe, 'idle');
    }
    roll(world, foe, dt);
  },
  struck(world, foe, shot) {
    if (foe.mood === 'dizzy' || shot.kind === 'thrown') return undefined;
    if (shot.kind === 'chip') return false;
    addToChain(world);
    hitFoe(world, foe, SPINNER.bolt);
    if (foe.life > 0)
      tell(world, 'foe-block', shot.x, shot.y, { angle: Math.atan2(shot.y - foe.y, shot.x - foe.x) });
    return true;
  },
  touched(world, foe) {
    if (foe.mood === 'dizzy') return false;
    return clash(world, foe);
  },
};

/** Two tops meet. The faster one stays, the other one goes. */
function clash(world: World, foe: World['foes'][number]): boolean {
  const { top } = world;
  const [dx, dy] = [foe.x - top.x, foe.y - top.y];
  const away = Math.hypot(dx, dy) || 1;
  const [nx, ny] = [dx / away, dy / away];
  const speed = Math.hypot(top.vx, top.vy);
  const wins = top.dashing > 0 || top.ram > 0 || speed > SPINNER.wins;
  tell(world, 'clash', (foe.x + top.x) / 2, (foe.y + top.y) / 2, { size: wins ? 1 : 0.5 });
  if (wins) {
    foe.vx = nx * 780;
    foe.vy = ny * 780;
    daze(foe);
    hitFoe(world, foe, SPINNER.hurts);
    addToChain(world);
    if (top.ram <= 0) {
      top.vx -= nx * 260;
      top.vy -= ny * 260;
      top.safe = Math.max(top.safe, 0.25);
    }
    return true;
  }
  if (foe.mood === 'charging') hurtTop(world, foe.x, foe.y);
  else {
    // It only shoves you off, and turns away itself.
    top.vx = -nx * 560;
    top.vy = -ny * 560;
  }
  foe.vx = nx * 420;
  foe.vy = ny * 420;
  if (foe.mood !== 'idle') become(foe, 'idle');
  return true;
}

export const KINDS: Readonly<Record<string, Kind>> = { drummer, spinner };
