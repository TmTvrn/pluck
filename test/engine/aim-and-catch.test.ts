import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_INTENT } from '../../src/engine/model/index.ts';
import { BOSS, FIGHT, Game, MOVE, TICK } from '../../src/engine/sim/index.ts';
import { computeDanger } from '../../src/engine/ui/danger.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

const started = (): Game => {
  const game = new Game(7, WHITE);
  game.start();
  return game;
};

test('aim help respects running away, picks between two targets, and aims inward in grooves', () => {
  const game = started();
  const { top, boss, foes } = game.world;
  boss.mood = 'freed';
  // Put a foe directly behind us (to the left) while we run right and shoot.
  foes.length = 1;
  Object.assign(top, { x: 0, y: 1500, vx: MOVE.cruise, vy: 0, aim: 0, groove: -1 });
  Object.assign(foes[0]!, { x: -240, y: 1500, vx: 0, vy: 0, life: 5 });
  for (let i = 0; i < 30; i++) game.tick({ ...NO_INTENT, x: 1, shoot: true });
  assert.ok(Math.abs(top.aim) < 0.25, `running away should not spin aim backward, got ${top.aim.toFixed(2)}`);

  // Two targets ahead: leaning slightly toward the upper one locks onto it, not the lower one.
  foes.push({ ...foes[0]!, id: 99, x: 260, y: 1680 });
  Object.assign(foes[0]!, { x: 260, y: 1320 });
  Object.assign(top, { x: 0, y: 1500, aim: -0.5 });
  for (let i = 0; i < 30; i++) game.tick({ ...NO_INTENT, x: 0.85, y: -0.52, shoot: true });
  assert.ok(top.aim < -0.25, `expected aim to pick upper target, got ${top.aim.toFixed(2)}`);

  // In a groove around an awake Still, aim automatically looks inward even when moving tangentially.
  boss.mood = 'awake';
  foes.length = 0;
  Object.assign(top, { x: 0, y: 500, vx: MOVE.cruise, vy: 0, aim: 0 });
  for (let i = 0; i < 40; i++) game.tick({ ...NO_INTENT, shoot: true });
  assert.equal(top.groove, 1);
  // Inward from (x, y) toward (0, 0) is atan2(-y, -x).
  const inward = Math.atan2(-top.y, -top.x);
  const diff = Math.abs(Math.atan2(Math.sin(top.aim - inward), Math.cos(top.aim - inward)));
  assert.ok(diff < 0.25, `expected groove aim inward (${inward.toFixed(2)}), got ${top.aim.toFixed(2)}`);
});

test('catching curves shots in, rewards late catches, and full catches pierce through a broken ring', () => {
  const game = started();
  const { top, boss, foes } = game.world;
  boss.mood = 'freed';
  foes.length = 0;
  Object.assign(top, { x: 760, y: 1290, vx: 0, vy: 0, spin: 0.4, held: 0 });

  // Place a pellet in the curved pull-in zone (between catchReach and catchPull).
  game.world.shots.push({
    id: 500,
    x: 760,
    y: 1290 - (FIGHT.catchReach + 55),
    vx: 160,
    vy: 0,
    r: 10,
    kind: 'pellet',
    age: 0,
    life: 1,
  });
  game.tick({ ...NO_INTENT, hold: true });
  assert.equal(top.held, 0, 'shot outside catchReach should curve in before being snatched');
  assert.ok(game.world.shots[0]!.vy > 0, 'catch field should bend shot inward toward the top');

  // Late catch right next to the top gives bonus orb, extra spin, and size=1 event.
  game.world.shots.length = 0;
  game.world.shots.push({
    id: 501,
    x: 760 + 40,
    y: 1290,
    vx: -200,
    vy: 0,
    r: 10,
    kind: 'pellet',
    age: 0,
    life: 1,
  });
  game.takeEvents();
  game.tick({ ...NO_INTENT, hold: true });
  assert.equal(top.held, 2, 'late catch should award +1 bonus orb');
  assert.ok(top.spin > 0.47, 'late catch should grant extra spin');
  assert.ok(game.takeEvents().some((event) => event.type === 'catch' && event.size === 1));

  // Full catch (8 held) fires a piercing volley that breaks an arc and continues through into the Still.
  Object.assign(boss, { mood: 'awake', life: 30, wounds: 0, rings: [] });
  boss.rings.push({
    id: 1,
    r: 180,
    turn: 0,
    speed: 0,
    tint: 2,
    arcs: Array.from({ length: BOSS.arcs }, () => ({
      life: 2,
      push: 0,
      pushSpeed: 0,
      grown: 1,
      sinceHit: 9,
    })),
  });
  Object.assign(top, { x: 0, y: 360, vx: 0, vy: 0, aim: -Math.PI / 2, held: FIGHT.mostHeld, isOpen: true });
  game.tick({ ...NO_INTENT, hold: false });
  assert.equal(top.held, 0);
  const piercing = game.world.shots.filter((shot) => shot.kind === 'thrown' && shot.life > 1);
  assert.ok(piercing.length >= 2, 'full catch should produce piercing center orbs');

  for (let t = 0; t < 0.4; t += TICK) game.tick(NO_INTENT);
  const broken = boss.rings[0]!.arcs.filter((arc) => arc.life <= 0).length;
  assert.ok(broken >= 1, 'thrown volley must break a gap in the ring');
  assert.ok(boss.life < 30, 'full-catch piercing volley should punch through the broken arc into the Still');
});

test('screen-edge danger stays quiet for on-screen lanes and marks off-screen threats in their own colour', () => {
  const game = started();
  const { top, boss } = game.world;
  // On-screen boss blast lane at y=500 should NOT wash the screen edge.
  Object.assign(top, { x: 0, y: 500, vx: 0, vy: 0 });
  Object.assign(boss, {
    mood: 'warning',
    act: 'blast',
    isLocked: true,
    gaze: Math.PI / 2,
    lanes: [Math.PI / 2],
  });
  const onScreen = computeDanger(game.world);
  assert.equal(Math.max(onScreen.left, onScreen.right, onScreen.top, onScreen.bottom), 0);

  // Off-screen boss blast lane from the north lights up the top rim in red.
  Object.assign(top, { x: 0, y: 650 });
  const blastDanger = computeDanger(game.world);
  assert.ok(blastDanger.top > 0.7, `expected top edge danger from off-screen blast, got ${blastDanger.top}`);
  assert.equal(blastDanger.color, '#ff3545');

  // Approaching off-screen violet comet from the left lights up the left rim in violet.
  boss.mood = 'awake';
  boss.lanes.length = 0;
  game.world.shots.push({
    id: 600,
    x: -760,
    y: 650,
    vx: 260,
    vy: 0,
    r: 28,
    kind: 'comet',
    age: 0,
    life: 4,
  });
  const cometDanger = computeDanger(game.world);
  assert.ok(
    cometDanger.left > 0.3,
    `expected left edge danger from off-screen comet, got ${cometDanger.left}`,
  );
  assert.equal(cometDanger.color, '#9b5cff');

  // Shot flying away produces no edge danger.
  game.world.shots[0]!.vx = -260;
  const safeDanger = computeDanger(game.world);
  assert.equal(Math.max(safeDanger.left, safeDanger.right, safeDanger.top, safeDanger.bottom), 0);
});
