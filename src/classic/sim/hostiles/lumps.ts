// Lumps: sit still beside a waking Hold and it sends something you cannot sit still for.
import { angleOf, clamp, pointAt, turnToward } from '../../../math/index.ts';
import type { Hold, HoldKind, Minion, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import { holdById } from '../holds/index.ts';
import { addMinion, announce, crumple } from './minions.ts';

/** Seconds of sitting still before each sends a lump. The Listener never does: sitting still is what it asks. */
const PATIENCE: Partial<Record<HoldKind, number>> = {
  looker: 6,
  gulper: 5.5,
  throb: 5.5,
  clutch: 5,
  still: 6,
};
/** You are sitting still while you keep within this of where you have lately been. */
const CAMP = 90;
/** Seconds for where you have lately been to catch up with where you are. */
const CAMP_MEMORY = 1.9;
/** Only a Hold this near loses patience, and then not again for this long. */
const NEAR = 700;
const COOLDOWN = 5;

/** It shows itself beside the organ, then stops turning, then comes. */
const WARNING = 0.8;
const AIM_FIXED = 0.4;
const ORGAN_GAP = 14;

const SPEED = 270;
const SLOWEST = 90;
/** Share of its speed lost each second. */
const TIRING = 0.24;
const ACCELERATION = 230;
const TURN_RATE = 2;
const LIFE = 4.8;

const warningOf = privateNotes((_: Minion) => ({ left: WARNING }));

interface CampWatch {
  /** Where you have lately been. */
  x: number;
  y: number;
  campedFor: number;
  cooldown: number;
}
const watchOf = privateNotes(({ top }: World): CampWatch => ({
  x: top.x,
  y: top.y,
  campedFor: 0,
  cooldown: 0,
}));

export function sendLumps(world: World, dt: number): void {
  const { top } = world;
  // Made on the first tick of all, before play, so that riding round the title counts as having moved.
  const watch = watchOf(world);
  if (world.phase !== 'play') return;
  const strayed = followTop(world, watch, dt);
  watch.cooldown = Math.max(0, watch.cooldown - dt);
  const hold = nearestImpatient(world);
  const isWaiting =
    hold !== undefined &&
    hold.organ.stunLeft <= 0 &&
    !(hold.kind === 'still' && hold.organ.phase > 2) &&
    watch.cooldown <= 0 &&
    strayed <= CAMP &&
    top.mode !== 'held';
  if (!isWaiting) {
    watch.campedFor = Math.max(0, watch.campedFor - dt * 1.5);
    return;
  }
  watch.campedFor += dt;
  if (watch.campedFor < PATIENCE[hold.kind]!) return;
  if (world.minions.some((minion) => minion.kind === 'lump')) return;
  watch.campedFor = 0;
  watch.cooldown = COOLDOWN;
  addLump(world, hold);
}

/** Drifts after the top, never more than two camps behind. Returns how far off it was. */
function followTop(world: World, watch: CampWatch, dt: number): number {
  const dx = world.top.x - watch.x;
  const dy = world.top.y - watch.y;
  const distance = Math.hypot(dx, dy);
  const share = distance > CAMP * 2 ? 1 - (CAMP * 2) / distance : 1 - Math.exp(-dt / CAMP_MEMORY);
  watch.x += dx * share;
  watch.y += dy * share;
  return distance;
}

function nearestImpatient(world: World): Hold | undefined {
  let nearest: Hold | undefined;
  let least = NEAR;
  for (const hold of world.holds) {
    if (!hold.awake || hold.freedAt !== undefined || !PATIENCE[hold.kind]) continue;
    const distance = Math.hypot(hold.x - world.top.x, hold.y - world.top.y);
    if (distance < least) {
      least = distance;
      nearest = hold;
    }
  }
  return nearest;
}

function addLump(world: World, hold: Hold): void {
  const facing = angleOf(world.top.x - hold.x, world.top.y - hold.y);
  const { x, y } = pointAt(hold, facing, hold.organ.r + ORGAN_GAP);
  const lump = addMinion(world, 'lump', { x, y, facing, mode: 'warning', homeId: hold.id });
  announce(world, lump);
}

export function moveLump(world: World, lump: Minion, dt: number): void {
  if (lump.mode === 'warning') swellBesideOrgan(world, lump, dt);
  else roll(world, lump, dt);
}

function swellBesideOrgan(world: World, lump: Minion, dt: number): void {
  const { top } = world;
  const hold = lump.homeId === undefined ? undefined : holdById(world, lump.homeId);
  if (!hold || hold.freedAt !== undefined || world.phase !== 'play') {
    crumple(world, lump);
    return;
  }
  const warning = warningOf(lump);
  warning.left -= dt;
  lump.flash = clamp(1 - warning.left / WARNING, 0, 1);
  if (warning.left > AIM_FIXED)
    lump.facing = turnToward(lump.facing, angleOf(top.x - hold.x, top.y - hold.y), 2.4 * dt);
  const place = pointAt(hold, lump.facing, hold.organ.r + ORGAN_GAP);
  lump.x = place.x;
  lump.y = place.y;
  if (warning.left > 0) return;
  lump.mode = 'hunting';
  lump.age = 0;
  lump.vx = Math.sin(lump.facing) * SPEED;
  lump.vy = -Math.cos(lump.facing) * SPEED;
}

/** It rolls through walls, tires as it goes, and can be shoved. */
function roll(world: World, lump: Minion, dt: number): void {
  const { top } = world;
  lump.facing = turnToward(lump.facing, angleOf(top.x - lump.x, top.y - lump.y), TURN_RATE * dt);
  const speed = Math.max(SLOWEST, SPEED * Math.exp(-TIRING * lump.age));
  const dvx = Math.sin(lump.facing) * speed - lump.vx;
  const dvy = -Math.cos(lump.facing) * speed - lump.vy;
  const change = Math.hypot(dvx, dvy) || 1;
  const share = Math.min(change, ACCELERATION * dt) / change;
  lump.vx += dvx * share;
  lump.vy += dvy * share;
  lump.x += lump.vx * dt;
  lump.y += lump.vy * dt;
  if (lump.age > LIFE) crumple(world, lump);
}
