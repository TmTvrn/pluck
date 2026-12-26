// Home: you can roll about in it for ever, nothing hurts, and every creature sends you back to the floor.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Intent, World } from '../../src/engine/model/index.ts';
import { NO_INTENT, outside } from '../../src/engine/model/index.ts';
import { Game } from '../../src/engine/sim/index.ts';
import type { Guests, Home } from '../../src/journey/home/index.ts';
import {
  BELLS,
  CUSHIONS,
  HOME_LAND,
  SEATS,
  homeCountry,
  homeOf,
  roomNear,
  sliceOf,
} from '../../src/journey/home/index.ts';
import { soul } from '../../src/journey/home/view/folk.ts';
import { PLACES } from '../../src/journey/places.ts';

const LANDS = PLACES.map(({ country }) => country.land.id);
const everybody: Guests = { freed: LANDS, open: LANDS };
function open(guests: Guests = everybody): { game: Game; world: World; home: Home } {
  const game = new Game(7, homeCountry(guests));
  game.start();
  return { game, world: game.world, home: homeOf(game.world) };
}
/** Rolls straight at a place from the middle until something comes of it. */
function rollAt(game: Game, to: { x: number; y: number }, isDone: () => boolean, seconds = 6): boolean {
  const { top } = game.world;
  for (let i = 0; i < seconds * 120; i++) {
    const [dx, dy] = [to.x - top.x, to.y - top.y];
    const away = Math.hypot(dx, dy) || 1;
    game.tick({ ...NO_INTENT, x: dx / away, y: dy / away });
    if (isDone()) return true;
  }
  return false;
}
const beside = (at: { x: number; y: number }, off = 170): { x: number; y: number } => {
  const far = Math.hypot(at.x, at.y);
  return { x: (at.x / far) * (far - off), y: (at.y / far) * (far - off) };
};

test('every land has a place and a gate at home, and its own slice of colour', () => {
  assert.deepEqual(SEATS.map(({ land }) => land).sort(), [...LANDS].sort());
  SEATS.forEach((seat, i) => {
    assert.equal(sliceOf(seat.x, seat.y), i);
    assert.equal(sliceOf(seat.gate.x, seat.gate.y), i);
    assert.ok(Math.abs(HOME_LAND.tintAt(seat.x, seat.y) - seat.tint) < 0.35, seat.land);
  });
  assert.equal(sliceOf(0, 500), -1);
});

test('only the slices of the freed have colour', () => {
  const { world } = open({ freed: ['white'], open: ['white', 'garden'] });
  const { paint } = world;
  const { x0, y0 } = HOME_LAND.bounds;
  const at = ({ x, y }: { x: number; y: number }): number =>
    paint.amount[Math.floor((y - y0) / 32) * paint.columns + Math.floor((x - x0) / 32)]!;
  for (const seat of SEATS) assert.equal(at(seat), seat.land === 'white' ? 1 : 0);
});

for (const seat of SEATS)
  test(`the one from ${seat.land} plays with you, and you come down on your feet`, () => {
    const { game, world, home } = open();
    Object.assign(world.top, beside(seat));
    const it = home.residents.find((each) => each.seat === seat)!;
    assert.ok(rollAt(game, seat, () => it.since < 0.1));
    for (let i = 0; i < 360; i++) game.tick(NO_INTENT);
    const { top } = world;
    assert.equal(top.lift, 0);
    assert.ok(outside(top.x, top.y) < -20, 'on the floor');
    assert.ok(Math.hypot(top.x - seat.x, top.y - seat.y) > 95, 'not inside anybody');
    assert.equal(top.blades.filter(Boolean).length, 6);
  });

test('an open gate takes you to its land, a shut one only rattles', () => {
  const seat = SEATS[2]!;
  const inside = open();
  Object.assign(inside.world.top, beside(seat.gate));
  assert.ok(rollAt(inside.game, seat.gate, () => inside.home.entered === seat.land));
  const shut = open({ freed: [], open: ['garden'] });
  Object.assign(shut.world.top, beside(seat.gate));
  assert.equal(
    rollAt(shut.game, seat.gate, () => shut.home.entered !== undefined, 2),
    false,
  );
  assert.ok(shut.home.gates[2]!.since < 2, 'it rattled');
});

test('the cushions throw you to each other over the pond', () => {
  const { game, world, home } = open();
  Object.assign(world.top, { x: CUSHIONS[0]!.x, y: CUSHIONS[0]!.y + 90 });
  assert.ok(rollAt(game, CUSHIONS[0]!, () => home.cushions[0]!.held >= 0));
  let most = 0;
  let isOver = false;
  for (let i = 0; i < 400; i++) {
    game.tick(NO_INTENT);
    most = Math.max(most, world.top.lift);
    isOver ||= Math.hypot(world.top.x - CUSHIONS[1]!.x, world.top.y - CUSHIONS[1]!.y) < 20;
  }
  assert.ok(most > 180);
  assert.ok(isOver);
});

test('the bells go up the scale from west to east', () => {
  const { game, world, home } = open();
  const heard: number[] = [];
  BELLS.forEach((bell, i) => {
    Object.assign(world.top, { ...beside(bell, 70), vx: 0, vy: 0, groove: -1, lift: 0 });
    game.takeEvents();
    assert.ok(rollAt(game, bell, () => home.bells[i]!.since < 0.05, 2));
    heard.push(game.takeEvents().find(({ type }) => type === 'chime')!.n!);
  });
  assert.deepEqual(heard, [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('wherever you are sent there is room to stand', () => {
  for (let x = -800; x <= 800; x += 90)
    for (let y = -800; y <= 800; y += 90) {
      const at = roomNear({ x, y });
      assert.ok(Math.hypot(at.x, at.y) < 640);
      for (const seat of SEATS) assert.ok(Math.hypot(at.x - seat.x, at.y - seat.y) > 104, `${x} ${y}`);
    }
});

test('five minutes of rolling about at random: always on the island, whole, and the marbles with you', () => {
  const { game, world, home } = open();
  let seed = 5;
  const next = (): number => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  let intent: Intent = NO_INTENT;
  let plays = 0;
  for (let i = 0; i < 300 * 120; i++) {
    if (i % 50 === 0) {
      const angle = next() * 7;
      intent = {
        x: Math.cos(angle),
        y: Math.sin(angle),
        shoot: next() < 0.2,
        hold: next() < 0.2,
        dash: next() < 0.3,
      };
    }
    game.tick(intent);
    plays += game.takeEvents().filter(({ type }) => type === 'toss' || type === 'chime').length;
    // Through a gate and straight back.
    if (home.entered) {
      home.entered = undefined;
      Object.assign(world.top, { x: 0, y: 290 });
    }
    assert.ok(outside(world.top.x, world.top.y) < 1);
    assert.equal(world.top.down, -1);
    for (const { x, y } of home.marbles) assert.ok(outside(x, y) < 1 && Number.isFinite(x));
  }
  assert.ok(plays > 40, `${plays}`);
  assert.equal(world.top.blades.filter(Boolean).length, 6);
  assert.equal(world.phase, 'play');
});

test('nobody comes home with a hole in what they wear', () => {
  for (const { country } of PLACES) {
    const { creature } = soul(country);
    for (const coat of (creature as { coats?: unknown[] }).coats ?? []) assert.ok(coat, country.land.id);
  }
  // Whoever wakes them has to come home again.
  open();
});

test('a rival who has moved in takes a knock, pays it back once, and goes home again', () => {
  const { game, world, home } = open({
    ...everybody,
    lodgers: [
      { land: 'white', who: 'pip' },
      { land: 'garden', who: 'posy' },
    ],
  });
  assert.equal(home.lodgers.length, 2);
  for (const it of home.lodgers) {
    assert.ok(
      rollAt(game, it, () => it.since < 0.05, 8),
      it.who,
    );
    assert.ok(it.owes);
    let clashes = 0;
    game.takeEvents();
    for (let i = 0; i < 9 * 120; i++) {
      game.tick(NO_INTENT);
      clashes += game.takeEvents().filter(({ type }) => type === 'clash').length;
      assert.ok(outside(it.x, it.y) <= 0, it.who);
    }
    assert.ok(clashes <= 4, `${it.who} clashed ${clashes} times`);
    assert.ok(Math.hypot(it.x - it.spot.x, it.y - it.spot.y) < 130, it.who);
    assert.equal(world.top.lift, 0);
  }
});
