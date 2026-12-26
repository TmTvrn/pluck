// The Moon Pool's own thieves. The answer to both is the water:
//   clam    shut, nothing gets in; but on wet rock it slides like a curling stone. Knock it into an eye. When it opens to
//           spit a pearl it is as soft as anybody
//   jelly   drifts round an eye, and tingles: a ring shows how far. Knock it off its round and it goes down the drain
import { shortestTurn } from '../../../math/index.ts';
import type { Foe, World } from '../../../engine/model/index.ts';
import type { Kind } from '../../../engine/sim/index.ts';
import {
  addToChain,
  become,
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
import { poolOf } from './state.ts';
import { CLAM, JELLY } from './tuning.ts';

const clam: Kind = {
  r: CLAM.r,
  life: CLAM.life,
  update(world, foe, dt) {
    const { top } = world;
    const [dx, dy] = [top.x - foe.x, top.y - foe.y];
    if (foe.mood === 'dizzy') {
      slow(foe, CLAM.slide, dt);
      foe.angle += Math.min(9, Math.hypot(foe.vx, foe.vy) * 0.016) * dt;
      if (foe.since > CLAM.dizzy && Math.hypot(foe.vx, foe.vy) < 160) become(foe, 'idle');
    } else {
      slow(foe, 5, dt);
      if (foe.mood === 'idle') {
        foe.angle += shortestTurn(foe.angle, Math.atan2(dy, dx)) * 3 * dt;
        if (foe.since > CLAM.every && Math.hypot(dx, dy) < CLAM.sees && hasTurn(world, foe))
          warn(world, foe, Math.atan2(dy, dx));
      } else if (foe.mood === 'warning') {
        if (foe.since < CLAM.warn * 0.55) foe.angle = Math.atan2(dy, dx);
        if (foe.since > CLAM.warn) {
          become(foe, 'charging');
          const out = foe.r + 8;
          const [cos, sin] = [Math.cos(foe.angle), Math.sin(foe.angle)];
          fire(world, 'pellet', foe.x + cos * out, foe.y + sin * out, foe.angle, CLAM.pearl).r = 17;
          tell(world, 'foe-spit', foe.x, foe.y, { angle: foe.angle });
        }
      } else if (foe.since > CLAM.open) become(foe, 'idle');
    }
    roll(world, foe, dt);
  },
  canAim: (_world, foe) => isOpen(foe),
  struck(world, foe, shot) {
    if (isOpen(foe)) return undefined;
    if (shot.kind === 'chip') return false;
    if (shot.kind === 'thrown') {
      // It does not get in, but it gets it going.
      const speed = Math.hypot(shot.vx, shot.vy) || 1;
      foe.vx += (shot.vx / speed) * 620;
      foe.vy += (shot.vy / speed) * 620;
      become(foe, 'dizzy');
      hitFoe(world, foe, 3);
      return true;
    }
    addToChain(world);
    hitFoe(world, foe, CLAM.shut);
    tell(world, 'foe-block', shot.x, shot.y, { angle: Math.atan2(shot.y - foe.y, shot.x - foe.x) });
    return true;
  },
};
export const isOpen = (foe: Foe): boolean => foe.mood === 'charging' || foe.mood === 'warning';

/** The eye it lives over. */
function eyeOf(world: World, foe: Foe): { x: number; y: number } {
  const { wells } = poolOf(world);
  return wells.reduce((a, b) =>
    Math.hypot(b.x - foe.home.x, b.y - foe.home.y) < Math.hypot(a.x - foe.home.x, a.y - foe.home.y) ? b : a,
  );
}

const jelly: Kind = {
  r: JELLY.r,
  life: JELLY.life,
  update(world, foe, dt) {
    const { top } = world;
    const eye = eyeOf(world, foe);
    if (foe.mood === 'dizzy') {
      reel(foe, dt);
      return roll(world, foe, dt);
    }
    const wide = Math.hypot(foe.home.x - eye.x, foe.home.y - eye.y);
    const at = Math.atan2(foe.y - eye.y, foe.x - eye.x) + 0.35;
    const speed = foe.mood === 'idle' ? JELLY.drift * wide : JELLY.drift * wide * 0.25;
    pullTo(foe, eye.x + Math.cos(at) * wide, eye.y + Math.sin(at) * wide, speed, dt);
    foe.angle = Math.atan2(top.y - foe.y, top.x - foe.x);
    const away = Math.hypot(top.x - foe.x, top.y - foe.y);
    if (foe.mood === 'idle') {
      if (foe.since > JELLY.every && away < JELLY.sees && hasTurn(world, foe)) warn(world, foe, foe.angle);
    } else if (foe.mood === 'warning') {
      if (foe.since > JELLY.warn) {
        become(foe, 'charging');
        tell(world, 'tingle', foe.x, foe.y, { size: JELLY.shock });
      }
    } else {
      // On the ground, and only there: a hop or a dash takes you over it.
      if (away < JELLY.shock && !top.lift && top.dashing <= 0) hurtTop(world, foe.x, foe.y);
      if (foe.since > JELLY.lasts) become(foe, 'idle');
    }
    roll(world, foe, dt);
  },
};

export const KINDS: Readonly<Record<string, Kind>> = { clam, jelly };
