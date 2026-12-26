// Your three ways to hit back: hold C to shoot, hold X to catch what is thrown at you, let go to throw it back.
import { clamp, shortestTurn } from '../../math/index.ts';
import type { Vec } from '../../math/index.ts';
import { duelTarget } from './duel.ts';
import type { Intent, World } from '../model/index.ts';
import { HERE } from './country.ts';
import { scoops } from './hooks.ts';
import { addToChain, fire, isTheirs, tell } from './shared.ts';
import { BOSS, FIGHT, MOVE } from './tuning.ts';

export function updateFight(world: World, intent: Intent, dt: number): void {
  const { top } = world;
  world.chainLeft = Math.max(0, world.chainLeft - dt);
  if (world.chainLeft <= 0) world.chain = 0;
  updateLoose(world, dt);
  if (top.down >= 0 || world.phase !== 'play') return;
  fernAmbush(world, dt);
  aim(world, intent, dt);

  const wasOpen = top.isOpen;
  top.isOpen = intent.hold;
  if (top.isOpen || scoops(world)) catchShots(world, dt);
  else if (wasOpen && top.held) throwAll(world);

  // Carrying caught shots adds subtle orbital weight you can feel.
  if (top.held > 0 && top.groove < 0 && top.dashing <= 0) {
    const drag = Math.exp(-0.22 * top.held * dt);
    top.vx *= drag;
    top.vy *= drag;
  }

  if (intent.shoot && !top.isOpen && top.shootRest <= 0) {
    top.shootRest = FIGHT.boltEvery;
    const [x, y] = [top.x + Math.cos(top.aim) * 30, top.y + Math.sin(top.aim) * 30];
    fire(world, 'bolt', x, y, top.aim, FIGHT.boltSpeed);
    tell(world, 'shoot', x, y, { angle: top.aim });
    top.vx -= Math.cos(top.aim) * MOVE.shootRecoil;
    top.vy -= Math.sin(top.aim) * MOVE.shootRecoil;
  }
}

/** You face the way you push. In a groove you aim inward; in the open, aim help stays ahead of you so running away never spins you round. */
function aim(world: World, intent: Intent, dt: number): void {
  const { top } = world;
  const isPushing = Math.hypot(intent.x, intent.y) > 0.15;
  const facing = isPushing ? Math.atan2(intent.y, intent.x) : top.aim;
  const inGroove = top.groove >= 0;
  // A return timed to the wind-up or the open mouth follows the groove inward, even as a mote crosses your sights.
  const isRipe = world.boss.mood === 'warning' || world.boss.isBare;
  if (inGroove && top.isOpen && top.held && !intent.hold && isRipe) {
    top.aim = Math.atan2(world.boss.y - top.y, world.boss.x - top.x);
    return;
  }
  // In a groove or standing still while firing/catching, acquire the nearest threat; when pushing, stay ahead of you.
  const cone =
    inGroove || (!isPushing && (intent.shoot || top.isOpen))
      ? Math.PI
      : isPushing
        ? intent.shoot || top.isOpen
          ? 1.15
          : FIGHT.aimHelp
        : 1.3;
  let best = facing;
  let bestCost = Infinity;
  for (const target of targets(world)) {
    const [dx, dy] = [target.x - top.x, target.y - top.y];
    const away = Math.hypot(dx, dy);
    if (away > FIGHT.aimReach) continue;
    const off = Math.abs(shortestTurn(facing, Math.atan2(dy, dx)));
    if (off > cone) continue;
    const cost = away + off * (inGroove ? 60 : 380);
    if (cost < bestCost) [best, bestCost] = [Math.atan2(dy, dx), cost];
  }
  top.aim += clamp(shortestTurn(top.aim, best), -16 * dt, 16 * dt);
}

function* targets(world: World): Generator<Vec> {
  const { boss, foes, shots, top } = world;
  if (boss.mood !== 'freed' && boss.mood !== 'asleep') yield boss;
  for (const foe of foes) if (HERE.kinds?.[foe.kind]?.canAim?.(world, foe) !== false) yield foe;
  const rival = duelTarget(world);
  if (rival) yield rival;
  for (const shot of shots)
    if ((shot.kind === 'comet' || shot.kind === 'mote') && Math.hypot(shot.x - top.x, shot.y - top.y) < 480)
      yield shot;
}

/** Opening your field curves nearby shots into orbit; catching late pays extra spin and a bonus orb. */
function catchShots(world: World, dt: number): void {
  const { top } = world;
  world.shots = world.shots.filter((shot) => {
    if (!isTheirs(shot)) return true;
    if (top.held >= FIGHT.mostHeld) return true;
    const dx = top.x - shot.x;
    const dy = top.y - shot.y;
    const away = Math.hypot(dx, dy) || 1;
    if (away > FIGHT.catchPull) return true;
    if (away > FIGHT.catchReach) {
      // Spiral pull-in: bend the shot smoothly toward orbit before snatching it.
      const pull = (1 - (away - FIGHT.catchReach) / (FIGHT.catchPull - FIGHT.catchReach)) * 1800 * dt;
      const nx = dx / away;
      const ny = dy / away;
      shot.vx += (nx * 0.85 - ny * 0.45) * pull;
      shot.vy += (ny * 0.85 + nx * 0.45) * pull;
      return true;
    }
    const isLate = away < FIGHT.lateCatch + shot.r;
    const gain = (shot.kind === 'comet' ? BOSS.comet.worth : 1) + (isLate ? 1 : 0);
    top.held = Math.min(FIGHT.mostHeld, top.held + gain);
    top.spin = Math.min(1, top.spin + (isLate ? 0.08 : 0.03));
    addToChain(world);
    tell(world, 'catch', shot.x, shot.y, {
      n: top.held,
      size: isLate ? 1 : 0.5,
      // Where it came from.
      angle: Math.atan2(-shot.vy, -shot.vx),
    });
    return false;
  });
}

function throwAll(world: World): void {
  const { top } = world;
  const counter = world.boss.mood === 'warning' || world.boss.isBare;
  const isFull = top.held >= FIGHT.mostHeld;
  const spread = isFull ? 0.022 : 0.035;
  const speed = isFull ? FIGHT.thrownSpeed * 1.18 : FIGHT.thrownSpeed;
  for (let i = 0; i < top.held; i++) {
    const across = i - (top.held - 1) / 2;
    const side = top.aim + Math.PI / 2;
    const [x, y] = [top.x + Math.cos(side) * across * 14, top.y + Math.sin(side) * across * 14];
    const shot = fire(world, 'thrown', x, y, top.aim + across * spread, speed);
    // Time the return to the tell and the centre punches through one extra layer.
    if (counter && Math.abs(across) <= 0.5) shot.life++;
    if (isFull && Math.abs(across) <= 1.5) shot.life++;
  }
  if (isFull) top.spin = Math.min(1, top.spin + 0.14);
  top.vx -= Math.cos(top.aim) * (26 * top.held + (isFull ? 60 : 0));
  top.vy -= Math.sin(top.aim) * (26 * top.held + (isFull ? 60 : 0));
  tell(world, 'throw', top.x, top.y, {
    angle: top.aim,
    n: top.held,
    size: isFull ? 1 : top.held / FIGHT.mostHeld,
  });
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
    if (!blade.cuts && blade.age > 0.6 && away < 190 && top.down < 0) {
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
    if (blade.age < (blade.lasts ?? FIGHT.bladeLasts)) return true;
    tell(world, 'blade-gone', blade.x, blade.y);
    return false;
  });
}

/** Fern Lake: the rooted twin calls the skater in on the second beat. Dodge across the
 * locked pellets, then dash against the closing rival. Breaking either leaves a solo foe. */
function fernAmbush(world: World, dt: number): void {
  const { top, foes } = world;
  const pod = foes.find((f) => f.id === -125);
  if (!pod || pod.mood !== 'warning' || pod.since < 0.32 || pod.since >= 0.32 + dt) return;
  const skater = foes.find((f) => f.id === -123);
  if (!skater || skater.mood !== 'idle' || skater.since < 0.8) return;
  const dx = top.x - skater.x,
    dy = top.y - skater.y;
  if (Math.hypot(dx, dy) > 780) return;
  skater.mood = 'warning';
  skater.since = 0;
  skater.angle = Math.atan2(dy, dx);
  tell(world, 'foe-warn', skater.x, skater.y, { angle: skater.angle });
}
