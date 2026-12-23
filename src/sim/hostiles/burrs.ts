// Burrs: they circle a post in open land, and swoop when you come near.
import type { Vec } from '../../math/index.ts';
import { angleOf, followShare, pointAt, turnToward } from '../../math/index.ts';
import type { Minion, World } from '../../model/index.ts';
import { railUnderTop } from '../holds/index.ts';
import type { BurrPost } from '../layout/index.ts';
import { BURR_POSTS } from '../layout/index.ts';
import { addMinion } from './minions.ts';

/** Seconds before a post sends another. */
const AGAIN_AFTER = 45;
/** Never out of thin air: a burr appears only this far from you, and is forgotten beyond LOST_AT. */
const APPEARS_FROM = 1000;
const APPEARS_TO = 2400;
const LOST_AT = 2600;

const ORBIT = 84;
const CRUISE_SPEED = 66;
/** This far from its post it hurries back. */
const ASTRAY = 180;
const SIGHT = 380;
/** It will not start a swoop further from its post than this. */
const LEASH = 280;

/** It stops and bristles, then swoops, then rests. */
const WARNING = 0.55;
const SWOOP = 0.95;
const SWOOP_SPEED = 390;
const REST = 1.7;
/** It looks this many seconds ahead of you, and in the last third of the warning no longer turns. */
const LEAD = 0.35;
const AIM_FIXED = WARNING / 3;

interface Mind {
  post: Vec;
  waitLeft: number;
}
const minds = new WeakMap<Minion, Mind>();

interface PostWatch {
  post: BurrPost;
  burr?: Minion;
  waitLeft: number;
}
const watches = new WeakMap<World, PostWatch[]>();

export function sendBurrs(world: World, dt: number): void {
  let posts = watches.get(world);
  if (!posts) watches.set(world, (posts = BURR_POSTS.map((post) => ({ post, waitLeft: 0 }))));
  for (const watch of posts) {
    // The wait runs from when the last one went.
    if (watch.burr && world.minions.includes(watch.burr)) {
      watch.waitLeft = AGAIN_AFTER;
      continue;
    }
    watch.waitLeft -= dt;
    if (watch.waitLeft <= 0 && canAppear(world, watch.post)) watch.burr = addBurr(world, watch.post);
  }
}

/** A land that moves again keeps no burrs. */
function canAppear(world: World, post: BurrPost): boolean {
  const land = world.lands.find(({ id }) => id === post.land);
  if (!land || land.open < 1 || land.done) return false;
  const distance = Math.hypot(post.x - world.top.x, post.y - world.top.y);
  return distance >= APPEARS_FROM && distance <= APPEARS_TO;
}

function addBurr(world: World, post: Vec): Minion {
  const burr = addMinion(world, 'burr', { x: post.x + ORBIT, y: post.y, facing: Math.PI, mode: 'patrol' });
  minds.set(burr, { post, waitLeft: 0 });
  return burr;
}

export function moveBurr(world: World, burr: Minion, dt: number): void {
  const mind = minds.get(burr)!;
  mind.waitLeft = Math.max(0, mind.waitLeft - dt);
  if (Math.hypot(world.top.x - burr.x, world.top.y - burr.y) > LOST_AT) {
    burr.hp = 0;
    return;
  }
  const wanted = MOVES[burr.mode](world, burr, mind, dt);
  const share = followShare(burr.mode === 'hunting' ? 14 : 5, dt);
  burr.vx += (wanted.x - burr.vx) * share;
  burr.vy += (wanted.y - burr.vy) * share;
  burr.x += burr.vx * dt;
  burr.y += burr.vy * dt;
}

const STANDING: Vec = { x: 0, y: 0 };

/** Each gives the velocity it wants. A burr never docks. */
const MOVES: Record<Minion['mode'], (world: World, burr: Minion, mind: Mind, dt: number) => Vec> = {
  docked: patrol,
  patrol,
  warning: bristle,
  hunting: swoop,
};

/** Stops, turns to you and bristles. */
function bristle(world: World, burr: Minion, mind: Mind, dt: number): Vec {
  const top = world.top;
  if (mind.waitLeft > AIM_FIXED) {
    const ahead = angleOf(top.x - burr.x + top.vx * LEAD, top.y - burr.y + top.vy * LEAD);
    burr.facing = turnToward(burr.facing, ahead, 7 * dt);
  }
  burr.flash = 1 - mind.waitLeft / WARNING;
  if (mind.waitLeft <= 0) {
    burr.mode = 'hunting';
    mind.waitLeft = SWOOP;
    burr.vx = Math.sin(burr.facing) * SWOOP_SPEED;
    burr.vy = -Math.cos(burr.facing) * SWOOP_SPEED;
  }
  return STANDING;
}

function swoop(_world: World, burr: Minion, mind: Mind): Vec {
  const strength = 0.35 + (0.65 * mind.waitLeft) / SWOOP;
  if (mind.waitLeft <= 0) {
    burr.mode = 'patrol';
    mind.waitLeft = REST;
  }
  return {
    x: Math.sin(burr.facing) * SWOOP_SPEED * strength,
    y: -Math.cos(burr.facing) * SWOOP_SPEED * strength,
  };
}

/** Round and round its post, until it sees you. */
function patrol(world: World, burr: Minion, mind: Mind, dt: number): Vec {
  const { post } = mind;
  const fromPost = Math.hypot(burr.x - post.x, burr.y - post.y);
  const next = pointAt(post, angleOf(burr.x - post.x, burr.y - post.y) + 0.6, ORBIT);
  const dx = next.x - burr.x;
  const dy = next.y - burr.y;
  const distance = Math.hypot(dx, dy) || 1;
  const speed = fromPost > ASTRAY ? CRUISE_SPEED * 2 : CRUISE_SPEED;
  if (burr.vx || burr.vy) burr.facing = turnToward(burr.facing, angleOf(burr.vx, burr.vy), 3 * dt);
  if (mind.waitLeft <= 0 && fromPost < LEASH && canSeeTop(world, burr)) {
    burr.mode = 'warning';
    mind.waitLeft = WARNING;
  }
  return { x: (dx / distance) * speed, y: (dy / distance) * speed };
}

function canSeeTop(world: World, burr: Minion): boolean {
  const top = world.top;
  if (world.phase !== 'play' || top.safeFor > 0) return false;
  if (Math.hypot(top.x - burr.x, top.y - burr.y) >= SIGHT) return false;
  // A Hold's rails belong to the Hold.
  return railUnderTop(world)?.holdId === undefined;
}
