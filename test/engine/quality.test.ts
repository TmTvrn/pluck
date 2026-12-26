import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { AdaptiveQuality } from '../../src/engine/view/lens/index.ts';
import {
  PORCELAIN,
  SUN_DIR,
  TIME,
  TINT_COLORS,
  awake,
  broken,
  glow,
  porcelain,
} from '../../src/engine/view/materials.ts';

test('porcelain, awake, broken and glow materials expose coherent PBR maps and rich colours', () => {
  const blank = porcelain();
  assert.ok(blank.normalMap, 'porcelain has a normal map');
  assert.ok(blank.roughnessMap, 'porcelain has a roughness/detail map');
  assert.ok(blank.clearcoat > 0.7, 'porcelain has a thick glaze clearcoat');
  assert.equal(`#${blank.color.getHexString()}`, PORCELAIN);

  const vivid = awake(TINT_COLORS.red);
  assert.equal(vivid.normalMap, blank.normalMap, 'awake shares the baked glaze normal map');
  assert.equal(vivid.roughnessMap, blank.roughnessMap, 'awake shares the baked glaze detail map');
  assert.ok(vivid.clearcoat >= 0.95, 'awake has wet high-gloss clearcoat');

  const inside = broken();
  assert.ok(inside.normalMap, 'broken bisque has a micro-grain normal map');
  assert.ok(inside.roughnessMap, 'broken bisque has a roughness map');
  assert.ok(inside.roughness >= 0.75, 'broken inside reads as unglazed bisque');

  const lit = glow('#ff5a4d', 2);
  assert.equal(lit.toneMapped, false);
  assert.equal(typeof TIME.value, 'number');
  assert.ok(Math.abs(SUN_DIR.value.length() - 1) < 1e-4, 'SUN_DIR is normalized');

  for (const hex of Object.values(TINT_COLORS)) {
    const hsl = { h: 0, s: 0, l: 0 };
    new THREE.Color(hex).getHSL(hsl);
    assert.ok(hsl.s >= 0.7, `${hex} stays rich and saturated`);
    assert.ok(hsl.l >= 0.15 && hsl.l <= 0.6, `${hex} is neither muddy nor chalky`);
  }
});

/** So many seconds of frames, each `took` long. How often the picture changed. */
function run(q: AdaptiveQuality, seconds: number, took: number | ((q: AdaptiveQuality) => number), card = 0) {
  let changes = 0;
  for (let t = 0; t < seconds;) {
    const frame = typeof took === 'number' ? took : took(q);
    if (q.watch(frame, card)) changes++;
    t += frame;
  }
  return changes;
}

test('adaptive quality ignores single hitches and steps down cleanly on slow machines', () => {
  const q = new AdaptiveQuality('auto', 5, 2);
  assert.equal(q.watch(0.25), false);
  assert.equal(q.watch(1 / 60), false);
  assert.equal(q.watch(0.25), false);
  assert.equal(q.step, 5);

  assert.ok(run(q, 15, 0.036) >= 2, 'down under a load that never gets lighter');
  run(q, 60, 0.036);
  assert.equal(q.step, 0);
  assert.equal(q.settings.useBloom, false);
  assert.equal(q.settings.shadowSize, 1024);
});

test('a machine that is fast enough for one step and not for the next settles, and does not swing', () => {
  // Sixty a second up to step 3. Above it, every other picture comes too late.
  const q = new AdaptiveQuality('auto', 5, 2);
  const took = ({ step }: AdaptiveQuality): number => (step > 3 ? 1 / 40 : 1 / 60);
  run(q, 20, took);
  assert.equal(q.step, 3);
  const changes = run(q, 600, took);
  assert.ok(changes <= 6, `at most three tries in ten minutes, each soon undone: ${changes} changes`);
  assert.equal(q.step, 3);
});

test('a quick machine on a plain screen gets the best picture, however much its frames wobble', () => {
  let seed = 1;
  const chance = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const rate of [60, 75, 120, 144])
    for (const wobble of [0.001, 0.003]) {
      const q = new AdaptiveQuality('auto', 5, 2);
      let [due, last, changes] = [0, 0, 0];
      for (let i = 0; i < rate * 200; i++) {
        // Now and then one is missed, as on any machine.
        due += (chance() < 0.02 ? 2 : 1) / rate;
        const at = due + (chance() - 0.5) * wobble * 2;
        if (q.watch(at - last)) changes++;
        last = at;
      }
      assert.equal(q.settings.ratio, 2, `${rate} Hz, give or take ${wobble * 1000} ms`);
      assert.equal(changes, 2);
    }
});

test('a good card climbs to the best picture and stays there', () => {
  const q = new AdaptiveQuality('auto', 3, 2);
  run(q, 60, 1 / 120, 0.002);
  assert.equal(q.settings.ratio, 2);
  assert.equal(run(q, 120, 1 / 120, 0.002), 0);
  // No more than the screen has.
  const plain = new AdaptiveQuality('auto', 3, 1);
  run(plain, 60, 1 / 120, 0.002);
  assert.equal(plain.step, 4);
});

test('where the card says how long it works, a step that cannot fit is not even tried', () => {
  const q = new AdaptiveQuality('auto', 3, 2);
  assert.equal(run(q, 120, 1 / 60, 0.012), 0);
  assert.equal(q.step, 3);
});

test('low and high are what they say, whatever the machine does', () => {
  const q = new AdaptiveQuality('low', 5, 2);
  const { step } = q;
  assert.ok(step <= 1);
  run(q, 60, 1 / 120);
  assert.equal(q.step, step);
  assert.equal(q.ask('high'), true);
  assert.equal(q.settings.ratio, 2);
  run(q, 60, 0.05);
  assert.equal(q.settings.ratio, 2);
});
