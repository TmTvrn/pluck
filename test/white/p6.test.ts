import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameEvent } from '../../src/white/model/index.ts';
import { Sound } from '../../src/white/audio/index.ts';
import { ALL_VOICES, mixEventsOffline, renderVoice } from '../../src/white/audio/synth.ts';
import { Game } from '../../src/white/sim/index.ts';

test('every white-world voice renders offline without clipping, silence, or end clicks', () => {
  for (const kind of ALL_VOICES) {
    const samples = renderVoice(kind, 16000, { chain: 6, size: 0.8, seed: 3 });
    assert.ok(samples.length > 100, `${kind} too short`);
    let peak = 0;
    let energy = 0;
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i]!;
      assert.ok(Number.isFinite(x), `${kind} has non-finite sample`);
      peak = Math.max(peak, Math.abs(x));
      energy += x * x;
    }
    const rms = Math.sqrt(energy / samples.length);
    assert.ok(peak < 1, `${kind} clipped: peak=${peak}`);
    assert.ok(rms > 0.01, `${kind} is silent: rms=${rms}`);
    assert.ok(Math.abs(samples[samples.length - 1]!) < 0.05, `${kind} ends with a click`);
  }
});

test('a hundred simultaneous events (including 36 arc-sheds) stay strictly under full scale', () => {
  const flood: GameEvent[] = [];
  for (let i = 0; i < 36; i++) flood.push({ type: 'arc-shed', x: 0, y: 0, ring: i % 3, slot: i % 12 });
  const extras: readonly GameEvent['type'][] = [
    'arc-burst',
    'boss-wound',
    'boss-blast',
    'boss-counter',
    'slingshot',
    'groove-in',
    'stalk',
    'catch',
    'throw',
    'comet-burst',
    'hurt',
    'shoot',
  ];
  while (flood.length < 100) {
    const type = extras[flood.length % extras.length]!;
    flood.push({ type, x: 0, y: 0, size: 1, n: 8 });
  }
  const mix = mixEventsOffline(flood, 16000, 10);
  let peak = 0;
  for (let i = 0; i < mix.length; i++) peak = Math.max(peak, Math.abs(mix[i]!));
  assert.ok(peak > 0.1, `mix was silent: peak=${peak}`);
  assert.ok(peak < 1, `100-event flood clipped: peak=${peak}`);
});

test('Sound coalesces 36 simultaneous arc-shed events into one collapse voice', () => {
  let bufferSources = 0;
  const param = {
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
    cancelScheduledValues() {},
  };
  const node = (): Record<string, unknown> => ({
    connect: (d: unknown) => d,
    gain: { ...param },
    frequency: { ...param },
    threshold: { ...param },
    knee: { ...param },
    ratio: { ...param },
    start() {},
    stop() {},
  });
  const ctx = {
    sampleRate: 16000,
    currentTime: 1,
    destination: node(),
    createGain: node,
    createDynamicsCompressor: node,
    createOscillator: node,
    createBuffer: (_c: number, n: number, r: number) => ({
      duration: n / r,
      getChannelData: () => new Float32Array(n),
    }),
    createBufferSource: () => {
      bufferSources++;
      return node();
    },
  };
  const sound = new Sound();
  sound.attach(ctx as unknown as BaseAudioContext);
  const game = new Game();
  game.start();
  const sheds: GameEvent[] = Array.from({ length: 36 }, (_, i) => ({
    type: 'arc-shed',
    x: 0,
    y: 0,
    ring: i % 3,
    slot: i % 12,
  }));
  sound.update(game.world, sheds);
  assert.equal(bufferSources, 1, `expected 36 arc-sheds to coalesce into 1 voice, got ${bufferSources}`);
});
