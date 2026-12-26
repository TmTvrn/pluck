import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, place, push, run } from './support.ts';
import { LOOM, riderOf, silkOf, snap, spin } from '../../../src/lands/loom/sim/index.ts';
import type { Foe, World } from '../../../src/engine/model/index.ts';
import type { Game } from '../../../src/engine/sim/index.ts';

/** One thief of a kind in the lantern walk, on a thread of its own, and you below. */
function meet(kind: string, long = 420): { game: Game; world: World; foe: Foe } {
  const { game, world } = begin();
  const foe = world.foes.find((it) => it.kind === kind)!;
  world.foes.length = 0;
  world.foes.push(foe);
  silkOf(world).threads.length = silkOf(world).posts.length = 0;
  spin(world, { x: 900 - long / 2, y: 2050 }, { x: 900 + long / 2, y: 2050 }, 1);
  place(foe, 900, 2050);
  // Already at home on it, so that it does not run into its own thread.
  silkOf(world).riders.add(foe.id);
  Object.assign(world.top, { x: 900, y: 2150, vx: 0, vy: 0, safe: 0 });
  return { game, world, foe };
}

test('every thief of the Loom has a kind', () => {
  const { world } = begin();
  for (const kind of ['bobbin', 'pompon', 'tailor']) {
    assert.ok(LOOM.kinds?.[kind], kind);
    assert.ok(
      world.foes.some((foe) => foe.kind === kind),
      `${kind} is there from the start`,
    );
  }
});

test('a bobbin on its thread shrugs off bolts; draw its thread and let go, and it flies', () => {
  const { game, world, foe } = meet('bobbin');
  const before = foe.life;
  run(game, 0.8, push(0, 0, { shoot: true }));
  assert.equal(foe.life, before, 'armoured');
  world.shots.length = 0;
  foe.rest = 9;
  run(game, 0.9, () => {
    world.top.safe = 0.2;
    return push(0, -1);
  });
  run(game, 0.2, push(0, 0));
  assert.ok(foe.life < before - 3, `flicked: ${before} to ${foe.life}`);
  assert.ok(!riderOf(world, foe).isOn, 'off its thread');
});

test('a pompon shows where it will land well before it does, and sits there after', () => {
  const { game, world, foe } = meet('pompon');
  let warned = -1;
  let landed = -1;
  let hurt = 0;
  const me = riderOf(world, foe);
  for (let i = 0; i < 120 * 6 && landed < 0; i++) {
    // You walk away when you see it coming.
    game.tick(warned >= 0 ? push(1, 0) : push(0, 0));
    if (me.does === 'warn' && warned < 0) warned = i / 120;
    if (me.does === 'sit') landed = i / 120;
    for (const { type } of game.takeEvents()) if (type === 'hurt') hurt++;
  }
  assert.ok(landed - warned > 0.9, `${(landed - warned).toFixed(2)} s of warning`);
  assert.equal(hurt, 0, 'whoever moves is not hit');
  const life = foe.life;
  Object.assign(world.top, { x: foe.x, y: foe.y + 200, vx: 0, vy: 0 });
  run(game, 0.6, push(0, 0, { shoot: true }));
  assert.ok(foe.life < life, 'soft while it sits');
});

test('snap its thread, and the pompon falls on the others', () => {
  const { game, world, foe } = meet('pompon');
  const other = begin().world.foes.find((it) => it.kind === 'pod')!;
  place(other, 1000, 2060);
  other.id = -399;
  world.foes.push(other);
  game.tick(push(0, 0));
  Object.assign(world.top, { x: 900, y: 2400 });
  const life = other.life;
  snap(world, silkOf(world).threads[0]!);
  run(game, 1, push(0, 0));
  assert.ok(!world.foes.includes(foe) || foe.life <= 0, 'it bursts');
  assert.ok(!world.foes.includes(other) || other.life < life, 'and takes the other with it');
});

test('a tailor sews its way between two posts, and panting it holds the end', () => {
  const { game, world } = begin();
  const foe = world.foes.find((it) => it.kind === 'tailor')!;
  world.foes.length = 0;
  world.foes.push(foe);
  Object.assign(world.top, { x: foe.x - 120, y: foe.y + 260, vx: 0, vy: 0 });
  let warned = 0;
  let seam = false;
  let pants = 0;
  for (let i = 0; i < 120 * 12; i++) {
    world.top.safe = 0.2;
    Object.assign(world.top, { vx: 0, vy: 0 });
    game.tick(push(0, 0));
    if (!seam && foe.mood === 'warning') warned += 1 / 120;
    if (silkOf(world).threads.some((it) => it.lasts)) seam = true;
    if (seam && riderOf(world, foe).isOn) pants += 1 / 120;
  }
  assert.ok(warned > 0.6, `${warned.toFixed(2)} s of warning`);
  assert.ok(seam, 'it leaves a seam');
  assert.ok(pants > 0.8, `it holds the end for ${pants.toFixed(2)} s`);
});

test('a dash does not get a bobbin off its thread: the thread does', () => {
  const { game, world, foe } = meet('bobbin');
  foe.rest = 9;
  Object.assign(world.top, { x: foe.x - 160, y: 2050 });
  run(game, 0.5, (at) => push(1, 0, { dash: at < 0.01 }));
  assert.ok(riderOf(world, foe).isOn, 'it holds on');
  assert.equal(foe.life, LOOM.kinds!.bobbin!.life, 'and feels nothing');
});

test('a thread with a pompon on it is near its end: lean, and down it comes', () => {
  const { game, world, foe } = meet('pompon');
  Object.assign(world.top, { x: 820 });
  let took = -1;
  for (let i = 0; i < 120 * 4 && took < 0; i++) {
    world.top.safe = 0.2;
    game.tick(push(0, -1));
    if (!silkOf(world).threads[0]!.isWhole) took = i / 120;
  }
  assert.ok(took > 0.5 && took < 2.2, `it parts after ${took.toFixed(1)} s`);
  run(game, 0.6, push(0, 0));
  assert.ok(foe.life <= 0, 'and the pompon bursts');
});

test('a tailor parries with its thimble, until it is out of breath with a seam in its hand', () => {
  const { game, world, foe } = meet('tailor');
  Object.assign(world.top, { x: 900, y: 2250, safe: 0 });
  const { life } = foe;
  // Nowhere to sew to, so it only stands there.
  run(game, 0.8, push(0, 0, { shoot: true }));
  assert.equal(foe.life, life, 'parried');
  world.shots.length = 0;
  riderOf(world, foe).isOn = true;
  riderOf(world, foe).since = 2;
  riderOf(world, foe).thread = silkOf(world).threads[0]!;
  run(game, 0.8, () => {
    foe.mood = 'idle';
    return push(0, 0, { shoot: true });
  });
  assert.ok(foe.life < life, 'open while it pants');
});
