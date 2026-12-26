// The Loom's own lines: there when they help, gone for good once done, and never the first land's.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HERE } from '../../../src/engine/sim/index.ts';
import { Teacher } from '../../../src/engine/ui/teach.ts';
import { Bot } from './bot.ts';
import { begin } from './support.ts';

test('a newcomer is told what silk is for, briefly, and never sent round a groove instead', () => {
  const { game, world } = begin(2);
  const [bot, teacher] = [new Bot(0, 2), new Teacher()];
  const seconds: Record<string, number> = {};
  let toldInRow = 0;
  for (let i = 0; i < 120 * 300 && world.phase !== 'won'; i++) {
    game.tick(bot.play(game));
    const lesson = teacher.update(world, game.takeEvents());
    assert.ok(lesson !== 'own' || HERE.hint!(world), 'an empty bubble');
    const line = lesson === 'own' ? HERE.hint!(world)! : (lesson ?? '');
    seconds[line] = (seconds[line] ?? 0) + 1 / 120;
    toldInRow = lesson === 'own' ? toldInRow + 1 : 0;
    assert.ok(toldInRow < 120 * 20, `nagging: ${line}`);
  }
  for (const line of [
    'Push into the silk',
    'Run into its loose end and keep pushing',
    'Nothing on! Hit it now!',
  ])
    assert.ok((seconds[line] ?? 0) > 0.3, `${line}: ${JSON.stringify(seconds)}`);
  assert.ok((seconds.whirl ?? 0) < 15, `whirl for ${seconds.whirl} s`);
});
