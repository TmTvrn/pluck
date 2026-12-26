// Points, the combo that multiplies them, and everything else a hit means apart from the bounce.
import { clamp } from '../../../math/index.ts';
import type { Part, PartKind, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import { addSpin, makeNoise } from '../top/index.ts';
import type { Contact } from './part-behaviour.ts';

/** What a hit on each kind is worth. Points are before combo and spin multiply them; spin is before addSpin's own curve. */
export const HIT_WORTH: Readonly<Record<PartKind, { points: number; spin: number; loudness: number }>> = {
  bumper: { points: 100, spin: 0.036, loudness: 0.8 },
  sling: { points: 50, spin: 0.022, loudness: 0.5 },
  flipper: { points: 50, spin: 0.03, loudness: 0.8 },
  spinner: { points: 100, spin: 0.03, loudness: 0.3 },
  drop: { points: 250, spin: 0.03, loudness: 0.45 },
  saucer: { points: 500, spin: 0.06, loudness: 0.2 },
  lane: { points: 100, spin: 0.012, loudness: 0.1 },
  post: { points: 10, spin: 0, loudness: 0.2 },
  crystal: { points: 100, spin: 0, loudness: 0.1 },
  well: { points: 200, spin: 0.05, loudness: 0.3 },
  wall: { points: 0, spin: 0, loudness: 0.15 },
  gate: { points: 0, spin: 0, loudness: 0.2 },
};
/** Points for what is not a hit. */
export const BONUS = { spinnerTurn: 10, bank: 2500, hotCatch: 250 } as const;
/** Seconds between hits before a combo is lost, and how many winds the surge again. */
const COMBO = { lasts: 3.2, windsSurge: 3 } as const;

const comboOf = privateNotes((world: World) => ({ extendedAt: world.time }));

/** What spin is worth: 1 to 5. */
export const spinMultiplier = (world: World): number => 1 + Math.floor(clamp(world.top.spin, 0, 1) * 4.2);

/** Pays points, multiplied by spin and by the running combo. Anyone may call it. */
export function awardPoints(world: World, points: number, x: number, y: number): number {
  const comboMultiplier = 1 + Math.min(world.combo, 20) * 0.25;
  const paid = Math.round((points * spinMultiplier(world) * comboMultiplier) / 10) * 10;
  world.score += paid;
  world.events.push({ type: 'score', points: paid, x, y });
  return paid;
}

/** The top has hit a part, or rolled over it. */
export function scoreHit(world: World, part: Part, contact: Contact, speed: number): void {
  noteHit(world, part, contact, speed);
  extendCombo(world, contact.x, contact.y);
  payForHit(world, part, contact, 1 + Math.min(world.combo, 10) * 0.08);
}

/** One of your shots has hit a part. It pays, but does not extend the combo. */
export function scoreShotHit(world: World, part: Part, contact: Contact, speed: number): void {
  noteHit(world, part, contact, speed);
  payForHit(world, part, contact, 0.6);
}

function noteHit(world: World, part: Part, { x, y, nx, ny }: Contact, speed: number): void {
  part.lit = 1;
  part.hitAt = world.time;
  world.events.push({ type: 'part', kind: part.kind, id: part.id, x, y, nx, ny, speed });
}

function payForHit(world: World, part: Part, { x, y }: Contact, spinShare: number): void {
  const { points, spin, loudness } = HIT_WORTH[part.kind];
  if (points) awardPoints(world, points, x, y);
  makeNoise(world, x, y, loudness);
  if (spin) addSpin(world, spin * spinShare);
}

function extendCombo(world: World, x: number, y: number): void {
  world.combo++;
  comboOf(world).extendedAt = world.time;
  if (world.combo >= 2) world.events.push({ type: 'combo', count: world.combo, x, y });
  if (world.combo % COMBO.windsSurge === 0) world.top.surgeCooldown = 0;
}

/** Each tick: a combo left alone too long is over. */
export function updateCombo(world: World): void {
  if (world.combo > 0 && world.time - comboOf(world).extendedAt > COMBO.lasts) world.combo = 0;
}
