// The gamepad, without one: names, layouts, what counts as a press, and what the hands feel.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { World } from '../../src/engine/model/index.ts';
import { Rumble } from '../../src/engine/feel.ts';
import { PadKeys, Pads, familyOf, stick } from '../../src/engine/ui/pad.ts';

const pad = (index: number, pressed: number[] = [], axes = [0, 0]): Gamepad =>
  ({
    index,
    connected: true,
    mapping: 'standard',
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({
      pressed: pressed.includes(i),
      touched: false,
      value: 0,
    })),
  }) as unknown as Gamepad;

test('it knows whose it is, and what is written on it', () => {
  assert.equal(familyOf('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), 'xbox');
  assert.equal(
    familyOf('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'),
    'playstation',
  );
  assert.equal(familyOf('Steam Deck Controller (Vendor: 28de Product: 1205)'), 'deck');
  assert.equal(familyOf('Xbox 360 Controller', true), 'deck');
  // What Steam puts in the place of any gamepad on Linux.
  assert.equal(familyOf('Microsoft X-Box 360 pad 0 (Vendor: 28de Product: 11ff)'), 'xbox');
  assert.equal(familyOf('Pro Controller (Vendor: 057e Product: 2009)'), 'nintendo');
  const keys = new PadKeys(null, () => {});
  assert.equal(keys.nameOf('dash'), 'A');
  keys.family = 'playstation';
  assert.equal(keys.nameOf('dash'), '✕');
});

test('layouts turn, buttons can be given away and swap, and all of it is kept', () => {
  let kept = '';
  const keys = new PadKeys(null, (value) => (kept = value));
  keys.turn();
  assert.equal(new PadKeys(kept, () => {}).layout, 'fingers');
  assert.equal(keys.bind('shoot', 0), true);
  assert.deepEqual(keys.of('shoot'), [0]);
  assert.notDeepEqual(keys.of('dash'), [0], 'the one that was there has moved');
  assert.equal(keys.bind('dash', 9), false, 'the menu button stays what it is');
  const again = new PadKeys(kept, () => {});
  assert.deepEqual(again.of('shoot'), [0]);
  assert.equal(again.layout, 'own');
  assert.equal(new PadKeys('rubbish,1', () => {}).layout, 'thumbs');
});

test('a press is told once, the held stick again and again, and the one you touch is the one in use', () => {
  const pads = new Pads();
  assert.deepEqual(pads.read([pad(0, [0])], 0.016).fresh, [0]);
  assert.deepEqual(pads.read([pad(0, [0])], 0.016).fresh, []);
  pads.read([pad(0)], 0.016);
  let many = 0;
  for (let t = 0; t < 1; t += 0.016) many += pads.read([pad(0, [], [0, 0.9])], 0.016).fresh.length;
  assert.ok(many >= 5 && many <= 9, `${many} steps in a second`);
  pads.read([pad(0)], 0.016);
  assert.equal(pads.read([pad(0), pad(1, [3])], 0.016).pad?.index, 1);
  assert.equal(pads.read([null, null], 0.016).pad, undefined);
  // A steering wheel with a pedal that always says it is down does not take the gamepad's place.
  const wheel = { ...pad(0, [], [-1, -1]), mapping: '' } as Gamepad;
  assert.equal(new Pads().read([wheel, pad(1)], 0.016).pad?.index, 1);
});

test('a worn stick rests, and reaches all the way', () => {
  assert.deepEqual(stick(0.1, -0.12), { x: 0, y: 0 });
  assert.equal(stick(0.95, 0).x, 1);
  assert.ok(stick(0.3, 0).x < 0.2);
});

test('hits tick, a ram thumps, winding up swells, and a creature set free shivers for long', () => {
  const felt: { at: number; ms: number; weak: number; strong: number }[] = [];
  let now = 0;
  const rumble = new Rumble(([ms, weak, strong]) => felt.push({ at: now, ms, weak, strong }));
  const world = { thrown: -1, top: { charge: 0, groove: -1, down: -1 } } as unknown as World;
  const run = (seconds: number, type?: 'foe-hit' | 'ram' | 'boss-freed'): typeof felt => {
    felt.length = 0;
    for (let t = 0; t < seconds; t += 1 / 60) {
      rumble.update(world, type && !t ? [{ type, x: 0, y: 0 }] : [], 1 / 60);
      now += 1 / 60;
    }
    return [...felt];
  };
  assert.equal(run(1).length, 0);
  const [tick] = run(1, 'foe-hit');
  const [thump] = run(1, 'ram');
  assert.ok(tick!.ms < 30 && thump!.strong > 0.8 && thump!.ms > tick!.ms * 3);
  const shiver = run(4, 'boss-freed');
  assert.ok(shiver.at(-1)!.at - shiver[0]!.at > 1.2);
  world.top.groove = 1;
  world.top.charge = 0.3;
  const low = run(0.5);
  world.top.charge = 0.95;
  const high = run(0.5);
  assert.ok(low.length > 2 && high[0]!.weak > low[0]!.weak * 2);
  rumble.strength = 0;
  assert.equal(run(1, 'ram').length, 0);
});
