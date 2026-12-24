import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { AdaptiveQuality } from '../../src/white/view/lens/index.ts';
import {
  PORCELAIN,
  SUN_DIR,
  TIME,
  TINT_COLORS,
  awake,
  broken,
  glow,
  porcelain,
} from '../../src/white/view/materials.ts';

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

test('adaptive quality ignores single hitches and steps down cleanly on slow machines', () => {
  const q = new AdaptiveQuality();
  assert.equal(q.tier, 'high');

  // Smooth 60 fps never steps down.
  for (let i = 0; i < 300; i++) assert.equal(q.watch(1 / 60), false);
  assert.equal(q.tier, 'high');

  // Isolated hitches do not lower quality.
  assert.equal(q.watch(0.25), false);
  assert.equal(q.watch(1 / 60), false);
  assert.equal(q.watch(0.25), false);
  assert.equal(q.tier, 'high');

  // Sustained slow frames (~30 fps) step down from high -> medium -> low.
  let steps = 0;
  for (let i = 0; i < 400; i++) if (q.watch(0.036)) steps++;
  assert.ok(steps >= 2, `expected at least 2 quality steps, got ${steps}`);
  assert.equal(q.tier, 'low');
  assert.equal(q.settings.useLens, false);
  assert.equal(q.settings.shadowSize, 1024);

  const locked = new AdaptiveQuality('medium');
  assert.equal(locked.tier, 'medium');
  for (let i = 0; i < 300; i++) assert.equal(locked.watch(0.06), false);
  assert.equal(locked.tier, 'medium');
});
