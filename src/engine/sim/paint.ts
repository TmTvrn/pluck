// The colour of the land. Thieves suck it up and carry it inside them; break one and it bursts back out. You make none yourself.
import { clamp } from '../../math/index.ts';
import type { Vec } from '../../math/index.ts';
import type { Paint, World } from '../model/index.ts';
import {
  BOUNDS,
  GROOVES,
  GROOVE_HALF,
  HOLLOWS,
  LAKE,
  PLACE,
  START,
  outside,
  perLand,
  tintAt,
} from '../model/index.ts';
import { tell } from './shared.ts';
import { BOSS, FOES, MOVE } from './tuning.ts';

const CELL = 32;
/** Up to this share of its width a circle of colour has its whole strength. Must stay a little below 1 - 1 / 2.2. */
const WHOLE = 0.54;
/** Colour climbs this far up the banks. */
const BANK = 420;
/** Seconds for the last wave of colour to cross the land. */
export const FLOOD = 5;
/** How far that wave has come. It starts slowly, so that you can see it coming, and then nothing holds it. */
export const reachOf = (since: number): number => (since / FLOOD) ** 1.8 * (BOUNDS.y1 + BANK);

/** 1 for squares you can stand on, which are the ones that count, and how many there are. */
const floorHere = perLand(() => {
  const columns = Math.round((BOUNDS.x1 - BOUNDS.x0) / CELL);
  const rows = Math.round((BOUNDS.y1 - BOUNDS.y0) / CELL);
  const squares = Float32Array.from({ length: columns * rows }, (_, i) => {
    const x = BOUNDS.x0 + ((i % columns) + 0.5) * CELL;
    const y = BOUNDS.y0 + (Math.floor(i / columns) + 0.5) * CELL;
    return outside(x, y) < -20 ? 1 : 0;
  });
  return { squares, count: squares.reduce((sum, square) => sum + square, 0) };
});

export function makePaint(): Paint {
  const columns = Math.round((BOUNDS.x1 - BOUNDS.x0) / CELL);
  const rows = Math.round((BOUNDS.y1 - BOUNDS.y0) / CELL);
  const amount = new Float32Array(columns * rows);
  return { columns, rows, cell: CELL, amount, version: 0, share: 0, best: 0 };
}

export function paintAt(paint: Paint, x: number, y: number): number {
  const column = clamp(Math.floor((x - BOUNDS.x0) / CELL), 0, paint.columns - 1);
  const row = clamp(Math.floor((y - BOUNDS.y0) / CELL), 0, paint.rows - 1);
  return paint.amount[row * paint.columns + column]!;
}

/** How strong a wide circle is at each square, or -1 where nobody has asked yet. A creature drinks from the same one for
 * minutes, over thousands of squares in every tick. A circle that moves or grows gets no list: only what comes twice. */
const WIDE = 600;
const lists = perLand(() => ({ x: NaN, y: NaN, r: NaN, shares: undefined as Float64Array | undefined }));
function sharesOf(x: number, y: number, r: number, count: number): Float64Array | undefined {
  if (r < WIDE) return undefined;
  const last = lists();
  if (last.x === x && last.y === y && last.r === r) return (last.shares ??= new Float64Array(count).fill(-1));
  Object.assign(last, { x, y, r, shares: undefined });
  return undefined;
}

/** Adds `strength` of colour in a soft circle, or takes it away if below 0. Leaves alone what is nearer than `inner`. */
export function spread(world: World, x: number, y: number, r: number, strength: number, inner = 0): void {
  const { paint } = world;
  const { squares, count } = floorHere();
  const column0 = Math.max(0, Math.floor((x - r - BOUNDS.x0) / CELL));
  const column1 = Math.min(paint.columns - 1, Math.ceil((x + r - BOUNDS.x0) / CELL));
  const row0 = Math.max(0, Math.floor((y - r - BOUNDS.y0) / CELL));
  const row1 = Math.min(paint.rows - 1, Math.ceil((y + r - BOUNDS.y0) / CELL));
  // How far a square is off costs far more than all the rest, and most of the time nobody needs it: a drained square has
  // nothing to give and a full one takes nothing. Well inside the circle the strength is whole, far outside it is none.
  const done = strength < 0 ? 0 : 1;
  const whole = inner > 0 ? -1 : (r * WHOLE) ** 2;
  const none = r * r * 1.001;
  const known = inner > 0 ? undefined : sharesOf(x, y, r, paint.amount.length);
  let gained = 0;
  for (let row = row0; row <= row1; row++) {
    const dy = BOUNDS.y0 + (row + 0.5) * CELL - y;
    for (let column = column0; column <= column1; column++) {
      const i = row * paint.columns + column;
      const before = paint.amount[i]!;
      if (before === done) continue;
      let share = known ? known[i]! : -1;
      if (share < 0) {
        const dx = BOUNDS.x0 + (column + 0.5) * CELL - x;
        const square = dx * dx + dy * dy;
        if (square <= whole) share = 1;
        else if (square > none) share = 0;
        else {
          const away = Math.hypot(dx, dy);
          share = away < inner ? 0 : clamp((1 - away / r) * 2.2, 0, 1);
        }
        if (known) known[i] = share;
      }
      if (!share) continue;
      const after = clamp(before + strength * share, 0, 1);
      paint.amount[i] = after;
      gained += (after - before) * squares[i]!;
    }
  }
  if (!gained) return;
  paint.share = clamp(paint.share + gained / count, 0, 1);
  paint.version++;
  const tenths = Math.floor(paint.share * 10 + 1e-6);
  if (tenths <= paint.best) return;
  paint.best = tenths;
  tell(world, 'milestone', x, y, { n: tenths });
}

/** Colour bursting back out: flows a short arc along any groove it touches, like liquid glaze. */
export function splash(world: World, x: number, y: number, r: number, tint?: number): void {
  spread(world, x, y, r, 1);
  for (const groove of GROOVES) {
    const dx = x - groove.x;
    const dy = y - groove.y;
    const away = Math.hypot(dx, dy);
    if (Math.abs(away - groove.r) > r * 0.75 + GROOVE_HALF) continue;
    const base = Math.atan2(dy, dx);
    for (const side of [-0.26, 0.26]) {
      const gx = groove.x + Math.cos(base + side) * groove.r;
      const gy = groove.y + Math.sin(base + side) * groove.r;
      spread(world, gx, gy, Math.min(130, r * 0.42), 0.75);
    }
  }
  tell(world, 'bloom', x, y, { size: r, ...(tint === undefined ? {} : { tint }) });
}

export function updatePaint(world: World, dt: number): void {
  const { top, boss, foes, paint } = world;
  if (boss.mood === 'freed') {
    const reach = reachOf(boss.since);
    if (boss.since < FLOOD) spread(world, boss.x, boss.y, reach + BANK, 1.6 * dt * (1 + reach / 500));
    return;
  }
  blessTop(world, dt);
  if (boss.mood === 'drinking') {
    // One great breath, from the far side of its bowl inward.
    const edge = BOSS.drinkFrom * (1 - (boss.since / BOSS.drinkFor) ** 1.6);
    spread(world, boss.x, boss.y, BOSS.drinkFrom * 1.5, -6 * dt, edge);
    boss.full = Math.min(1, boss.full + dt / BOSS.drinkFor);
  } else if (boss.mood !== 'asleep') spread(world, boss.x, boss.y, BOSS.drinkFrom, -0.012 * dt);
  for (const foe of foes) {
    foe.isDrinking = false;
    if (Math.hypot(foe.x - top.x, foe.y - top.y) > 1100 || !hasColour(paint, foe)) continue;
    foe.isDrinking = true;
    foe.full = Math.min(1, foe.full + 0.06 * dt);
    spread(world, foe.x, foe.y, FOES.drinks, -FOES.drinkRate * dt);
  }
}

/** Each reclaimed colour gently helps you: red hurries, gold winds spin, green mends dash/blades, blue glides, violet lifts dashes. */
function blessTop(world: World, dt: number): void {
  const { top, paint } = world;
  if (world.phase !== 'play' || top.down >= 0) return;
  // Whirling round the first hollow winds you faster. Across water a fast top skates farther.
  if (top.groove >= 0 && top.groove === HOLLOWS[0]?.groove) top.spin = Math.min(1, top.spin + 0.48 * dt);
  if (Math.hypot(top.x - LAKE.x, top.y - LAKE.y) < LAKE.r) {
    const speed = Math.hypot(top.vx, top.vy);
    if (speed > MOVE.cruise * 0.8 && speed < MOVE.most) {
      const carry = Math.min(MOVE.most - speed, 470 * dt);
      top.vx += (top.vx / speed) * carry;
      top.vy += (top.vy / speed) * carry;
    }
  }
  const awake = paintAt(paint, top.x, top.y);
  if (awake < 0.35) return;
  // On the plate of a duel nobody has help from below.
  const { dish } = PLACE;
  if (dish && Math.hypot(top.x - dish.x, top.y - dish.y) < dish.r) return;
  const tint = tintAt(top.x, top.y);
  const speed = Math.hypot(top.vx, top.vy);
  if (tint < 0.8) {
    if (speed <= 180 || speed >= MOVE.most) return;
    // Red: gentle tailwind.
    const boost = Math.min(MOVE.most - speed, 95 * awake * dt);
    top.vx += (top.vx / speed) * boost;
    top.vy += (top.vy / speed) * boost;
  } else if (tint < 1.7) {
    // Gold: livelier spin wind-up.
    top.spin = Math.min(1, top.spin + 0.12 * awake * dt);
  } else if (tint < 2.6) {
    // Green: quicker dash recovery and gentler blade magnet pull.
    top.dashRest = Math.max(0, top.dashRest - 0.22 * awake * dt);
    // Pull older blades from beyond the usual pickup reach. Leave their initial skid alone.
    for (const blade of world.loose) {
      if (blade.age <= 0.6) continue;
      const dx = top.x - blade.x;
      const dy = top.y - blade.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 190 || distance > 295) continue;
      const pull = (1050 * awake * dt) / distance;
      blade.vx += dx * pull;
      blade.vy += dy * pull;
    }
  } else if (tint < 3.45 && speed > MOVE.cruise && speed < MOVE.most) {
    // Blue: carries high-speed glide further across the glaze.
    const glide = Math.min(MOVE.most - speed, 70 * awake * dt);
    top.vx += (top.vx / speed) * glide;
    top.vy += (top.vy / speed) * glide;
  } else if (tint >= 3.45 && top.dashing > 0 && speed > 100 && speed < MOVE.most) {
    // Violet: lifts you further out of a dash.
    const lift = Math.min(MOVE.most - speed, 140 * awake * dt);
    top.vx += (top.vx / speed) * lift;
    top.vy += (top.vy / speed) * lift;
  }
}

/** Where a thief feels for colour: two rings of six points. Every thief asks in every tick. */
const SIPS: readonly Vec[] = [0.3, 0.65].flatMap((reach) =>
  Array.from({ length: 6 }, (_, i) => ({
    x: Math.cos(i * 1.047) * reach * FOES.drinks,
    y: Math.sin(i * 1.047) * reach * FOES.drinks,
  })),
);
/** Whether there is anything left to drink within reach. */
function hasColour(paint: Paint, { x, y }: Vec): boolean {
  for (const sip of SIPS) if (paintAt(paint, x + sip.x, y + sip.y) > 0.08) return true;
  return false;
}

/** What is left when you arrive: the shore, a pool round each thief that it is still drinking, and the Still's own bowl. */
export function leaveSome(world: World): void {
  spread(world, START.x, START.y, 400, 1);
  // The hollows are almost drained already. Leave a glint at every thief.
  for (const { x, y } of world.foes) spread(world, x, y, y > PLACE.wilds ? 100 : FOES.drinks - 70, 0.8);
  if (PLACE.old) spread(world, PLACE.old.x, PLACE.old.y, PLACE.old.r, 1);
  spread(world, world.boss.x, world.boss.y, 860, 1);
  world.paint.best = Math.floor(world.paint.share * 10);
  world.events.length = 0;
}
