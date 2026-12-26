// The petals. Shut, they are a wall that throws your shots back. Open, they lie flat, and a dash tears them off.
import { TAU, mod } from '../../../math/index.ts';
import type { World } from '../../../engine/model/index.ts';
import { MOVE, addToChain, drill, fire, hurtTop, splash, tell } from '../../../engine/sim/index.ts';
import { BUD } from './tuning.ts';

export interface Petal {
  /** 2 whole, 1 cracked, 0 torn off. */
  life: number;
  /** Bolts it has swallowed. */
  load: number;
  /** Seconds since it was last struck or torn. */
  since: number;
}

export interface Layer {
  /** Which of BUD.layers it is: 0 is the innermost. */
  place: number;
  r: number;
  long: number;
  turn: number;
  /** 0 shut and upright, 1 flat on the floor. Sprung. */
  open: number;
  openSpeed: number;
  isOpening: boolean;
  /** 0..1 while it grows. It is solid from the middle on. */
  grown: number;
  /** The stolen colour in it: an index into TINTS. */
  tint: number;
  petals: Petal[];
}

const TINT_ORDER = [0, 4, 1];

export function makeLayer(place: number): Layer {
  const { r, long, petals } = BUD.layers[place]!;
  return {
    place,
    r,
    long,
    turn: place * 0.7,
    open: 0,
    openSpeed: 0,
    isOpening: false,
    grown: 0,
    tint: TINT_ORDER[place]!,
    petals: Array.from({ length: petals }, () => ({ life: BUD.petalLife, load: 0, since: 99 })),
  };
}

/** How wide a petal is, `along` 0 at the hinge to 1 at the tip, as a share of its whole angle. The tips leave room between them. */
export const petalWidth = (along: number): number =>
  along < 0 || along > 1 ? 0 : along < 0.35 ? 1 : Math.sqrt(1 - ((along - 0.35) / 0.65) ** 2);

export const isShut = (layer: Layer): boolean => layer.open < 0.4 && layer.grown > 0.5;
const isFlat = (layer: Layer): boolean => layer.open > 0.75 && layer.grown > 0.5;

export function middleOf(layer: Layer, slot: number): number {
  return layer.turn + ((slot + 0.5) * TAU) / layer.petals.length;
}

/** Which petal stands at an angle, torn off or not, and how far from its middle: 0 to 1. */
function slotAt(layer: Layer, angle: number): { slot: number; off: number } {
  const place = (mod(angle - layer.turn, TAU) / TAU) * layer.petals.length;
  const slot = Math.min(layer.petals.length - 1, Math.floor(place));
  return { slot, off: Math.abs(place - slot - 0.5) * 2 };
}

/** The whole petal that lies, or would lie, over a point of the floor. */
export function petalOver(layer: Layer, x: number, y: number, room = 0): number {
  const away = Math.hypot(x, y);
  const { slot, off } = slotAt(layer, Math.atan2(y, x));
  const along = (away - layer.r) / layer.long;
  const wide = petalWidth(Math.max(0, along)) + room / ((away * Math.PI) / layer.petals.length);
  return layer.petals[slot]!.life > 0 && along > -0.2 && along <= 1 + room / layer.long && off < wide
    ? slot
    : -1;
}

/** The outermost shut petal at a point, on its way in. */
export function wallAt(
  layers: readonly Layer[],
  x: number,
  y: number,
  r: number,
): { layer: Layer; slot: number } | undefined {
  const away = Math.hypot(x, y);
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i]!;
    if (!isShut(layer) || Math.abs(away - layer.r) > BUD.half + r) continue;
    const { slot } = slotAt(layer, Math.atan2(y, x));
    if (layer.petals[slot]!.life > 0) return { layer, slot };
  }
  return undefined;
}

export function movePetals(world: World, layers: readonly Layer[], turning: number, dt: number): void {
  for (const layer of layers) {
    layer.grown = Math.min(1, layer.grown + dt / BUD.grow);
    layer.turn = mod(
      layer.turn + BUD.turns[layer.place]! * turning * (1 + 0.3 * world.boss.wounds) * dt,
      TAU,
    );
    layer.openSpeed +=
      (((layer.isOpening ? 1 : 0) - layer.open) * BUD.stiff - layer.openSpeed * BUD.damp) * dt;
    const before = layer.open;
    layer.open += layer.openSpeed * dt;
    if (layer.open > 1) {
      layer.open = 1;
      if (layer.openSpeed > 4) slam(world, layer);
      layer.openSpeed *= -0.22;
    } else if (layer.open < 0) {
      layer.open = 0;
      layer.openSpeed *= -0.22;
    }
    if (!layer.isOpening && before >= 0.5 && layer.open < 0.5) fling(world, layer);
    for (const petal of layer.petals) {
      petal.since += dt;
      if (petal.life <= 0 && petal.since > BUD.regrow && layer.open < 0.05)
        Object.assign(petal, { life: BUD.petalLife, load: 0, since: 99 });
    }
  }
}

/** All its petals strike the floor at once. */
function slam(world: World, layer: Layer): void {
  const { top, boss } = world;
  if (boss.mood === 'freed') return;
  tell(world, 'wall', 0, 0, { size: 1 });
  if (!top.lift && petalOver(layer, top.x, top.y, MOVE.r * 0.5) >= 0) hurtTop(world, 0, 0);
}

/** A petal that folds under you flips you outward. It never hurts. */
function fling(world: World, layer: Layer): void {
  const { top } = world;
  if (top.down >= 0 || top.lift || petalOver(layer, top.x, top.y, MOVE.r) < 0) return;
  const away = Math.hypot(top.x, top.y) || 1;
  const fast = Math.max(860, (top.vx * top.x + top.vy * top.y) / away);
  [top.vx, top.vy] = [(top.x / away) * fast, (top.y / away) * fast];
  tell(world, 'stalk', top.x, top.y, { size: 1 });
}

/** You against the petals: bounced off the outside of a wall, always let out from the inside, and through an open one with a dash. */
export function touchPetals(world: World, layers: readonly Layer[], dt: number): void {
  const { top } = world;
  if (top.down >= 0 || top.lift) return;
  const away = Math.hypot(top.x, top.y) || 1;
  const [nx, ny] = [top.x / away, top.y / away];
  for (const layer of layers) {
    if (isFlat(layer) && top.dashing > 0) {
      const slot = petalOver(layer, top.x, top.y, MOVE.r * 0.4);
      if (slot >= 0) {
        tear(world, layer, slot);
        top.dashRest = Math.min(top.dashRest, 0.12);
        top.spin = Math.min(1, top.spin + 0.1);
      }
    }
    // Under a whole roof you are hurried out. Where a petal is missing you may stay.
    const isWhole = layer.petals.every(({ life }) => life > 0);
    if (isWhole && !layer.isOpening && layer.open < 0.6 && away < layer.r + BUD.half) {
      top.vx += nx * BUD.shove * dt;
      top.vy += ny * BUD.shove * dt;
      top.safe = Math.max(top.safe, 0.1);
    }
  }
  const hit = wallAt(layers, top.x, top.y, MOVE.r);
  const into = -(top.vx * nx + top.vy * ny);
  if (!hit || away < hit.layer.r - 6 || into <= 0) return;
  // Loaded, you go through a shut one too.
  if (top.ram > 0) {
    tear(world, hit.layer, hit.slot);
    if (drill(top)) return;
    top.ram = top.dashing = 0;
  }
  const clear = hit.layer.r + BUD.half + MOVE.r + 1;
  [top.x, top.y] = [nx * clear, ny * clear];
  top.vx += nx * into * 1.8;
  top.vy += ny * into * 1.8;
  if (into > 200) tell(world, 'wall', top.x, top.y, { size: Math.min(1, into / 700) });
}

export function tear(world: World, layer: Layer, slot: number): void {
  const petal = layer.petals[slot]!;
  if (petal.life <= 0) return;
  Object.assign(petal, { life: 0, load: 0, since: 0 });
  const angle = middleOf(layer, slot);
  const out = layer.r + layer.long * layer.open * 0.5;
  const [x, y] = [Math.cos(angle) * out, Math.sin(angle) * out];
  addToChain(world);
  tell(world, 'arc-burst', x, y, { ring: layer.place, slot, tint: layer.tint, angle });
  splash(world, x, y, 170, layer.tint);
}

/** What one of yours does to a shut petal. */
export function strikePetal(
  world: World,
  layer: Layer,
  slot: number,
  x: number,
  y: number,
  isThrown: boolean,
): void {
  const petal = layer.petals[slot]!;
  const angle = Math.atan2(y, x);
  petal.since = 0;
  if (isThrown) {
    petal.life--;
    if (petal.life > 0) {
      addToChain(world);
      tell(world, 'arc-crack', x, y, { ring: layer.place, slot, tint: layer.tint, angle, n: petal.life });
      return;
    }
    petal.life = 1;
    tear(world, layer, slot);
    return;
  }
  petal.load++;
  tell(world, 'ricochet', x, y, { angle });
  if (petal.load < BUD.swallows) return;
  petal.load = 0;
  const out = layer.r + BUD.half + 16;
  fire(world, 'pellet', Math.cos(angle) * out, Math.sin(angle) * out, angle, BUD.returnSpeed);
  tell(world, 'boss-spit', x, y, { angle });
}
