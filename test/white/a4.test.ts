import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_INTENT } from '../../src/white/model/index.ts';
import { BOSS, Game, TICK } from '../../src/white/sim/index.ts';

function duel(wounds = 2) {
  const game = new Game();
  game.start();
  const { boss, top, foes, stalks } = game.world;
  foes.length = stalks.length = 0;
  Object.assign(top, { x: 0, y: 520 });
  Object.assign(boss, { mood: 'awake', wounds, life: 12, rest: 99 });
  for (let i = 0; i < 480; i++) {
    boss.bored = 0;
    game.tick(NO_INTENT);
  }
  game.takeEvents();
  assert.equal(boss.rings.length, wounds + 1);
  return game;
}

test('last hit clears hostile shots immediately, then the shield collapses outside in', () => {
  const game = duel();
  const { boss, top, shots } = game.world;
  boss.life = 1;
  shots.push(
    { id: 100, kind: 'bolt', x: 0, y: 100, vx: 0, vy: -1000, age: 0, life: 1, r: 9 },
    { id: 101, kind: 'pellet', x: top.x, y: top.y, vx: 0, vy: 100, age: 0, life: 1, r: 13 },
  );
  const beats: number[] = [];
  for (let i = 0; i < 90; i++) {
    game.tick(NO_INTENT);
    const events = game.takeEvents();
    assert.ok(!events.some((e) => e.type === 'hurt'));
    const shed = events.filter((e) => e.type === 'arc-shed');
    if (shed.length) {
      assert.equal(shed.length, BOSS.arcs);
      beats.push(shed[0]!.ring!);
    }
  }
  assert.deepEqual(beats, [2, 1, 0]);
  assert.equal(boss.mood, 'freed');
});

test('a timed single return breaks a shield and interrupts the tell behind it', () => {
  const game = duel(0);
  const { boss, top } = game.world;
  Object.assign(boss, { mood: 'warning', act: 'fan', since: 0 });
  Object.assign(top, { aim: -Math.PI / 2, held: 1, isOpen: true });
  for (let i = 0; i < 60; i++) game.tick(NO_INTENT);
  assert.ok(game.takeEvents().some((e) => e.type === 'boss-counter'));
});

test('only marked surviving buds launch, and a player reacting after 300ms can dodge them', () => {
  const game = duel();
  const { boss } = game.world;
  Object.assign(boss, { mood: 'warning', act: 'motes', since: 0, buds: [0, 3, 6] });
  const lost = boss.rings.at(-1)!.arcs[3]!;
  Object.assign(lost, { life: 0, sinceHit: 0 });
  let most = 0;
  for (let t = 0; t < 2.4; t += TICK) {
    game.tick(t < 0.3 ? NO_INTENT : { ...NO_INTENT, x: 1 });
    most = Math.max(most, game.world.shots.filter((s) => s.kind === 'mote').length);
  }
  assert.equal(most, 2);
  assert.ok(!game.takeEvents().some((e) => e.type === 'hurt'));
});

test('the first lane sends one slow pellet into a hands-off orbit, ready to return', () => {
  const game = new Game();
  game.start();
  const { top, boss, foes, stalks } = game.world;
  foes.length = stalks.length = 0;
  Object.assign(top, { x: 0, y: 500, vx: -640, vy: 0 });
  let sent = 0;
  let caught = false;
  let countered = false;
  for (let t = 0; t < 6 && !countered; t += TICK) {
    game.tick({ ...NO_INTENT, hold: !caught || boss.mood !== 'warning' });
    for (const e of game.takeEvents()) {
      if (e.type === 'boss-spit') sent++;
      if (e.type === 'catch') caught = true;
      if (e.type === 'boss-counter') countered = true;
    }
    const pellet = game.world.shots.find((s) => s.kind === 'pellet');
    if (pellet) assert.ok(Math.hypot(pellet.vx, pellet.vy) < BOSS.shotSpeed);
  }
  assert.equal(sent, 1);
  assert.ok(caught);
  assert.ok(countered);
});
