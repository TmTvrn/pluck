// Thrown, it shatters into splinters that glance off what it struck and fall back on the cells beside it. Worn, two blades circle the top.
import type { Vec } from '../../../math/index.ts';
import { TAU, alongHeading, angleOf, clamp, shortestTurn } from '../../../math/index.ts';
import type { Hold, Shot, World } from '../../model/index.ts';
import { damageCell } from '../holds/index.ts';
import type { Contact } from '../table/index.ts';
import { chipCell, crystalDamage, knockMinion, woundOrgan } from './blows.ts';
import { cutCells, cutMinions } from './cuts.ts';
import type { Launch, PowerBehaviour } from './power-behaviour.ts';

const SPLINTERS = 3;
const SPLINTER_RADIUS = 7;
/** Off a cell they fan wide, stay slow and are drawn back in to the Hold; off anything else they scatter and are soon gone. */
const OFF_CELL = { fan: 0.82, speed: 310, middleSpeed: 220, life: 0.95 } as const;
const SCATTER = { fan: 0.62, speed: 500, middleSpeed: 500, life: 0.36 } as const;
/** How hard its Hold draws a splinter back, units/s2. */
const SPLINTER_FALL = 1150;

/** Two blades, `reach` from the top, turning at `turn` rad/s. */
const BLADES = { reach: 54, turn: 5.4, size: 15 } as const;
const MINION_CUT = { reach: BLADES.size, damage: 1, shove: 160 } as const;
const CELL_CUT = { reach: BLADES.size, damage: 1, rest: 0.55 } as const;

export const split: PowerBehaviour = {
  radius: 11,
  strength: { plain: 1, hot: 1 },
  wornFor: 7,
  strikeHold(world, shot, impact, launch) {
    const { hold } = impact;
    if (impact.kind === 'organ') {
      woundOrgan(world, hold, shot.hot ? 2 : 1, impact.x, impact.y);
      if (!shot.splinter) shatter(world, shot, impact, launch);
    } else if (shot.splinter) chipCell(world, shot, hold, impact.cell, impact);
    else {
      damageCell(world, hold, impact.cell, shot.strength > 1 ? 2 : 1);
      shatter(world, shot, impact, launch, hold);
    }
    return false;
  },
  strikeMinion(world, shot, minion, at, launch) {
    knockMinion(world, shot, minion, shot.splinter ? 1 : crystalDamage(shot));
    if (!shot.splinter) shatter(world, shot, at, launch);
    return false;
  },
  whileWorn(world) {
    for (const blade of bladesOf(world)) {
      cutMinions(world, blade, MINION_CUT);
      cutCells(world, blade, CELL_CUT);
      cutGlass(world, blade);
    }
  },
};

/** One generation only: splinters never split. They fly off the face that was struck; thrown up by a cell, they belong to its Hold. */
function shatter(world: World, shot: Shot, at: Contact, launch: Launch, cellOf?: Hold): void {
  const burst = cellOf ? OFF_CELL : SCATTER;
  const speed = Math.hypot(shot.vx, shot.vy) || 1;
  const dx = shot.vx / speed;
  const dy = shot.vy / speed;
  const into = dx * at.nx + dy * at.ny;
  const normal = angleOf(at.nx, at.ny);
  const mirrored = into < 0 ? angleOf(dx - 2 * into * at.nx, dy - 2 * into * at.ny) : normal;
  const tilt = clamp(shortestTurn(normal, mirrored), -0.35, 0.35);
  for (let i = 0; i < SPLINTERS; i++) {
    const place = i - (SPLINTERS - 1) / 2;
    const velocity = alongHeading(normal + tilt + place * burst.fan, place ? burst.speed : burst.middleSpeed);
    launch({
      id: world.nextId++,
      x: at.x + at.nx * 9,
      y: at.y + at.ny * 9,
      vx: velocity.x,
      vy: velocity.y,
      r: SPLINTER_RADIUS,
      power: 'split',
      fromPlayer: true,
      hot: shot.hot,
      strength: shot.hot ? 2 : 1,
      age: 0,
      life: burst.life,
      splinter: true,
      ...(cellOf ? { firedBy: cellOf.id } : {}),
    });
  }
}

/** A splinter thrown up off a cell falls back on to the cells beside it. */
export function drawSplinterIn(world: World, shot: Shot, dt: number): void {
  const hold = world.holds.find((other) => other.id === shot.firedBy);
  if (!hold) return;
  const dx = hold.x - shot.x;
  const dy = hold.y - shot.y;
  const distance = Math.hypot(dx, dy) || 1;
  shot.vx += (dx / distance) * SPLINTER_FALL * dt;
  shot.vy += (dy / distance) * SPLINTER_FALL * dt;
}

/** Where the two worn blades are, for whoever draws them. */
export function bladesOf(world: World): Vec[] {
  const top = world.top;
  if (top.worn?.power !== 'split') return [];
  return [0, TAU / 2].map((opposite) => {
    const offset = alongHeading(world.time * BLADES.turn + opposite, BLADES.reach);
    return { x: top.x + offset.x, y: top.y + offset.y };
  });
}

/** Blades cut glass out of the air. Crystals they leave alone: those are for catching. */
function cutGlass(world: World, blade: Vec): void {
  for (let i = world.shots.length - 1; i >= 0; i--) {
    const shot = world.shots[i]!;
    if (shot.fromPlayer || shot.power || shot.ring) continue;
    if (Math.hypot(shot.x - blade.x, shot.y - blade.y) >= BLADES.size + shot.r) continue;
    world.shots.splice(i, 1);
    world.events.push({ type: 'ricochet', x: shot.x, y: shot.y });
  }
}
