import assert from 'node:assert/strict';
import { test } from 'node:test';
import { walkWheelhouse } from './walker.ts';

test('the Wheelhouse can be walked from shore to Lump by good hands and new ones, and nobody gets stuck', () => {
  for (const isGood of [true, false]) {
    const { wonAt, hollows, stuck, counts, topples } = walkWheelhouse(isGood, 2, 500);
    assert.ok(wonAt > 60, `never freed Lump: ${hollows.join()}`);
    assert.equal(hollows.length, 3);
    assert.ok(stuck < 4, `went nowhere for ${stuck} s`);
    assert.ok((counts.whirl ?? 0) >= 3, 'no wheel let go');
    assert.ok(topples <= 1);
  }
});
