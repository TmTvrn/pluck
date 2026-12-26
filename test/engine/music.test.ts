import assert from 'node:assert/strict';
import { test } from 'node:test';
import { barOf, energyOf, paceOf, renderScore, renderTone } from '../../src/engine/audio/music.ts';
import type { Mode } from '../../src/engine/audio/music.ts';
import { SONGS } from '../../src/engine/audio/songs.ts';
import { Game } from '../../src/engine/sim/index.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

const MODES: readonly Mode[] = ['wander', 'fight'];

test('every tuned note is one of the five of the hit chimes, or the C under one chord', () => {
  for (const [mode, song] of MODES.flatMap((each) =>
    Object.values(SONGS).map((song) => [each, song] as const),
  ))
    for (let bar = 0; bar < 16; bar++)
      for (const { tone, pitch, step } of barOf(bar, 1, mode, song)) {
        assert.ok(step >= 0 && step < song.steps);
        if (tone === 'kick' || tone === 'shaker' || tone === 'clack') continue;
        const place = ((pitch % 12) + 12) % 12;
        assert.ok([0, 2, 4, 7, 9].includes(place) || (tone !== 'glass' && place === 5), `${tone} ${pitch}`);
      }
});

test('more is played the more there is going on, and the same bar is always the same', () => {
  for (const mode of MODES) {
    const counts = [0.1, 0.3, 0.5, 0.7, 0.8, 1].map((energy) => barOf(0, energy, mode).length);
    for (let i = 1; i < counts.length; i++) assert.ok(counts[i]! > counts[i - 1]!, counts.join(' '));
    assert.deepEqual(barOf(5, 0.4, mode), barOf(5, 0.4, mode));
  }
  assert.ok(paceOf(1, 'fight') > paceOf(0.76, 'fight') && paceOf(0.76, 'fight') > paceOf(0.6, 'wander'));
});

test('it follows the game: silent on the title, sparse on the shore, driving against the Still, hushed at its first breath', () => {
  const { world } = new Game(7, WHITE);
  assert.ok(energyOf(world).energy < 0);
  const game = new Game(7, WHITE);
  game.start();
  const calm = energyOf(game.world);
  assert.ok(calm.energy > 0 && calm.energy < 0.5 && calm.mode === 'wander');
  Object.assign(game.world.top, { x: 0, y: 500 });
  game.world.boss.mood = 'drinking';
  assert.ok(energyOf(game.world).energy < 0);
  game.world.boss.mood = 'awake';
  const first = energyOf(game.world);
  game.world.boss.wounds = 2;
  const last = energyOf(game.world);
  assert.ok(first.mode === 'fight' && first.energy > 0.7 && last.energy > first.energy);
});

test('no instrument clips or clicks, and the full band stays below full scale', () => {
  for (const tone of [
    'marimba',
    'glass',
    'bass',
    'kick',
    'shaker',
    'clack',
    'flute',
    'harp',
    'string',
    'bowed',
  ] as const) {
    const data = renderTone(tone, 16000);
    assert.ok(data.every((x) => Number.isFinite(x) && Math.abs(x) < 1));
    assert.ok(Math.abs(data[0]!) < 0.02 && Math.abs(data.at(-1)!) < 0.02, tone);
  }
  for (const [land, song] of Object.entries(SONGS)) {
    const all = renderScore([{ bars: 4, energy: 1, mode: 'fight' }], 16000, song);
    let peak = 0;
    for (const x of all) peak = Math.max(peak, Math.abs(x * 0.62));
    assert.ok(peak > 0.2 && peak < 1, `${land}: ${peak}`);
  }
});
