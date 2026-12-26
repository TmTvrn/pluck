import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WHEELHOUSE } from '../../src/lands/wheel/sim/index.ts';
import type { Foe, World } from '../../src/engine/model/index.ts';
import { HOLLOWS, NO_INTENT } from '../../src/engine/model/index.ts';
import { DOLL, Game, TICK, doll, dollLife, dollOf, makeFoe } from '../../src/engine/sim/index.ts';

/** You and one doll, on an empty floor. */
function meet(inside: number, dx = 0, dy = -300): { game: Game; world: World; foe: Foe } {
  const game = new Game(4, WHEELHOUSE);
  game.start();
  const { world } = game;
  const { x, y } = HOLLOWS[2]!;
  world.thrown = -1;
  world.secondAt.fill(0);
  Object.assign(world.top, { x, y: y + 330, vx: 0, vy: 0, safe: 0 });
  const foe = makeFoe({ id: -901, kind: 'doll', x: x + dx, y: y + 330 + dy, life: dollLife(inside) });
  foe.alert = 0;
  world.foes = [foe];
  return { game, world, foe };
}
const run = (game: Game, seconds: number, x = 0, y = 0): string[] => {
  const heard: string[] = [];
  for (let i = 0; i < seconds / TICK; i++) {
    game.tick({ ...NO_INTENT, x, y });
    heard.push(...game.takeEvents().map(({ type }) => type));
  }
  return heard;
};

test('it leaps at where you stand; who stays is hit, and who walks on is not', () => {
  const still = meet(0);
  assert.ok(run(still.game, 4).includes('hurt'));
  const moving = meet(0);
  const heard: string[] = [];
  // Round and round, never still.
  for (let i = 0; i < 48; i++) heard.push(...run(moving.game, 0.15, Math.cos(i * 0.4), Math.sin(i * 0.4)));
  assert.ok(heard.filter((type) => type === 'doll-land').length >= 2);
  assert.ok(!heard.includes('hurt'), heard.join(' '));
});

test('one after the other comes out, each smaller and with more leaps, and the last one bursts', () => {
  const { game, world, foe } = meet(2);
  const seen: number[] = [];
  for (let i = 0; i < 40 && world.foes.length; i++) {
    seen.push(dollOf(foe).inside);
    foe.life -= 1;
    if (foe.life <= 0) break;
    run(game, 0.7);
    world.top.safe = 9;
  }
  assert.deepEqual([...new Set(seen)], [2, 1, 0]);
  assert.ok(DOLL.leaps[0]! > DOLL.leaps[2]! && DOLL.r[0]! < DOLL.r[2]!);
});

test('in the air it is out of reach, and after its last leap it reels', () => {
  const { game, foe } = meet(1);
  let [ups, reeled] = [0, false];
  for (let i = 0; i < 6 / TICK; i++) {
    game.tick({ ...NO_INTENT, x: Math.cos(i / 45), y: Math.sin(i / 45) });
    if (foe.mood === 'charging') {
      ups++;
      assert.equal(doll.canAim!(game.world, foe), false);
      assert.equal(doll.touched!(game.world, foe), true);
    }
    reeled ||= foe.mood === 'dizzy';
  }
  assert.ok(ups > 60 && reeled);
});
