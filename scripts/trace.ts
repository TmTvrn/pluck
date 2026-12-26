// Plays every land with the same blind hands and boils all that happens down to one short code each. Tidying up must change
// none of them; a change to how it plays changes the codes of the lands it touches.
//   node scripts/trace.ts            print the codes
//   node scripts/trace.ts > before   and later: node scripts/trace.ts | diff before -
import { createHash } from 'node:crypto';
import { EVERYWHERE, PLACES } from '../src/journey/places.ts';
import type { Intent } from '../src/engine/model/index.ts';
import { Game, charms } from '../src/engine/sim/index.ts';

const SECONDS = 150;
const WAYS = ['plain', 'restless', 'creature'] as const;

/** Pushes on toward the creature, more or less, and presses everything now and then. */
function hands(seed: number): () => Intent {
  let random = seed * 7919 + 13;
  const chance = (): number => (random = (Math.imul(random, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  let [angle, left, shoot, hold] = [0, 0, false, false];
  return () => {
    if (--left < 0) {
      left = 12 + chance() * 70;
      angle = -Math.PI / 2 + (chance() - 0.5) * 4.6;
      [shoot, hold] = [chance() < 0.6, chance() < 0.3];
    }
    return { x: Math.cos(angle), y: Math.sin(angle), shoot, hold, dash: chance() < 0.012 };
  };
}

for (const place of EVERYWHERE)
  for (const [i, way] of WAYS.entries()) {
    const { country } = place;
    // The games beside the journey know only one way.
    if (i && !PLACES.includes(place)) continue;
    const known = charms().map(({ id }) => id);
    const game = new Game(5 + i, country, { luck: 3 + i, way, charms: known.slice(i * 4, i * 4 + 3) });
    game.start();
    const code = createHash('sha256');
    const next = hands(11 + i);
    for (let tick = 0; tick < SECONDS * 120; tick++) {
      game.tick(next());
      for (const event of game.takeEvents()) code.update(JSON.stringify(event));
      if (tick % 60) continue;
      // What a thief is called is not how it plays.
      const { top, foes, shots, boss, score } = game.world;
      code.update(
        JSON.stringify([top, foes, shots, boss, score], (key, value) => (key === 'role' ? undefined : value)),
      );
    }
    console.log(country.land.id.padEnd(10), way.padEnd(9), code.digest('hex').slice(0, 16));
  }
