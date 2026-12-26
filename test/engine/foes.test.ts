import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Foe, GameEvent, Intent, Shot } from '../../src/engine/model/index.ts';
import { HOLLOWS, NO_INTENT, START, outside } from '../../src/engine/model/index.ts';
import { enter, FOES, Game, HOLLOW, TICK, thievesIn } from '../../src/engine/sim/index.ts';
import { brawl } from './support/brawler.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

enter(WHITE);

const SECOND = WHITE.second;

function stage(...ids: number[]) {
  const game = new Game(3, WHITE);
  game.start();
  const { world } = game;
  if (ids.length) world.foes = world.foes.filter(({ id }) => ids.includes(id));
  world.stalks.length = world.drops.length = 0;
  const events: GameEvent[] = [];
  const run = (seconds: number, intent: Partial<Intent> = {}, each?: () => void): void => {
    for (let t = 0; t < seconds; t += TICK) {
      game.tick({ ...NO_INTENT, ...intent });
      events.push(...game.takeEvents());
      each?.();
    }
  };
  const count = (type: GameEvent['type']): number => events.filter((event) => event.type === type).length;
  const find = (id: number): Foe => world.foes.find((foe) => foe.id === id)!;
  return { game, world, top: world.top, events, run, count, find };
}

const shot = (kind: Shot['kind'], x: number, y: number, vx: number, vy: number): Shot => {
  return { id: 9000 + Math.round(x), kind, x, y, vx, vy, r: 13, life: 1, age: 0 };
};

test('every thief stands on the land, those of a second wave too, and nobody shares a name', () => {
  const { world } = stage();
  const second = SECOND.flat();
  for (const { x, y, id } of [...world.foes, ...second]) assert.ok(outside(x, y) < -40, `${id}`);
  const ids = [...world.foes, ...second].map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  SECOND.forEach((wave, i) => {
    const { x, y } = HOLLOWS[i]!;
    for (const born of wave) assert.ok(Math.hypot(born.x - x, born.y - y) < HOLLOW.r);
  });
});

test('nothing attacks you on the shore, however long you stay', () => {
  const { top, run, count } = stage();
  run(8);
  run(1, { x: -1 });
  run(1, { x: 1, y: -0.2 });
  assert.ok(top.y > START.y - FOES.shore);
  assert.equal(count('foe-warn') + count('hurt'), 0);
});

for (const [which, hollow] of HOLLOWS.entries())
  test(`hollow ${which}: they see you all at once, and never more attack together than may`, () => {
    const { world, top, events, run, count } = stage();
    world.shots.length = 0;
    Object.assign(top, { x: hollow.x + 60, y: hollow.y + 230 });
    run(TICK);
    assert.equal(count('foe-notice'), 1);
    assert.equal(count('foe-warn'), 0, 'they look up before they attack');
    const at: number[] = [];
    let most = 0;
    run(9, {}, () => {
      top.safe = 0.5;
      const near = world.foes.filter(
        ({ home }) => Math.hypot(home.x - hollow.x, home.y - hollow.y) < HOLLOW.r,
      );
      most = Math.max(most, near.filter(({ mood }) => mood === 'warning' || mood === 'charging').length);
      if (events.splice(0).some(({ type }) => type === 'foe-warn')) at.push(world.time);
    });
    // The pair at Fern Lake answer each other, over and above the turns.
    assert.ok(most <= HOLLOWS[which]!.atOnce + (which === 2 ? 1 : 0), `${most} at once`);
    assert.ok(at.length >= 4, `only ${at.length} attacks in nine seconds`);
  });

test('when a hollow is down to its last thief the rest pop up, never under you, and they count', () => {
  const { world, top, run, count } = stage();
  const { x, y } = HOLLOWS[0]!;
  // Right on top of where one of them waits.
  Object.assign(top, { x: SECOND[0]![2]!.x, y: SECOND[0]![2]!.y });
  const before = thievesIn(world, 0);
  world.foes = world.foes.filter(({ id }) => id !== -110 && id !== -111 && id !== -112);
  assert.equal(thievesIn(world, 0), before - 3);
  world.foes.push({ ...world.foes[0]!, id: 7, home: { x, y }, x: x + 300, y, life: 1 });
  world.shots.push(shot('bolt', x + 300, y, 1, 0));
  run(TICK * 2);
  assert.equal(count('foe-rise'), SECOND[0]!.length);
  assert.equal(count('hollow'), 0);
  assert.equal(thievesIn(world, 0), 1 + SECOND[0]!.length);
  for (const foe of world.foes)
    if (foe.mood === 'rising') assert.ok(Math.hypot(foe.x - top.x, foe.y - top.y) > 120);
});

test('a pod swallows what you throw back, swells and bursts, and its seeds and the rest of the throw go on', () => {
  const { world, top, run, count, find } = stage(-110, -112);
  const [pod, rival] = [find(-110), find(-112)];
  Object.assign(top, { x: 180, y: 8600 });
  Object.assign(rival, { x: pod.x - 120, y: pod.y, rest: 9 });
  const life = rival.life;
  world.shots.push(shot('thrown', pod.x, pod.y + 60, 0, -900));
  run(0.1);
  assert.equal(pod.mood, 'stuffed');
  assert.equal(count('foe-gulp'), 1);
  // One more finds its mouth full, and turns to the neighbour.
  world.shots.push(shot('thrown', pod.x, pod.y + 60, 0, -900));
  run(0.25);
  assert.ok(rival.life < life && rival.mood === 'dizzy');
  run(FOES.stuffed);
  assert.equal(count('foe-burst'), 1);
  assert.ok(!world.foes.includes(pod));
});

test('a bearer stops bolts from the front, but not from behind, nor a throw, nor a dash', () => {
  const place = () => {
    const all = stage(-134);
    const bearer = all.find(-134);
    Object.assign(bearer, { x: 760, y: 1290, home: { x: 760, y: 1290 }, angle: 0, rest: 9 });
    Object.assign(all.top, { x: 1050, y: 1290 });
    return { ...all, bearer, whole: bearer.life };
  };
  const front = place();
  front.world.shots.push(shot('bolt', 850, 1290, -1000, 0));
  front.run(0.1);
  assert.equal(front.bearer.life, front.whole);
  assert.equal(front.count('foe-block'), 1);

  const behind = place();
  behind.world.shots.push(shot('bolt', 670, 1290, 1000, 0));
  behind.run(0.05);
  assert.equal(behind.bearer.life, behind.whole - 1);

  const thrown = place();
  thrown.world.shots.push(shot('thrown', 850, 1290, -1000, 0));
  thrown.run(0.1);
  assert.ok(thrown.bearer.life < thrown.whole && thrown.bearer.mood === 'dizzy');

  const dashed = place();
  Object.assign(dashed.top, { x: 860, y: 1290 });
  dashed.run(TICK, { x: -1, dash: true });
  dashed.run(0.1, { x: -1 });
  assert.ok(dashed.bearer.life < dashed.whole && dashed.bearer.mood === 'dizzy');
  // With its shield down, bolts count double.
  const { life } = dashed.bearer;
  dashed.world.shots.push(shot('bolt', dashed.bearer.x + 50, dashed.bearer.y, -1000, 0));
  dashed.run(0.05);
  assert.ok(dashed.bearer.life <= life - FOES.dizzyHit);
});

test('one thief dashed into another bowls it over, though it was not quite in line', () => {
  const { top, run, find } = stage(-117, -118);
  const [a, b] = [find(-117), find(-118)];
  Object.assign(a, { x: 465, y: 5430, home: { x: 465, y: 5430 }, rest: 9 });
  Object.assign(b, { x: 600, y: 5230, home: { x: 600, y: 5230 }, rest: 9 });
  Object.assign(top, { x: 465, y: 5540 });
  const before = b.life;
  run(TICK, { y: -1, dash: true });
  run(0.6, { y: -1 });
  assert.ok(b.life <= before - FOES.bowlHit, `${before} to ${b.life}`);
});

test('a charge that you sidestep leaves it dizzy, and its aim is fixed for the last moment', () => {
  const { top, run, find } = stage(-101);
  const rival = find(-101);
  Object.assign(rival, { x: 760, y: 1290, since: 2 });
  Object.assign(top, { x: 760, y: 1520 });
  run(FOES.warn - FOES.locked + 0.03);
  assert.equal(rival.mood, 'warning');
  const { angle } = rival;
  Object.assign(top, { x: 1000, y: 1390, safe: 9 });
  run(FOES.locked - 0.05);
  assert.equal(rival.angle, angle);
  run(FOES.charge + 0.1);
  assert.equal(rival.mood, 'dizzy');
});

test('a burst frightens the neighbours out of what they were about to do', () => {
  const { world, top, run, find } = stage(-117, -118);
  const [a, b] = [find(-117), find(-118)];
  Object.assign(top, { x: 465, y: 5900, safe: 9 });
  Object.assign(b, { mood: 'warning', since: 0.1 });
  a.life = 1;
  world.shots.push(shot('bolt', a.x, a.y, 0, 1));
  run(TICK * 2);
  assert.equal(b.mood, 'idle');
  assert.ok(b.fright > 0 && b.rest > 0);
});

test('a runner bolts along the road, and gives a blade back to whoever catches it', () => {
  for (const id of [-130, -131]) {
    const { world, top, run, count, find } = stage(id);
    const runner = find(id);
    const from = { ...runner.home };
    Object.assign(top, { x: from.x, y: from.y + 300 });
    top.blades[4] = false;
    for (let t = 0; t < 4; t += TICK)
      run(TICK, { x: runner.x - top.x, y: runner.y - top.y }, () =>
        assert.ok(outside(runner.x, runner.y) <= -runner.r + 0.1),
      );
    assert.equal(count('hurt'), 0);
    assert.ok(Math.hypot(runner.x - from.x, runner.y - from.y) > 350, 'it should have run');
    runner.life = 1;
    world.shots.push(shot('bolt', runner.x, runner.y, 1, 0));
    run(TICK * 2);
    assert.ok(top.blades.every(Boolean));
  }
});

test('each hollow is a real fight: long enough to matter, short enough to stay fun, and never quiet for long', () => {
  for (const which of [0, 1, 2])
    for (const hands of ['good', 'clumsy'] as const) {
      const all = [1, 2, 3, 4, 5].map((seed) => brawl(which, hands, seed));
      const mean = all.reduce((sum, { seconds }) => sum + seconds, 0) / all.length;
      const note = `${which} ${hands} ${JSON.stringify(all)}`;
      assert.ok(
        all.every(({ isWon }) => isWon),
        note,
      );
      assert.ok(mean > 8 && mean < 30, note);
      assert.ok(
        all.every(({ lull }) => lull < 3.5),
        note,
      );
      assert.ok(all.reduce((sum, { topples }) => sum + topples, 0) <= 1, note);
    }
});
