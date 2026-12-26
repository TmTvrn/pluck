// Proves that a change to the code did not change the game. Bots play it, and everything that happens is hashed: two
// whole journeys, then a minute with each Hold. The same lines before and after mean the same game, to the last bit.
//   npm run -s fingerprint > before.txt     ...change something...     npm run -s fingerprint | diff before.txt -
// Add `-- time` to see what a tick costs as well.
import { createHash } from 'node:crypto';
import type { Intent, World } from '../../src/classic/model/index.ts';
import { Game, TICK } from '../../src/classic/sim/game.ts';
import { Bot, SKILLS, arrive } from '../../test/classic/support/bot.ts';
import { Voyager } from '../../test/classic/support/voyager.ts';

const TICKS_BETWEEN_SAMPLES = 12;
const JOURNEY_SECONDS = 1500;
const FIGHT_SECONDS = 60;
const isTimed = process.argv.includes('time');

interface Player {
  intent(world: World): Intent;
}

/** Everything that moves or counts, in one line. */
function describe({ phase, time, score, combo, currentLand, top, ...world }: World): string {
  return [
    [phase, time, score, combo, currentLand],
    [top.x, top.y, top.vx, top.vy, top.facing, top.mode, top.angle, top.spin, top.held.length, top.surgeLeft],
    world.holds.map(({ organ, cells }) => [
      [organ.hp, organ.facing, organ.open, organ.windUp],
      cells.map((cell) => [cell.x, cell.y, cell.hp]),
    ]),
    world.shots.map((shot) => [shot.x, shot.y]),
    world.minions.map((minion) => [minion.x, minion.y, minion.hp]),
    world.parts.map((part) => [part.lit, part.state]),
    world.lamps.map((lamp) => lamp.on),
  ].join();
}

function play(name: string, game: Game, player: Player, seconds: number): void {
  const hash = createHash('sha1');
  let ticks = 0;
  let events = 0;
  let spent = 0;
  for (let elapsed = 0; elapsed < seconds && game.world.phase !== 'ending'; elapsed += TICK) {
    const intent = player.intent(game.world);
    const startedAt = performance.now();
    game.tick(intent);
    spent += performance.now() - startedAt;
    for (const event of game.takeEvents()) {
      events++;
      hash.update(JSON.stringify(event));
    }
    if (ticks++ % TICKS_BETWEEN_SAMPLES === 0) hash.update(describe(game.world));
  }
  const cost = isTimed ? `  ${((spent / ticks) * 1000).toFixed(1)} µs a tick` : '';
  console.log(
    `${name.padEnd(10)} ${hash.digest('hex').slice(0, 16)}  ${ticks} ticks, ${events} events${cost}`,
  );
}

for (const seed of [3, 8]) {
  const game = new Game();
  game.start();
  play(`journey ${seed}`, game, new Voyager(1, seed), JOURNEY_SECONDS);
}
for (const id of ['looker', 'listener', 'gulper', 'throb', 'clutch', 'still'])
  play(id, arrive(id).game, new Bot(SKILLS[0]!, 5), FIGHT_SECONDS);
