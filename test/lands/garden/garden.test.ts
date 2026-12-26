import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Foe, GameEvent, Intent, World } from '../../../src/engine/model/index.ts';
import { NO_INTENT, outside } from '../../../src/engine/model/index.ts';
import { Game, TICK } from '../../../src/engine/sim/index.ts';
import {
  BUD,
  CUP,
  GARDEN,
  LAWN,
  ROUND,
  SNEEZER,
  blowAt,
  mindOf,
  toysOf,
} from '../../../src/lands/garden/sim/index.ts';
import type { Cup, Toys } from '../../../src/lands/garden/sim/index.ts';
import { budGame } from './support.ts';
import { walkThrough } from './wanderer.ts';

/** The garden with nobody in it, or with one thief. */
function alone(kind?: string, at = { x: 0, y: 0 }): { game: Game; world: World; toys: Toys; foe: Foe } {
  const game = new Game(5, GARDEN);
  game.start();
  const { world } = game;
  const foe = world.foes.find((it) => it.kind === kind)!;
  world.foes = foe ? [foe] : [];
  if (foe) Object.assign(foe, { ...at, home: { ...at }, life: foe.life, since: 0 });
  world.stalks.length = world.drops.length = 0;
  return { game, world, toys: toysOf(world), foe };
}

function run(game: Game, seconds: number, hands: () => Partial<Intent> = () => ({})): GameEvent[] {
  const events: GameEvent[] = [];
  for (let t = 0; t < seconds; t += TICK) {
    game.tick({ ...NO_INTENT, ...hands() });
    events.push(...game.takeEvents());
  }
  return events;
}
const place = ({ top }: World, x: number, y: number, vx = 0, vy = 0): void => {
  Object.assign(top, { x, y, vx, vy, safe: 0, dashRest: 0, aim: Math.atan2(vy, vx) });
};

test('Everything in the garden stands on its floor, and every flower throws you onto floor, whichever way you push', () => {
  const { world, toys } = alone();
  const { bounds, stalks, rests, hollows, grooves } = GARDEN.land;
  for (const n of Object.values(bounds)) assert.ok(Number.isInteger(n / 32));
  for (const [x, y] of stalks) assert.ok(outside(x, y) < -20, `stalk ${x}, ${y}`);
  for (const { x, y } of [...rests, ...hollows, ...hollows.map(({ to }) => to)])
    assert.ok(outside(x, y) < -40, `${x}, ${y}`);
  for (const { x, y, r } of grooves)
    for (let a = 0; a < 7; a += 0.3)
      assert.ok(outside(x + Math.cos(a) * r, y + Math.sin(a) * r) < -30, `groove at ${x}, ${y}`);
  for (const born of [...GARDEN.first, ...GARDEN.second.flat()]) {
    assert.ok(born.id <= -200 && born.id > -300);
    assert.ok(outside(born.x, born.y) < -26, `${born.id}`);
  }
  const ids = [...GARDEN.first, ...GARDEN.second.flat()].map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  for (const cup of toys.cups) {
    assert.ok(outside(cup.x, cup.y) < -60, `flower ${cup.x}, ${cup.y}`);
    for (const { x, y } of stalks.map(([x, y]) => ({ x, y })))
      assert.ok(Math.hypot(cup.x - x, cup.y - y) > 90, `stalk in the flower ${cup.x}, ${cup.y}`);
  }
  for (const wind of toys.winds)
    for (const { x, y } of wind.points) assert.ok(outside(x, y) < -50, `wind ${x}, ${y}`);
  assert.equal(world.top.lift, 0);
});

test('Roll into a flower: it holds you no longer than a blink and throws you the way you push', () => {
  const { toys } = alone();
  toys.cups.forEach((which, i) => {
    if (which.isRim) return;
    for (let k = 0; k < 8; k++) {
      const { game, world, toys } = alone();
      const cup = toys.cups[i]!;
      const at = (k / 8) * Math.PI * 2;
      const push = { x: Math.cos(at), y: Math.sin(at) };
      place(world, cup.x - push.x * 30, cup.y - push.y * 30, push.x * 500, push.y * 500);
      let held = 0;
      let high = 0;
      const events: GameEvent[] = [];
      for (let t = 0; t < 2 && !events.some(({ type }) => type === 'land'); t += TICK) {
        events.push(...run(game, TICK, () => push));
        if (cup.held >= 0) held += TICK;
        high = Math.max(high, world.top.lift);
      }
      assert.ok(
        events.some(({ type }) => type === 'land'),
        `flower ${i} way ${k} never let you down`,
      );
      assert.ok(held < 0.16);
      assert.ok(high > 150);
      assert.ok(outside(world.top.x, world.top.y) < -20, `flower ${i} way ${k}`);
      assert.equal(world.top.lift, 0);
    }
  });
});

test('The first flower throws you over the hedge into the next groove, hands off', () => {
  const { game, world, toys } = alone();
  const [cup] = toys.cups as [Cup];
  place(world, cup.x, cup.y + 60, 0, -480);
  let crossed = false;
  const events = run(game, 1.6, () => {
    crossed ||= outside(world.top.x, world.top.y) > 0;
    return {};
  });
  assert.ok(events.some(({ type }) => type === 'land'));
  assert.ok(crossed, 'it goes over a hedge');
  assert.ok(world.top.y < 7600);
});

test('Up, then right: the first flower, the first wind and the second flower lead you onto the first puffball', () => {
  const game = new Game(5, GARDEN);
  game.start();
  const { world } = game;
  const events: GameEvent[] = [];
  while (world.time < 9 && world.foes.some(({ id }) => id === -201)) {
    const isOver = events.some(({ type }) => type === 'land');
    events.push(...run(game, TICK, () => (isOver ? { x: 1 } : { y: -1 })));
  }
  assert.ok(world.time < 9, 'you never came down on it');
  assert.ok(events.filter(({ type }) => type === 'land').length === 2);
});

test('The spring of the bells throws you onto the terrace, into its flower and up into the next wind, hands off', () => {
  const { game, world, toys } = alone();
  world.clearedAt[0] = 0;
  const bells = GARDEN.land.hollows[0]!;
  run(game, 1.3);
  place(world, bells.x, bells.y);
  let isCarried = false;
  const events = run(game, 4.5, () => {
    isCarried ||= toys.isRiding && toys.inside === 1;
    return {};
  });
  for (const wanted of ['spring', 'toss', 'land'])
    assert.ok(
      events.some(({ type }) => type === wanted),
      wanted,
    );
  assert.ok(isCarried);
});

test('Push back out of a flower and you stay on the ground', () => {
  const { game, world, toys } = alone();
  const [cup] = toys.cups as [Cup];
  place(world, cup.x, cup.y + 50, 0, -480);
  const events = run(game, 0.5, () => (cup.held >= 0 || cup.rest > 0 ? { y: 1 } : { y: -1 }));
  assert.ok(events.some(({ type }) => type === 'cup'));
  assert.ok(!events.some(({ type }) => type === 'toss'));
  assert.ok(world.top.vy > 0);
});

test('Refuse a flower and roll back into its middle: it takes you again, without your leaving it first', () => {
  const { game, world, toys } = alone();
  const [cup] = toys.cups as [Cup];
  place(world, cup.x, cup.y);
  Object.assign(cup, { rest: 0.2, isLeft: false });
  let farthest = 0;
  const events = run(game, 1.5, () => {
    farthest = Math.max(farthest, toys.flight ? 0 : Math.hypot(world.top.x - cup.x, world.top.y - cup.y));
    return cup.isLeft || cup.held >= 0 ? { y: -1 } : { y: 0.3 };
  });
  assert.ok(events.some(({ type }) => type === 'toss'));
  assert.ok(farthest < CUP.r + 26, `rolled ${farthest} away`);
});

test('In the air nothing touches you, and a dash is a dive onto the thief below', () => {
  const { game, world, toys, foe } = alone('rival');
  const cup = toys.cups[3]!;
  Object.assign(foe, { x: cup.x - 380, y: cup.y, home: { x: cup.x - 380, y: cup.y }, life: 12 });
  place(world, cup.x, cup.y, -300, 0);
  const events = run(game, 0.45, () => ({ x: -1 }));
  assert.ok(world.top.lift > 100);
  events.push(...run(game, 0.3, () => ({ x: -1, dash: world.top.lift > 100 })));
  assert.ok(events.some(({ type, size }) => type === 'land' && size === 1));
  assert.ok(foe.life <= 12 - CUP.diveHit);
  assert.equal(foe.mood, 'dizzy');
  assert.ok(world.top.blades.every(Boolean));
});

test('A wind carries you round its bends, and pushing against it wins at once', () => {
  const { game, world, toys } = alone();
  const wind = toys.winds[2]!;
  const from = wind.points[0]!;
  place(world, from.x, from.y);
  run(game, 0.5);
  const { top } = world;
  assert.ok(Math.hypot(top.vx, top.vy) > 700);
  // Hands off, it still has you after a good part of the way round.
  run(game, 2);
  assert.ok(blowAt(wind, top.x, top.y), 'it lost you');
  assert.ok(Math.abs(Math.hypot(top.x - ROUND.x, top.y - ROUND.y) - 470) < 80);
  // Against it: you stop and roll back as fast as on open ground.
  const { tx, ty } = blowAt(wind, top.x, top.y)!;
  run(game, 0.45, () => ({ x: -tx, y: -ty }));
  assert.ok(top.vx * tx + top.vy * ty < -200);
  assert.equal(toys.isRiding, false);
});

test('Shots follow the wind round a hill, and pellets do too', () => {
  for (const kind of ['bolt', 'pellet'] as const) {
    const { game, world, toys } = alone();
    place(world, ROUND.x, ROUND.y - 1400);
    const wind = toys.winds[2]!;
    const { x, y, tx, ty } = wind.points[0]!;
    const speed = kind === 'bolt' ? 1150 : 290;
    world.shots.push({ id: 1e6, kind, x, y, vx: tx * speed, vy: ty * speed, r: 9, life: 1, age: 0 });
    const [shot] = world.shots;
    run(game, kind === 'bolt' ? 0.8 : 1.6);
    const at = Math.atan2(shot!.y - ROUND.y, shot!.x - ROUND.x);
    assert.ok(Math.abs(at) > 0.9, `${kind} has gone round`);
    assert.ok(Math.abs(Math.hypot(shot!.x - ROUND.x, shot!.y - ROUND.y) - 470) < 110, kind);
  }
});

test('A shot that crosses a wind flies straight on', () => {
  const { game, world, toys } = alone();
  const { x, y, tx, ty } = toys.winds[2]!.points[0]!;
  place(world, ROUND.x, ROUND.y - 1400);
  const shot = { x: x - ty * -150, y: y + tx * -150, vx: -ty * 1150, vy: tx * 1150 };
  world.shots.push({ id: 1e6, kind: 'bolt', ...shot, r: 9, life: 1, age: 0 });
  const [bolt] = world.shots;
  run(game, 0.2);
  assert.ok(bolt!.vx * -ty + bolt!.vy * tx > 1149);
});

test('Bolts only tickle a puffball. Come down on it from above and it bursts', () => {
  const { game, world, foe, toys } = alone('sneezer', { x: LAWN.x, y: LAWN.y });
  Object.assign(foe, { rest: 99 });
  place(world, LAWN.x, LAWN.y + 300);
  const life = foe.life;
  const events = run(game, 0.5, () => ({ y: -0.01, shoot: true }));
  assert.equal(foe.life, life);
  events.push(...run(game, 3, () => ({ shoot: true })));
  assert.ok(events.some(({ type }) => type === 'sneeze'));

  const cup = toys.cups.at(-5)!;
  const next = alone('sneezer', { x: LAWN.x - 100, y: LAWN.y - 100 });
  place(next.world, cup.x, cup.y, -1, -1);
  const seen = run(next.game, 1.2, () => {
    const { top } = next.world;
    const [x, y] = [next.foe.x - top.x, next.foe.y - top.y];
    return { x, y, dash: top.lift > 60 };
  });
  assert.ok(seen.some(({ type }) => type === 'foe-burst'));
});

test('A sneeze is warned of, blows you off, and far enough away it does nothing', () => {
  for (const away of [200, SNEEZER.blows + 120]) {
    const { game, world, foe } = alone('sneezer', { x: LAWN.x, y: LAWN.y });
    foe.since = 99;
    // Not looking at it from inside its hollow's rules: only the sneeze itself is tried.
    foe.mood = 'warning';
    foe.since = 0;
    foe.angle = 0;
    place(world, LAWN.x - away, LAWN.y);
    const events = run(game, SNEEZER.warn + 0.05);
    assert.ok(events.some(({ type }) => type === 'sneeze'));
    if (away === 200) assert.ok(world.top.vx < -400);
    else assert.equal(world.top.vx, 0);
  }
});

test('Shut, a gardener takes no harm. Knocked into a flower it lands on its back, and then it does', () => {
  const { game, world, foe, toys } = alone('gardener');
  const cup = toys.cups[8]!;
  Object.assign(foe, { x: cup.x + 260, y: cup.y, home: { x: cup.x + 260, y: cup.y }, rest: 99 });
  place(world, foe.x + 160, foe.y);
  const life = foe.life;
  run(game, 0.5, () => ({ x: -0.2, shoot: true }));
  assert.equal(foe.life, life);
  place(world, foe.x + 80, foe.y);
  let hasDashed = false;
  const events = run(game, 0.9, () => ({ x: -1, dash: !hasDashed && (hasDashed = true) }));
  assert.ok(events.some(({ type }) => type === 'toss'));
  assert.equal(foe.mood, 'dizzy');
  assert.ok(mindOf(toys, foe.id).tossed >= 0);
  place(world, foe.x + 200, foe.y);
  run(game, 0.4, () => ({ x: -0.2, shoot: true }));
  assert.ok(foe.life < life);
});

test('A kite hangs over your bolts. From inside its wind they reach it, and so do you', () => {
  const { game, world, foe, toys } = alone('kite', { x: ROUND.x + 470, y: ROUND.y });
  run(game, 0.3);
  place(world, ROUND.x + 690, foe.y);
  Object.assign(world.top, { aim: Math.PI });
  const life = foe.life;
  for (let i = 0; i < 10; i++) {
    world.shots.push({
      id: 1e6 + i,
      kind: 'bolt',
      x: foe.x + 60,
      y: foe.y,
      vx: -1150,
      vy: 0,
      r: 9,
      life: 1,
      age: 0.1,
    });
    run(game, 0.1);
  }
  assert.equal(foe.life, life);
  const wind = toys.winds[2]!;
  const at = Math.atan2(foe.y - ROUND.y, foe.x - ROUND.x) - 0.8;
  place(world, ROUND.x + Math.cos(at) * 470, ROUND.y + Math.sin(at) * 470);
  assert.ok(blowAt(wind, world.top.x, world.top.y));
  const events = run(game, 1.4);
  assert.ok(events.some(({ type }) => type === 'foe-burst'));
  assert.ok(world.top.blades.every(Boolean));
});

test('A flower at the rim throws you over the shut petals onto its head, and it flies open', () => {
  const game = budGame();
  game.start();
  const { world, flower } = game;
  const toys = toysOf(world);
  place(world, 0, 590);
  run(game, 0.05);
  const cup = toys.cups.find(({ isRim }) => isRim)!;
  assert.ok(cup.isOpen);
  const away = Math.hypot(cup.x, cup.y);
  place(world, cup.x, cup.y, (-cup.x / away) * 400, (-cup.y / away) * 400);
  const life = world.boss.life;
  let mood = '';
  const events = run(game, 1.3, () => {
    if (!mood && world.boss.life < life) mood = flower.mood;
    return {};
  });
  assert.ok(events.some(({ type }) => type === 'ram'));
  assert.ok(world.boss.life <= life - BUD.pounce);
  assert.equal(mood, 'open');
  assert.ok(world.top.blades.every(Boolean), 'and it does not hurt');
});

test('You roll out to a flower at the rim, push back at the Bud, and it throws you there: that is no refusal', () => {
  const game = budGame();
  game.start();
  const { world, flower } = game;
  place(world, 0, 590);
  run(game, 0.05);
  for (const cup of toysOf(world).cups.filter(({ isRim }) => isRim)) {
    Object.assign(flower, { mood: 'shut', since: 0 });
    run(game, 0.02);
    const away = Math.hypot(cup.x, cup.y);
    const out = { x: cup.x / away, y: cup.y / away };
    place(world, cup.x - out.x * 80, cup.y - out.y * 80, out.x * 500, out.y * 500);
    const events = run(game, 1.4, () => (cup.held >= 0 || world.top.lift ? { x: -out.x, y: -out.y } : out));
    // Pushing on towards it does not carry you past it either.
    assert.ok(events.some(({ type }) => type === 'ram'));
  }
});

test('The flowers at the rim stand open while it is shut, and fold while it lies open', () => {
  const game = budGame();
  game.start();
  const { world, flower } = game;
  const rim = toysOf(world).cups.filter(({ isRim }) => isRim);
  for (let i = 0; i < 1200; i++) {
    place(world, 0, 700);
    run(game, TICK);
    const isShut = flower.mood === 'shut' || flower.mood === 'swelling';
    assert.ok(rim.every(({ isOpen }) => isOpen === isShut));
  }
});

test('Going round and round and only shooting gets you hurt again and again', () => {
  const game = budGame();
  game.start();
  const { world } = game;
  let hurts = 0;
  for (let t = 0; t < 60; t += TICK) {
    const { x, y } = world.top;
    const away = Math.hypot(x, y);
    const out = Math.max(-1, Math.min(1, (500 - away) / 60));
    const events = run(game, TICK, () => ({
      x: (x / away) * out - (y / away) * 0.75,
      y: (y / away) * out + (x / away) * 0.75,
      shoot: true,
    }));
    hurts += events.filter(({ type }) => type === 'hurt').length;
  }
  assert.ok(hurts >= 5, `${hurts}`);
  assert.ok(world.boss.wounds < 3, 'and it takes its time');
});

test('Standing in its bowl and shooting makes you fall: your blades do not simply roll back to you', () => {
  const game = budGame();
  game.start();
  const events = run(game, 60, () => ({ shoot: true }));
  assert.ok(events.some(({ type }) => type === 'topple'));
});

test('A throw at a thief finds him although you go on pushing', () => {
  const { game, world, toys, foe } = alone('sneezer');
  const cup = toys.cups[3]!;
  const at = { x: cup.x - 480, y: cup.y + 60 };
  Object.assign(foe, { ...at, home: at });
  place(world, cup.x, cup.y, -500, 0);
  const events = run(game, 1.3, () => ({ x: -1 }));
  assert.ok(events.some(({ type }) => type === 'foe-burst'));
});

test('Its great sigh is warned of, carries you to the rim, and pushing towards it holds', () => {
  for (const isFirm of [false, true]) {
    const game = budGame();
    game.start();
    const { world, flower } = game;
    world.boss.wounds = 2;
    place(world, 0, 590);
    run(game, 0.05);
    Object.assign(flower, { mood: 'shut', since: 0 });
    place(world, 0, 440);
    const events = run(game, BUD.sighAt + BUD.sighWarn - 0.05, () => (place(world, 0, 440), {}));
    assert.ok(events.some(({ type }) => type === 'puff'));
    assert.ok(!events.some(({ type }) => type === 'sneeze'));
    run(game, 0.45, () => (isFirm ? { y: -0.5 } : {}));
    if (isFirm) assert.ok(world.top.y < 430);
    else assert.ok(world.top.y > 540, `${world.top.y}`);
  }
});

test('Skilled and new hands both walk the whole garden and free the Bud', () => {
  for (const [hands, seeds, most] of [
    ['skilled', [1, 2, 3], 240],
    ['newcomer', [1, 2, 3], 480],
  ] as const)
    for (const seed of seeds) {
      const { wonAt, hurts, topples, hollows, woke, stuck, counts } = walkThrough(hands, seed, most);
      console.log(
        `${hands} ${seed}: ${wonAt.toFixed(0)} s, hollows ${hollows.join(' ')}, Bud ${(wonAt - woke).toFixed(0)} s, ` +
          `hurts ${hurts}, falls ${topples}, thrown ${counts.land ?? 0} times`,
      );
      assert.ok(wonAt > 0, `${hands} ${seed} never freed it`);
      assert.equal(hollows.length, 3);
      assert.ok(stuck < 6);
    }
});

test('Only walking and shooting gets you there too, but it costs far more and is worth far less', () => {
  const sum = (hands: 'skilled' | 'lazy'): { hurts: number; points: number } => {
    const all = [1, 2, 3].map((seed) => walkThrough(hands, seed, 420));
    for (const { wonAt } of all) assert.ok(wonAt > 0, `${hands} hands never win`);
    return {
      hurts: all.reduce((many, { hurts }) => many + hurts, 0),
      points: all.reduce((many, { game }) => many + game.world.score.points, 0),
    };
  };
  const [skilled, lazy] = [sum('skilled'), sum('lazy')];
  console.log(`# skilled ${JSON.stringify(skilled)}, lazy ${JSON.stringify(lazy)}`);
  assert.ok(lazy.hurts > skilled.hurts * 4 + 10, 'shooting alone is as safe as playing');
  assert.ok(skilled.points > lazy.points * 1.4, 'shooting alone is worth as much as playing');
});

test('Hands that push anything at all are never stuck', () => {
  for (const seed of [1, 2, 3]) {
    const game = new Game(seed, GARDEN);
    game.start();
    const { world } = game;
    let state = seed * 991;
    const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0), state / 2 ** 32);
    const rests = GARDEN.land.rests;
    let push: Partial<Intent> = {};
    let [x, y, since] = [0, 0, 0];
    for (let i = 0; i < 120 * 160; i++) {
      // Every twenty seconds somewhere else.
      if (i % 2400 === 0) Object.assign(world.top, rests[(i / 2400 + seed) % rests.length]!);
      if (i % 50 === 0)
        push = { x: random() * 2 - 1, y: random() * 2 - 1, shoot: random() < 0.5, hold: random() < 0.2 };
      game.tick({ ...NO_INTENT, ...push, dash: random() < 0.015 });
      const { top } = world;
      assert.ok(Number.isFinite(top.x + top.y + top.vx + top.vy + top.lift));
      if (!top.lift && world.thrown < 0) assert.ok(outside(top.x, top.y) < 1);
      since += TICK;
      if (Math.hypot(top.x - x, top.y - y) > 50 || top.down >= 0) [x, y, since] = [top.x, top.y, 0];
      assert.ok(since < 7, `stuck at ${Math.round(x)}, ${Math.round(y)}`);
    }
  }
});

test('The same hands walk the same way twice, also with another garden in between', () => {
  const once = walkThrough('skilled', 4, 40);
  walkThrough('newcomer', 9, 5);
  const twice = walkThrough('skilled', 4, 40);
  assert.deepEqual(once.game.world.top, twice.game.world.top);
  assert.deepEqual(once.counts, twice.counts);
});
