// When a hollow is yours, two charms rise beside its spring. Roll over one and you carry it for the rest of the journey.
import { TAU, seededRandom } from '../../math/index.ts';
import type { Vec } from '../../math/index.ts';
import type { Gift, World } from '../model/index.ts';
import { HOLLOWS, outside } from '../model/index.ts';
import { charms } from './hooks.ts';
import { tell } from './shared.ts';
import { CHARM } from './tuning.ts';

/** Two you do not have. The luck of the journey decides, and those you passed over stay away as long as they can. */
export function draw(world: World, which: number): string[] {
  const seen = new Set(world.gifts.map(({ charm }) => charm));
  const mine = charms()
    .map(({ id }) => id)
    .filter((id) => !world.charms.includes(id));
  const random = seededRandom(world.luck * 31 + which * 977 + world.charms.length * 13);
  const mix = (ids: string[]): string[] =>
    ids
      .map((id) => ({ id, at: random() }))
      .sort((a, b) => a.at - b.at)
      .map(({ id }) => id);
  return [...mix(mine.filter((id) => !seen.has(id))), ...mix(mine.filter((id) => seen.has(id)))].slice(0, 2);
}

export function raiseGifts(world: World, which: number, middle: Vec = HOLLOWS[which]!): void {
  const found = draw(world, which);
  if (!found.length) return;
  // Left and right of the spring, or turned a little where the land is narrow.
  const spot = (side: number): { x: number; y: number } => {
    for (let i = 0; i < 12; i++) {
      const angle = (side > 0 ? 0 : Math.PI) + ((i % 2 ? -1 : 1) * Math.ceil(i / 2) * TAU) / 16;
      const x = middle.x + Math.cos(angle) * CHARM.aside;
      const y = middle.y + 30 + Math.sin(angle) * CHARM.aside;
      if (outside(x, y) < -60) return { x, y };
    }
    return { x: middle.x + side * 90, y: middle.y + 60 };
  };
  found.forEach((charm, i) => {
    const gift: Gift = {
      charm,
      which,
      ...spot(i ? 1 : -1),
      age: -CHARM.waits,
      isReady: false,
      taken: -1,
      sunk: -1,
    };
    world.gifts.push(gift);
  });
}

export function updateGifts(world: World, dt: number): void {
  const { top, gifts } = world;
  for (const gift of gifts) {
    if (gift.taken >= 0) gift.taken += dt;
    else if (gift.sunk >= 0) gift.sunk += dt;
    else {
      const isFirst = gifts.find(({ which }) => which === gift.which) === gift;
      // A duel is not fought in a hollow: there they say where they are themselves.
      const middle = HOLLOWS[gift.which] ?? gift;
      if (isFirst && gift.age < 0 && gift.age + dt >= 0)
        tell(world, 'charm-rise', middle.x, middle.y, { n: gift.which });
      gift.age += dt;
    }
    if (gift.taken >= 0 || gift.sunk >= 0 || top.down >= 0 || world.thrown >= 0) continue;
    const isOnIt = Math.hypot(top.x - gift.x, top.y - gift.y) < CHARM.reach;
    // Still under you from the fight? Then it waits until you have rolled off once.
    if (!isOnIt && gift.age > CHARM.rises * 0.5) gift.isReady = true;
    if (!isOnIt || !gift.isReady || gift.age < CHARM.rises) continue;
    gift.taken = 0;
    world.charms.push(gift.charm);
    for (const other of gifts) if (other !== gift && other.which === gift.which) other.sunk = 0;
    tell(world, 'charm', gift.x, gift.y, { charm: gift.charm, n: gift.which });
  }
}
