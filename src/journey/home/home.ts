// Pottering about at home. There is nobody to fight and nothing to lose: bells to ring, marbles to push, cushions that
// throw you, and six creatures who each have their own idea of what to do with a top that rolls into them.
import { clamp, shortestTurn } from '../../math/index.ts';
import type { Vec } from '../../math/index.ts';
import type { Intent, RivalName, World } from '../../engine/model/index.ts';
import { heightAt, outside } from '../../engine/model/index.ts';
import type { Country } from '../../engine/sim/index.ts';
import { tell } from '../../engine/sim/index.ts';
import type { Seat } from './land.ts';
import { BELLS, CUSHIONS, HOME_LAND, MARBLES, SEATS, sliceOf } from './land.ts';
import { PLAY } from './tuning.ts';

/** Who and what is there: what has been written down so far. */
export interface Guests {
  /** The lands whose creature is free, and those you may travel to. */
  freed: readonly string[];
  open: readonly string[];
  /** The land your journey goes on in. */
  next?: string;
  /** The rivals you have beaten, by their land. */
  lodgers?: readonly { land: string; who: RivalName }[];
}

export interface Resident {
  seat: Seat;
  isHome: boolean;
  /** Seconds since you bumped into it, and how hard. */
  since: number;
  force: number;
  /** Seconds before it can be bothered again. */
  rest: number;
}
export interface Gate {
  seat: Seat;
  isOpen: boolean;
  /** Your journey goes on through this one. */
  isNext: boolean;
  /** 0 to 1: how near you are. */
  near: number;
  since: number;
}
export interface Bell extends Vec {
  /** Seconds since it rang, how hard, and from where. */
  since: number;
  force: number;
  way: number;
}
export interface Marble extends Vec {
  vx: number;
  vy: number;
  r: number;
  /** How far it has rolled each way, for the picture. */
  turnX: number;
  turnY: number;
}
/** A rival who has moved in. It potters about, and is always game for another round. */
export interface Lodger extends Marble {
  who: RivalName;
  /** Where it likes to be. */
  spot: Vec;
  /** Which way it looks. */
  angle: number;
  /** Seconds since you bumped into it, how hard, and whether it still owes you one. */
  since: number;
  force: number;
  owes: boolean;
}
export interface Cushion extends Vec {
  since: number;
  held: number;
}
export interface Hop {
  from: Vec;
  to: Vec;
  since: number;
  lasts: number;
  high: number;
  /** Seconds you are out of sight before it: somebody has swallowed you. */
  hidden: number;
}

export interface Home {
  residents: Resident[];
  gates: Gate[];
  bells: Bell[];
  marbles: Marble[];
  lodgers: Lodger[];
  cushions: Cushion[];
  hop?: Hop | undefined;
  /** Old Hum has you by the hand: how far round, and which way. */
  waltz?: { seat: Seat; from: number; since: number; way: 1 | -1 } | undefined;
  /** The land of the gate you have rolled into. */
  entered?: string | undefined;
  /** Bells in a row, for the pitch, and seconds until that is forgotten. */
  tune: number;
  tuneLeft: number;
}

const homes = new WeakMap<World, Home>();
export const homeOf = (world: World): Home => homes.get(world)!;

export const homeCountry = (guests: Guests): Country => ({
  land: HOME_LAND,
  first: [],
  second: [],
  creature(world) {
    // Nobody lives in the middle here, and nothing has been spilled.
    Object.assign(world.boss, { x: 0, y: -9e5 });
    world.drops.length = 0;
    paintFor(world, guests.freed);
    homes.set(world, makeHome(guests));
    return { update: () => {} };
  },
  update: (world, intent, dt) => updateHome(world, homeOf(world), intent, dt),
});

/** Every freed creature brings the colour of its slice. The beach in the south has none of its own. In the middle there is
 * always the little that you have with you, and with all six of them there is no white left anywhere. */
export function paintFor(world: World, freed: readonly string[], strength = 1): void {
  const { paint } = world;
  const { x0, y0 } = HOME_LAND.bounds;
  let sum = 0;
  for (let i = 0; i < paint.amount.length; i++) {
    const x = x0 + ((i % paint.columns) + 0.5) * paint.cell;
    const y = y0 + (Math.floor(i / paint.columns) + 0.5) * paint.cell;
    const slice = sliceOf(x, y);
    const isAwake = slice >= 0 ? freed.includes(SEATS[slice]!.land) : freed.length > 2;
    const away = Math.hypot(x, y);
    const isMine = away < 150 || (away < 232 && freed.length === SEATS.length);
    paint.amount[i] = isMine || (isAwake && away >= 232) ? strength : 0;
    sum += paint.amount[i]!;
  }
  paint.share = clamp(sum / 1400, 0, 1);
  paint.best = 10;
  paint.version++;
}

function makeHome({ freed, open, next, lodgers = [] }: Guests): Home {
  return {
    residents: SEATS.map((seat) => ({
      seat,
      isHome: freed.includes(seat.land),
      since: 99,
      force: 0,
      rest: 0,
    })),
    gates: SEATS.map((seat) => ({
      seat,
      isOpen: open.includes(seat.land),
      isNext: seat.land === next,
      near: 0,
      since: 99,
    })),
    bells: BELLS.map((bell) => ({ ...bell, since: 99, force: 0, way: 0 })),
    marbles: MARBLES.map((marble, i) => ({
      ...marble,
      vx: 0,
      vy: 0,
      r: 21 + (i % 3) * 5,
      turnX: i,
      turnY: i * 2,
    })),
    lodgers: lodgers.flatMap(({ land, who }) => {
      const seat = SEATS.find((each) => each.land === land);
      if (!seat) return [];
      const spot = { x: Math.cos(seat.way) * PLAY.spot, y: Math.sin(seat.way) * PLAY.spot };
      const still = { vx: 0, vy: 0, turnX: 0, turnY: 0, r: PLAY.lodger };
      return [{ ...spot, ...still, who, spot, angle: Math.PI / 2, since: 99, force: 0, owes: false }];
    }),
    cushions: CUSHIONS.map((cushion) => ({ ...cushion, since: 99, held: -1 })),
    tune: 0,
    tuneLeft: 0,
  };
}

export function updateHome(world: World, home: Home, intent: Intent, dt: number): void {
  const { top } = world;
  for (const each of [...home.residents, ...home.gates, ...home.bells, ...home.cushions]) each.since += dt;
  for (const each of home.residents) each.rest = Math.max(0, each.rest - dt);
  home.tuneLeft -= dt;
  if (home.tuneLeft <= 0) home.tune = 0;
  for (const each of home.lodgers) potter(world, each, dt);
  rollMarbles(world, home, dt);
  for (const gate of home.gates) {
    const away = Math.hypot(top.x - gate.seat.gate.x, top.y - gate.seat.gate.y);
    gate.near = clamp(1 - (away - 70) / 150, 0, 1);
  }
  if (home.entered) return;
  if (home.hop) return hop(world, home, home.hop, dt);
  if (home.waltz) return waltz(world, home, dt);
  visitCushions(world, home, intent, dt);
  if (top.lift > 0) return;
  ringBells(world, home);
  visitGates(world, home, dt);
  for (const resident of home.residents) visitResident(world, home, resident, intent);
}

/** You against something round that does not budge. Says how hard you met it, or 0. */
function bump(world: World, { x, y }: Vec, r: number, gives: number): number {
  const { top } = world;
  const [dx, dy] = [top.x - x, top.y - y];
  const away = Math.hypot(dx, dy) || 1;
  const over = r + PLAY.you - away;
  if (over <= 0) return 0;
  const [nx, ny] = [dx / away, dy / away];
  [top.x, top.y] = [top.x + nx * over, top.y + ny * over];
  const into = -(top.vx * nx + top.vy * ny);
  if (into <= 0) return 0;
  const back = into * (1 + gives);
  top.vx += nx * back;
  top.vy += ny * back;
  return into;
}

/** Up you go. Where you come down there is always floor, and nobody. */
function fling(world: World, home: Home, to: Vec, high: number, hidden = 0): void {
  const { top } = world;
  const from = { x: top.x, y: top.y };
  const lasts = PLAY.hop + Math.hypot(to.x - from.x, to.y - from.y) * PLAY.hopPer;
  home.hop = { from, to: roomNear(to), since: 0, lasts, high, hidden };
  Object.assign(top, { lift: hidden ? 0.02 : 1, groove: -1, dashing: 0, vx: 0, vy: 0 });
  if (hidden) return;
  tell(world, 'toss', from.x, from.y, {
    angle: Math.atan2(to.y - from.y, to.x - from.x),
    size: clamp(high / 260, 0.6, 1),
    n: 1,
  });
}

/** The nearest place to this one where you would stand clear of everything. */
export function roomNear({ x, y }: Vec): Vec {
  let [px, py] = [x, y];
  for (let i = 0; i < 12; i++) {
    const far = Math.hypot(px, py);
    if (far > PLAY.room) [px, py] = [(px / far) * PLAY.room, (py / far) * PLAY.room];
    let isClear = true;
    for (const [it, r] of [
      ...SEATS.map((seat) => [seat, PLAY.stand + 34] as const),
      ...SEATS.map((seat) => [seat.gate, 96] as const),
      ...BELLS.map((bell) => [bell, PLAY.bell + 30] as const),
    ]) {
      const away = Math.hypot(px - it.x, py - it.y);
      if (away >= r) continue;
      isClear = false;
      // Straight in toward the middle is always the way out.
      const [dx, dy] = away > 1 ? [(px - it.x) / away, (py - it.y) / away] : [-it.x / 560, -it.y / 560];
      [px, py] = [it.x + dx * (r + 1) - it.x * 0.02, it.y + dy * (r + 1) - it.y * 0.02];
    }
    if (isClear) break;
  }
  return { x: px, y: py };
}

function hop(world: World, home: Home, it: Hop, dt: number): void {
  const { top } = world;
  it.since += dt;
  if (it.hidden > 0) {
    it.hidden -= dt;
    it.since = 0;
    top.lift = 0.02;
    if (it.hidden <= 0) {
      const angle = Math.atan2(it.to.y - it.from.y, it.to.x - it.from.x);
      tell(world, 'gush', it.from.x, it.from.y, { angle, tint: 3 });
      tell(world, 'toss', it.from.x, it.from.y, { angle, size: 1, n: 1 });
    }
    return;
  }
  const t = Math.min(1, it.since / it.lasts);
  [top.vx, top.vy] = [(it.to.x - it.from.x) / it.lasts, (it.to.y - it.from.y) / it.lasts];
  [top.x, top.y] = [it.from.x + (it.to.x - it.from.x) * t, it.from.y + (it.to.y - it.from.y) * t];
  top.lift = Math.max(1, 4 * it.high * t * (1 - t));
  if (t < 1) return;
  home.hop = undefined;
  top.lift = 0;
  [top.vx, top.vy] = [top.vx * 0.5, top.vy * 0.5];
  tell(world, 'land', top.x, top.y, { size: 0.6, n: 1 });
}

function visitCushions(world: World, home: Home, { x, y }: Intent, dt: number): void {
  const { top } = world;
  home.cushions.forEach((cushion, i) => {
    const away = Math.hypot(top.x - cushion.x, top.y - cushion.y);
    if (cushion.held < 0) {
      if (away > PLAY.cushion || cushion.since < 0.6 || top.lift > 0) return;
      cushion.held = 0;
      tell(world, 'cup', cushion.x, cushion.y, { size: 0.6 });
      return;
    }
    // It gives under you for a blink.
    cushion.held += dt;
    const share = 1 - Math.exp(-20 * dt);
    top.x += (cushion.x - top.x) * share - top.vx * dt;
    top.y += (cushion.y - top.y) * share - top.vy * dt;
    if (cushion.held < PLAY.gives) return;
    Object.assign(cushion, { held: -1, since: 0 });
    const push = Math.hypot(x, y);
    const other = CUSHIONS[1 - i]!;
    // Left alone it sends you to the other one. Pushing, you choose.
    const goes = push > 0.15 ? { x: cushion.x + (x / push) * 430, y: cushion.y + (y / push) * 430 } : other;
    const isOver = push <= 0.15 || (goes.x - cushion.x) * (other.x - cushion.x) > 0;
    fling(world, home, isOver ? other : goes, 250);
    if (isOver && home.hop) home.hop.to = { ...other };
  });
}

function ring(world: World, home: Home, bell: Bell, which: number, force: number, way: number): void {
  if (bell.since < 0.12) return;
  Object.assign(bell, { since: 0, force, way });
  home.tune = which + 1;
  home.tuneLeft = 2;
  tell(world, 'chime', bell.x, bell.y, { n: which + 1, size: 0.3 + 0.5 * force, angle: way });
}

function ringBells(world: World, home: Home): void {
  home.bells.forEach((bell, i) => {
    const hit = bump(world, bell, PLAY.bell, 0.7);
    if (hit > 40)
      ring(
        world,
        home,
        bell,
        i,
        clamp(hit / 700, 0.2, 1),
        Math.atan2(bell.y - world.top.y, bell.x - world.top.x),
      );
  });
}

function visitGates(world: World, home: Home, dt: number): void {
  const { top } = world;
  for (const gate of home.gates) {
    const { x, y } = gate.seat.gate;
    const [dx, dy] = [top.x - x, top.y - y];
    const away = Math.hypot(dx, dy);
    // An open one draws you in, once you are on your way to it.
    if (gate.isOpen && away < PLAY.draws && top.vx * dx + top.vy * dy < 0) {
      top.vx -= (dx / away) * PLAY.drawn * dt;
      top.vy -= (dy / away) * PLAY.drawn * dt;
    }
    if (away > PLAY.gate + PLAY.you) continue;
    if (!gate.isOpen) {
      // Shut. It rattles, and that is all.
      const hit = bump(world, gate.seat.gate, PLAY.gate, 0.4);
      if (hit > 60 && gate.since > 0.3) {
        gate.since = 0;
        tell(world, 'foe-block', x, y, { angle: Math.atan2(dy, dx) });
      }
      continue;
    }
    // Its two posts stand in your way, the middle does not.
    const out = Math.hypot(x, y);
    const across = Math.abs((dx * -y + dy * x) / out);
    if (across > PLAY.door || Math.hypot(dx, dy) > PLAY.enters + PLAY.you) continue;
    home.entered = gate.seat.land;
    gate.since = 0;
    Object.assign(top, { vx: 0, vy: 0, groove: -1 });
    tell(world, 'sink', x, y, { tint: Math.round(gate.seat.tint) });
    return;
  }
}

/** Each in its own way. */
function visitResident(world: World, home: Home, it: Resident, intent: Intent): void {
  const { top } = world;
  const { seat } = it;
  if (!it.isHome) {
    // An empty stand is a low step: you only feel its edge.
    if (bump(world, seat, PLAY.empty, 0.35) > 200) tell(world, 'wall', top.x, top.y, { size: 0.4 });
    return;
  }
  const before = { x: top.vx, y: top.vy };
  const hit = bump(world, seat, PLAY.stand, 0.2);
  if (hit < 60 || it.rest > 0) return;
  const force = clamp(hit / 800, 0.25, 1);
  Object.assign(it, { since: 0, force, rest: 0.9 });
  const away = Math.hypot(top.x - seat.x, top.y - seat.y) || 1;
  const [nx, ny] = [(top.x - seat.x) / away, (top.y - seat.y) / away];
  const inward = Math.atan2(-seat.y, -seat.x);
  switch (seat.land) {
    case 'white': {
      // The Still puts a finger behind you and flicks you right over the island.
      const way = inward + clamp((intent.x * -seat.y + intent.y * seat.x) / 600, -0.5, 0.5);
      tell(world, 'stalk', top.x, top.y, { size: 1, angle: way });
      return fling(world, home, { x: seat.x + Math.cos(way) * 900, y: seat.y + Math.sin(way) * 900 }, 360);
    }
    case 'garden':
      // The Bud loves bouncing, and does it with you.
      return fling(world, home, { x: top.x + nx * 150, y: top.y + ny * 150 }, 230);
    case 'loom':
      // The Weaver is ticklish: it giggles and pushes you off with all its slippers.
      [1, 5, 8].forEach((n) => tell(world, 'thread-hum', seat.x, seat.y, { n, size: 0.5 }));
      [top.vx, top.vy] = [nx * 780, ny * 780];
      return;
    case 'wheel':
      // Lump goes flat, and then all the way back.
      tell(world, 'drum', seat.x, seat.y, { size: 130 });
      [top.vx, top.vy] = [nx * (380 + 480 * force), ny * (380 + 480 * force)];
      return;
    case 'pool':
      // Gulp cannot help it. Down you go, and it is sorry at once.
      tell(world, 'sink', top.x, top.y, { tint: 3 });
      Object.assign(top, { x: seat.x + nx * 30, y: seat.y + ny * 30 });
      return fling(world, home, { x: seat.x * 0.32, y: seat.y * 0.32 }, 330, 0.75);
    default: {
      // Old Hum takes your hand for a turn.
      const way = before.x * -ny + before.y * nx > 0 ? 1 : -1;
      home.waltz = { seat, from: Math.atan2(ny, nx), since: 0, way };
      top.lift = 1;
    }
  }
}

function waltz(world: World, home: Home, dt: number): void {
  const { top } = world;
  const it = home.waltz!;
  const beat = Math.floor(it.since / 0.2);
  it.since += dt;
  if (Math.floor(it.since / 0.2) > beat)
    tell(world, 'chime', top.x, top.y, { n: [1, 3, 5, 3, 5, 8][beat % 6]!, size: 0.35 });
  const share = Math.min(1, it.since / PLAY.waltz);
  const angle = it.from + it.way * (Math.PI * 2 + 0.6) * share ** 1.3;
  const r = PLAY.stand + PLAY.you + 8;
  const [x, y] = [it.seat.x + Math.cos(angle) * r, it.seat.y + Math.sin(angle) * r];
  [top.vx, top.vy] = [(x - top.x) / dt, (y - top.y) / dt];
  [top.x, top.y] = [x, y];
  top.lift = 1 + 26 * Math.abs(Math.sin(share * Math.PI * 4));
  if (share < 1) return;
  home.waltz = undefined;
  top.lift = 0;
  // Off you go, toward the middle.
  const off = Math.atan2(-it.seat.y, -it.seat.x);
  [top.vx, top.vy] = [Math.cos(off) * 760, Math.sin(off) * 760];
  tell(world, 'slingshot', top.x, top.y, { angle: off, size: 0.6 });
}

/** What a rival does all day: a few steps here and there, and a dash at you if you have bumped into it. */
function potter({ top, time }: World, it: Lodger, dt: number): void {
  it.since += dt;
  const you = { x: top.x - it.x, y: top.y - it.y };
  const away = Math.hypot(you.x, you.y) || 1;
  const speed = Math.hypot(it.vx, it.vy);
  const look = away < 300 ? Math.atan2(you.y, you.x) : speed > 25 ? Math.atan2(it.vy, it.vx) : Math.PI / 2;
  it.angle += shortestTurn(it.angle, look) * (1 - Math.exp(-6 * dt));
  if (it.owes && it.since > PLAY.owes) {
    it.owes = false;
    if (away < 420 && top.lift <= 0) {
      [it.vx, it.vy] = [(you.x / away) * PLAY.pays, (you.y / away) * PLAY.pays];
      return;
    }
  }
  if (speed > PLAY.potters * 1.3) return;
  const [a, b] = [time * 0.31 + it.spot.x, time * 0.23 + it.spot.y];
  const [x, y] = [it.spot.x + 62 * Math.sin(a) - it.x, it.spot.y + 34 * Math.sin(b) - it.y];
  const far = Math.hypot(x, y) || 1;
  const fast = Math.min(PLAY.potters, far * 1.6);
  const share = 1 - Math.exp(-3 * dt);
  it.vx += ((x / far) * fast - it.vx) * share;
  it.vy += ((y / far) * fast - it.vy) * share;
}

/** Glazed marbles: they roll, they click, and they ring the bells by themselves. */
function rollMarbles(world: World, home: Home, dt: number): void {
  const { top } = world;
  const marbles: readonly (Marble | Lodger)[] = [...home.marbles, ...home.lodgers];
  const click = (at: Vec, into: number): void => {
    if (into > 90) tell(world, 'arc-hit', at.x, at.y, { size: clamp(into / 700, 0.1, 0.5), n: 1 });
  };
  for (const it of marbles) {
    const drag = Math.exp(-0.75 * dt);
    [it.vx, it.vy] = [it.vx * drag, it.vy * drag];
    // The ground is not quite flat, and a marble knows it.
    const slope = PLAY.slope * dt;
    it.vx -= (heightAt(it.x + 6, it.y) - heightAt(it.x - 6, it.y)) * slope;
    it.vy -= (heightAt(it.x, it.y + 6) - heightAt(it.x, it.y - 6)) * slope;
    const speed = Math.hypot(it.vx, it.vy);
    if (speed < 14 && !('who' in it)) it.vx = it.vy = 0;
    else if (speed > PLAY.marble)
      [it.vx, it.vy] = [(it.vx / speed) * PLAY.marble, (it.vy / speed) * PLAY.marble];
    it.x += it.vx * dt;
    it.y += it.vy * dt;
    it.turnX += (it.vy * dt) / it.r;
    it.turnY += (it.vx * dt) / it.r;
    const over = outside(it.x, it.y) + it.r;
    if (over > 0) {
      const far = Math.hypot(it.x, it.y) || 1;
      const [nx, ny] = [it.x / far, it.y / far];
      [it.x, it.y] = [it.x - nx * over, it.y - ny * over];
      const into = it.vx * nx + it.vy * ny;
      if (into > 0) [it.vx, it.vy] = [it.vx - nx * into * 1.6, it.vy - ny * into * 1.6];
    }
    const against = (at: Vec, r: number): number => {
      const [dx, dy] = [it.x - at.x, it.y - at.y];
      const away = Math.hypot(dx, dy) || 1;
      const deep = r + it.r - away;
      if (deep <= 0) return 0;
      const [nx, ny] = [dx / away, dy / away];
      [it.x, it.y] = [it.x + nx * deep, it.y + ny * deep];
      const into = -(it.vx * nx + it.vy * ny);
      if (into > 0) [it.vx, it.vy] = [it.vx + nx * into * 1.7, it.vy + ny * into * 1.7];
      return into;
    };
    home.bells.forEach((bell, i) => {
      const into = against(bell, PLAY.bell);
      if (into > 50)
        ring(world, home, bell, i, clamp(into / 700, 0.15, 0.8), Math.atan2(bell.y - it.y, bell.x - it.x));
    });
    for (const { seat, isHome } of home.residents) click(it, against(seat, isHome ? PLAY.stand : PLAY.empty));
    for (const { seat } of home.gates) click(it, against(seat.gate, PLAY.gate));
    if (top.lift > 0) continue;
    // You are the heavy one.
    const [dx, dy] = [it.x - top.x, it.y - top.y];
    const away = Math.hypot(dx, dy) || 1;
    const deep = it.r + PLAY.you - away;
    if (deep <= 0) continue;
    const [nx, ny] = [dx / away, dy / away];
    [it.x, it.y] = [it.x + nx * deep, it.y + ny * deep];
    const into = (top.vx - it.vx) * nx + (top.vy - it.vy) * ny;
    if (into <= 0) continue;
    if ('who' in it) {
      // Two tops: it flies, you bounce, and both of you laugh.
      [it.vx, it.vy] = [it.vx + nx * into * 1.25, it.vy + ny * into * 1.25];
      [top.vx, top.vy] = [top.vx - nx * into * 0.75, top.vy - ny * into * 0.75];
      if (into < 130) continue;
      const force = clamp(into / 900, 0.2, 1);
      tell(world, 'clash', (it.x + top.x) / 2, (it.y + top.y) / 2, {
        angle: Math.atan2(ny, nx),
        size: force,
      });
      // Only what you began does it pay back, or it would never end.
      it.owes = it.since > PLAY.owes + 1;
      Object.assign(it, { since: 0, force });
      continue;
    }
    [it.vx, it.vy] = [it.vx + nx * into * 1.65, it.vy + ny * into * 1.65];
    [top.vx, top.vy] = [top.vx - nx * into * 0.18, top.vy - ny * into * 0.18];
    click(it, into);
  }
  for (let i = 0; i < marbles.length; i++)
    for (let j = i + 1; j < marbles.length; j++) {
      const [a, b] = [marbles[i]!, marbles[j]!];
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const away = Math.hypot(dx, dy) || 1;
      const deep = a.r + b.r - away;
      if (deep <= 0) continue;
      const [nx, ny] = [dx / away, dy / away];
      [a.x, a.y, b.x, b.y] = [
        a.x - (nx * deep) / 2,
        a.y - (ny * deep) / 2,
        b.x + (nx * deep) / 2,
        b.y + (ny * deep) / 2,
      ];
      const into = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (into <= 0) continue;
      [a.vx, a.vy, b.vx, b.vy] = [
        a.vx - nx * into * 0.95,
        a.vy - ny * into * 0.95,
        b.vx + nx * into * 0.95,
        b.vy + ny * into * 0.95,
      ];
      click(a, into);
    }
}
