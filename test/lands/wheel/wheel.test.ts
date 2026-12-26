import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_INTENT } from '../../../src/engine/model/index.ts';
import { TICK, fire } from '../../../src/engine/sim/index.ts';
import { WHEEL_LAND, isOn, lumpsWheel, thickAt } from '../../../src/lands/wheel/sim/index.ts';
import { houseGame, lumpBot, lumpGame, play, runRound } from './support.ts';

const TURN = WHEEL_LAND.hollows[0]!;

test('running round a wheel turns it, and then everybody on it flies', () => {
  const game = houseGame();
  const { world, works } = game;
  const wheel = works.wheels[1]!;
  const riders = world.foes.filter((foe) => isOn(wheel, foe.x, foe.y));
  assert.ok(riders.length >= 4);
  const before = riders.map(({ life }) => life);
  Object.assign(world.top, { x: TURN.x, y: TURN.y + 442, safe: 99 });
  let first = -1;
  for (let i = 0; i < 6 / TICK && first < 0; i++) {
    game.tick(runRound(game, TURN.x, TURN.y, 442, 1));
    const whirl = game.takeEvents().find(({ type }) => type === 'whirl');
    if (whirl) first = i * TICK;
  }
  assert.ok(first > 1 && first < 4, `${first}`);
  assert.ok(riders.every(({ life }, i) => life < before[i]!));
  assert.ok(riders.filter(({ kind }) => kind === 'rival').every(({ mood }) => mood === 'dizzy'));
  // Left alone it calms down again.
  play(game, 6, () => NO_INTENT);
  assert.ok(Math.abs(wheel.speed) < 0.6);
});

test('a clinger holds the wheel, and one dash takes it off', () => {
  const game = houseGame();
  const { world, works } = game;
  const wheel = works.wheels[1]!;
  world.foes = world.foes.filter(({ id }) => id === -430);
  const clinger = world.foes[0]!;
  Object.assign(clinger, { x: TURN.x + 200, y: TURN.y });
  clinger.home = { x: clinger.x, y: clinger.y };
  Object.assign(world.top, { x: TURN.x, y: TURN.y + 442, safe: 99 });
  play(game, 5, () => runRound(game, TURN.x, TURN.y, 442, 1));
  assert.ok(wheel.share < 0.7 && !game.takeEvents().some(({ type }) => type === 'whirl'));
  Object.assign(world.top, { x: clinger.x - 90, y: clinger.y, vx: 0, vy: 0, groove: -1, dashRest: 0 });
  let i = 0;
  play(game, 0.3, () => ({ ...NO_INTENT, x: 1, dash: i++ === 0 }));
  assert.ok(clinger.life <= 0 && !world.foes.includes(clinger));
});

test('geared wheels turn against each other', () => {
  const game = houseGame();
  play(game, 0.1, () => NO_INTENT);
  const [middle, left] = [game.works.wheels[2]!, game.works.wheels[3]!];
  assert.ok(middle.speed * left.speed < 0);
  assert.ok(Math.abs(middle.speed * middle.r + left.speed * left.r) < 1);
});

test('leaning on the coil shaves it like a lathe, and it is smoothed over again', () => {
  const game = lumpGame();
  const { world, works, lump } = game;
  const coil = works.coils[0]!;
  Object.assign(world.top, { x: 0, y: 245, safe: 99 });
  const sum = (): number => coil.thick.reduce((a, b) => a + b, 0);
  const whole = sum();
  play(game, 1.2, () => {
    const { top } = world;
    const away = Math.hypot(top.x, top.y);
    // In and a little against the way it turns.
    return { ...NO_INTENT, x: -top.x / away + top.y / away, y: -top.y / away - top.x / away };
  });
  const shaved = sum();
  assert.ok(shaved < whole - 4, `${whole} ${shaved}`);
  assert.ok(game.takeEvents().some(({ type }) => type === 'carve'));
  Object.assign(world.top, { x: 0, y: 880, vx: 0, vy: 0, safe: 99 });
  for (let i = 0; i < 12 / TICK; i++) {
    lump.since = 0;
    world.top.safe = 9;
    game.tick(NO_INTENT);
  }
  assert.ok(sum() > shaved + 1);
});

test('bolts cut a hole you can shoot through, and only there', () => {
  const game = lumpGame();
  const { world, works } = game;
  play(game, 1, () => NO_INTENT);
  game.lump.mood = 'turning';
  world.boss.mood = 'awake';
  const { life } = world.boss;
  const shoot = (): void => {
    fire(world, 'bolt', 0, 320, -Math.PI / 2, 1150);
    lumpsWheel(works).speed = lumpsWheel(works).rest = 0;
    game.lump.since = 0;
    play(game, 0.3, () => NO_INTENT);
  };
  shoot();
  assert.equal(world.boss.life, life);
  for (let i = 0; i < 9; i++) shoot();
  assert.ok(world.boss.life < life);
  assert.ok(thickAt(works.coils[0]!, -Math.PI / 2, lumpsWheel(works).turn) > 0.8);
});

test('Lump can be beaten, by running round it, and not in a moment', () => {
  for (const seed of [1, 2, 3]) {
    const game = lumpGame(seed);
    play(game, 300, lumpBot);
    assert.equal(game.world.phase, 'won');
    assert.ok(game.world.time > 40, `${game.world.time}`);
  }
});

test('whatever you press, you are never stuck and nothing breaks', () => {
  for (const seed of [4, 5]) {
    const game = houseGame(seed);
    const { world } = game;
    const spots = [
      { x: 640, y: 8060 },
      { x: 420, y: 4820 },
      { x: -450, y: 2640 },
      { x: 0, y: 260 },
      { x: 0, y: 150 },
    ];
    let roll = seed;
    let hands = NO_INTENT;
    for (const spot of spots) {
      Object.assign(world.top, { ...spot, down: -1 });
      world.phase = 'play';
      for (let i = 0; i < 12 / TICK; i++) {
        roll = (roll * 1103515245 + 12345) % 2 ** 31;
        if (i % 40 === 0)
          hands = {
            x: Math.cos(roll),
            y: Math.sin(roll),
            shoot: roll % 3 === 0,
            hold: roll % 5 === 0,
            dash: roll % 4 === 0,
          };
        game.tick(hands);
        hands = { ...hands, dash: false };
        assert.ok(Number.isFinite(world.top.x + world.top.vx));
      }
      // From wherever that was, one way out always works.
      Object.assign(world.top, { safe: 99, down: -1, blades: [true, true, true, true, true, true] });
      const from = { x: world.top.x, y: world.top.y };
      let far = 0;
      for (const [x, y] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ] as const) {
        play(game, 0.7, () => ({ ...NO_INTENT, x, y }));
        far = Math.max(far, Math.hypot(world.top.x - from.x, world.top.y - from.y));
      }
      assert.ok(far > 120, `${far}`);
    }
  }
});
