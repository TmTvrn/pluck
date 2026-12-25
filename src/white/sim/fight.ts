// Your three ways to hit back: hold C to shoot, hold X to catch what is thrown at you, let go to throw it back.
import { clamp, shortestTurn } from '../../math/index.ts';
import type { Vec } from '../../math/index.ts';
import type { Intent, World } from '../model/index.ts';
import { addToChain, fire, isTheirs, tell } from './shared.ts';
import { BOSS, FIGHT, MOVE } from './tuning.ts';

export function updateFight(world: World, intent: Intent, dt: number): void {
  const { top } = world;
  world.chainLeft = Math.max(0, world.chainLeft - dt);
  if (world.chainLeft <= 0) world.chain = 0;
  updateLoose(world, dt);
  if (top.down >= 0 || world.phase !== 'play') return;
  aim(world, intent, dt);

  const wasOpen = top.isOpen;
  top.isOpen = intent.hold;
  if (top.isOpen) catchShots(world);
  else if (wasOpen && top.held) throwAll(world);

  if (intent.shoot && !top.isOpen && top.shootRest <= 0) {
    top.shootRest = FIGHT.boltEvery;
    const [x, y] = [top.x + Math.cos(top.aim) * 30, top.y + Math.sin(top.aim) * 30];
    fire(world, 'bolt', x, y, top.aim, FIGHT.boltSpeed);
    tell(world, 'shoot', x, y, { angle: top.aim });
    top.vx -= Math.cos(top.aim) * MOVE.shootRecoil;
    top.vy -= Math.sin(top.aim) * MOVE.shootRecoil;
  }
}

/** You face the way you push. Near something worth hitting, you face that instead: whirl round it and it stays in your sights. */
function aim(world: World, intent: Intent, dt: number): void {
  const { top } = world;
  const isPushing = Math.hypot(intent.x, intent.y) > 0.15;
  const facing = isPushing ? Math.atan2(intent.y, intent.x) : top.aim;
  let best = facing;
  let bestCost = Infinity;
  for (const target of targets(world)) {
    const [dx, dy] = [target.x - top.x, target.y - top.y];
    const away = Math.hypot(dx, dy);
    if (away > FIGHT.aimReach) continue;
    const off = Math.abs(shortestTurn(facing, Math.atan2(dy, dx)));
    // Running round a groove, or holding fire on something close: look inward whichever way you push.
    const isRound = top.groove >= 0 || intent.shoot || top.isOpen;
    if (off > FIGHT.aimHelp && !isRound) continue;
    const cost = away + off * (isRound ? 60 : 300);
    if (cost < bestCost) [best, bestCost] = [Math.atan2(dy, dx), cost];
  }
  top.aim += clamp(shortestTurn(top.aim, best), -16 * dt, 16 * dt);
}

function* targets({ boss, foes }: World): Generator<Vec> {
  if (boss.mood !== 'freed' && boss.mood !== 'asleep') yield boss;
  for (const foe of foes) yield foe;
}

function catchShots(world: World): void {
  const { top } = world;
  world.shots = world.shots.filter((shot) => {
    if (!isTheirs(shot)) return true;
    if (top.held >= FIGHT.mostHeld) return true;
    if (Math.hypot(shot.x - top.x, shot.y - top.y) > FIGHT.catchReach) return true;
    top.held = Math.min(FIGHT.mostHeld, top.held + (shot.kind === 'comet' ? BOSS.comet.worth : 1));
    top.spin = Math.min(1, top.spin + 0.03);
    addToChain(world);
    tell(world, 'catch', shot.x, shot.y, { n: top.held });
    return false;
  });
}

function throwAll(world: World): void {
  const { top } = world;
  for (let i = 0; i < top.held; i++) {
    const across = i - (top.held - 1) / 2;
    const side = top.aim + Math.PI / 2;
    const [x, y] = [top.x + Math.cos(side) * across * 15, top.y + Math.sin(side) * across * 15];
    fire(world, 'thrown', x, y, top.aim + across * 0.035, FIGHT.thrownSpeed);
  }
  top.vx -= Math.cos(top.aim) * 26 * top.held;
  top.vy -= Math.sin(top.aim) * 26 * top.held;
  tell(world, 'throw', top.x, top.y, { angle: top.aim, n: top.held });
  top.held = 0;
}

/** Blades knocked off skid to a stop and wait. Run over one, or near it, and it is yours again. */
function updateLoose(world: World, dt: number): void {
  const { top } = world;
  world.loose = world.loose.filter((blade) => {
    blade.age += dt;
    const slow = Math.exp(-2.6 * dt);
    blade.vx *= slow;
    blade.vy *= slow;
    const [dx, dy] = [top.x - blade.x, top.y - blade.y];
    const away = Math.hypot(dx, dy) || 1;
    if (blade.age > 0.6 && away < 190 && top.down < 0) {
      blade.vx += (dx / away) * 2600 * dt;
      blade.vy += (dy / away) * 2600 * dt;
    }
    blade.x += blade.vx * dt;
    blade.y += blade.vy * dt;
    blade.turn += Math.hypot(blade.vx, blade.vy) * 0.03 * dt;
    if (blade.age > 0.6 && away < MOVE.r + 22 && top.down < 0) {
      const gap = top.blades.indexOf(false);
      if (gap >= 0) top.blades[gap] = true;
      tell(world, 'blade-back', blade.x, blade.y, { n: top.blades.filter(Boolean).length });
      return false;
    }
    return blade.age < FIGHT.bladeLasts;
  });
}
