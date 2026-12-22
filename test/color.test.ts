import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAWN, NIGHTS, PAPER, VOICE, VOICE_DAY, asleep, distance, mix, oklab, rgb } from '../src/color.ts';

const lum = (c: string): number => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
const contrast = (a: string, b: string): number => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

test('every voice stands clear of every meadow, awake and settled', () => {
  for (const night of NIGHTS) for (const p of [night, asleep(night)]) for (const v of VOICE) {
    assert.ok(distance(v, p.ground[4]) > 0.28, `${v} on ${p.name}: ${distance(v, p.ground[4]).toFixed(2)}`);
    assert.ok(contrast(v, p.ground[4]) >= 2.6, `${v} on ${p.name}: ${contrast(v, p.ground[4]).toFixed(2)}:1`);
  }
});
test('voices are told apart by more than hue alone', () => { for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert.ok(distance(VOICE[i]!, VOICE[j]!) > 0.1); assert.ok(oklab(VOICE[2]!)[0] - oklab(VOICE[0]!)[0] > 0.15); });
test('song is warm and rest is cool', () => { for (const p of NIGHTS) { const warm = (c: string): number => oklab(c)[1] + oklab(c)[2]; assert.ok(warm(p.stone) > warm(p.rest) + 0.05, p.name); } });
test('words can be read on the land beneath them', () => { for (const night of NIGHTS) for (const p of [night, asleep(night)]) for (const g of p.ground.slice(2)) assert.ok(contrast(PAPER, g) >= 4.5, `${p.name} ${g}: ${contrast(PAPER, g).toFixed(1)}`); for (const g of DAWN.ground.slice(1)) assert.ok(contrast('#4a1f45', g) >= 4.5, `dawn ${g}`); });
test('the morning song can be read on the morning', () => { for (const v of VOICE_DAY) assert.ok(contrast(v, DAWN.ground[4]) >= 2.1, `${v} ${contrast(v, DAWN.ground[4]).toFixed(2)}`); });
test('mixing returns its ends', () => { assert.equal(mix('#ff0000', '#0000ff', 0), '#ff0000'); assert.ok(distance(mix('#ffd3a3', '#8c9bd8', 0.999), '#8c9bd8') < 0.01); });
