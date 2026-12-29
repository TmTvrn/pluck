import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameEvent } from '../../src/engine/model/index.ts';
import { Sound } from '../../src/engine/audio/index.ts';
import { Bakery } from '../../src/engine/audio/bakery.ts';
import { cueFor } from '../../src/engine/audio/cues.ts';
import { ALL_VOICES, makeVoice, renderVoice } from '../../src/engine/audio/voices/render.ts';
import { Game } from '../../src/engine/sim/index.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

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

/** All of them at once, through a soft limiter. */
function mix(events: readonly GameEvent[], rate: number, chain: number): Float32Array {
  const heard = new Set<string>();
  const rendered: Float32Array[] = [];
  for (const [i, event] of events.entries()) {
    const cue = cueFor(event);
    if (!cue || (event.type === 'arc-shed' && heard.has('arc-shed')) || rendered.length >= 24) continue;
    heard.add(event.type);
    rendered.push(renderVoice(cue.voice, rate, { chain, size: event.size, seed: i + 1 }));
  }
  const all = new Float32Array(Math.max(...rendered.map(({ length }) => length)));
  for (const voice of rendered)
    for (const [i, sample] of voice.entries()) all[i]! += (sample * 0.55) / Math.sqrt(rendered.length);
  return all.map(Math.tanh);
}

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
  const sum = mix(flood, 16000, 10);
  let peak = 0;
  for (let i = 0; i < sum.length; i++) peak = Math.max(peak, Math.abs(sum[i]!));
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
  bufferSources = 0;
  const game = new Game(7, WHITE);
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

test('relative loudness: rapid shoot is softest while catch, arc-burst, drink and blast scale cleanly above it', () => {
  const rmsOf = (type: GameEvent['type'], kind: Parameters<typeof renderVoice>[0], n = 1): number => {
    const buf = renderVoice(kind, 16000, { chain: n, size: 0.7, seed: 5 });
    const g = cueFor({ type, x: 0, y: 0, size: 0.7 })!.level;
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += (buf[i]! * g) ** 2;
    return Math.sqrt(sum / buf.length);
  };

  const shoot = rmsOf('shoot', 'shoot');
  const catches = Array.from({ length: 8 }, (_, i) => rmsOf('catch', 'catch', i + 1));
  const arcBurst = rmsOf('arc-burst', 'glazeBurst');
  const drink = rmsOf('boss-drink', 'drink');
  const blast = rmsOf('boss-blast', 'blast');

  for (const [i, c] of catches.entries()) {
    assert.ok(shoot < c, `shoot (${shoot.toFixed(4)}) must be softer than catch #${i + 1} (${c.toFixed(4)})`);
  }
  assert.ok(
    shoot < arcBurst,
    `shoot (${shoot.toFixed(4)}) must be softer than arc-burst (${arcBurst.toFixed(4)})`,
  );
  assert.ok(shoot < drink, `shoot (${shoot.toFixed(4)}) must be softer than drink (${drink.toFixed(4)})`);
  assert.ok(shoot < blast, `shoot (${shoot.toFixed(4)}) must be softer than blast (${blast.toFixed(4)})`);
  assert.ok(arcBurst < blast * 1.4, 'blast should command the mix');
});

test('warnBlast climbs then drops into a breath of silence, and freed blooms across 2.6 s', () => {
  const rate = 16000;
  const warn = renderVoice('warnBlast', rate, { seed: 2 });
  const rmsSlice = (buf: Float32Array, a: number, b: number): number => {
    let s = 0;
    const i0 = Math.floor(buf.length * a);
    const i1 = Math.floor(buf.length * b);
    for (let i = i0; i < i1; i++) s += buf[i]! ** 2;
    return Math.sqrt(s / Math.max(1, i1 - i0));
  };
  assert.ok(rmsSlice(warn, 0.45, 0.78) > rmsSlice(warn, 0.05, 0.25), 'warnBlast should rise as it charges');
  assert.ok(
    rmsSlice(warn, 0.88, 1) < 0.005,
    'warnBlast should hold a hushed breath of silence before firing',
  );

  const freed = renderVoice('freed', rate, { seed: 2 });
  assert.ok(freed.length >= rate * 2.5, 'freed chord should sustain across ~2.6 s');
  assert.ok(rmsSlice(freed, 0.35, 0.65) > 0.05, 'freed chord should bloom warmly through its middle');
});

test('Sound.setVolume scales master gain cleanly before and after attach and cooperates with mute', () => {
  const gains: { gain: { value: number } }[] = [];
  const node = () => ({ connect: (next: unknown) => next });
  const mockCtx = {
    sampleRate: 16000,
    currentTime: 0,
    destination: node(),
    createDynamicsCompressor: () => ({
      ...node(),
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 0 },
    }),
    createGain: () => {
      const g = {
        ...node(),
        gain: {
          value: 1,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          setTargetAtTime() {},
          cancelScheduledValues() {},
        },
      };
      gains.push(g);
      return g;
    },
    createOscillator: () => ({
      ...node(),
      type: 'sine',
      frequency: { value: 0, setTargetAtTime() {} },
      start() {},
    }),
    createBuffer: (_c: number, length: number, sampleRate: number) => ({
      duration: length / sampleRate,
      getChannelData: () => new Float32Array(length),
    }),
    createBufferSource: () => ({ ...node(), buffer: null, start() {}, stop() {} }),
  } as unknown as BaseAudioContext;

  const sound = new Sound();
  // Set before unlock/attach: should be remembered when attach() creates the master gain.
  sound.setVolume(0.5);
  sound.attach(mockCtx);
  const master = gains[1]!; // gains[0] = duck, gains[1] = out (master)
  assert.ok(Math.abs(master.gain.value - 0.17) < 1e-6, `expected 0.17, got ${master.gain.value}`);

  // Update after attach and verify clamping.
  sound.setVolume(2);
  assert.ok(Math.abs(master.gain.value - 0.34) < 1e-6, `expected 0.34, got ${master.gain.value}`);
  sound.setVolume(-1);
  assert.equal(master.gain.value, 0);

  // Mute overrides non-zero volume; unmuting restores it.
  sound.setVolume(0.25);
  assert.ok(Math.abs(master.gain.value - 0.085) < 1e-6);
  sound.toggle();
  assert.equal(master.gain.value, 0);
  sound.toggle();
  assert.ok(Math.abs(master.gain.value - 0.085) < 1e-6);
});

test('Sound voices A5 orchard courier (-109) with a flee trill on startle and a colour-cache chime on burst', () => {
  const played: number[] = [];
  const node = () => ({ connect: (next: unknown) => next });
  const mockCtx = {
    sampleRate: 16000,
    currentTime: 0,
    destination: node(),
    createDynamicsCompressor: () => ({
      ...node(),
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 0 },
    }),
    createGain: () => ({
      ...node(),
      gain: {
        value: 1,
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        setTargetAtTime() {},
        cancelScheduledValues() {},
      },
    }),
    createOscillator: () => ({
      ...node(),
      type: 'sine',
      frequency: { value: 0, setTargetAtTime() {} },
      start() {},
    }),
    createBuffer: (_c: number, length: number, sampleRate: number) => ({
      duration: length / sampleRate,
      getChannelData: () => new Float32Array(length),
    }),
    createBufferSource: () => {
      const src = {
        ...node(),
        loop: false,
        buffer: null as { duration: number } | null,
        start() {
          if (src.buffer && !src.loop) played.push(src.buffer.duration);
        },
        stop() {},
      };
      return src;
    },
  } as unknown as BaseAudioContext;

  const game = new Game(1, WHITE);
  game.start();
  const sound = new Sound();
  sound.attach(mockCtx);
  const courier = game.world.foes.find((f) => f.id === -109);
  assert.ok(courier, 'expected A5 orchard courier (-109) in world');

  // Idle frame: no courier voice yet.
  sound.update(game.world, []);
  assert.equal(played.length, 0);

  // Startled courier bolts (angle < 0): triggers courierFlee (~0.38s).
  courier.angle = -Math.PI / 2;
  sound.update(game.world, []);
  assert.equal(played.length, 1);
  assert.ok(Math.abs(played[0]! - 0.38) < 0.02, `expected courierFlee (~0.38s), got ${played[0]}`);

  // Courier bursts (life <= 0): triggers courierBurst (~0.82s).
  courier.life = 0;
  sound.update(game.world, []);
  assert.equal(played.length, 2);
  assert.ok(Math.abs(played[1]! - 0.82) < 0.02, `expected courierBurst (~0.82s), got ${played[1]}`);
});

test('Sound voices title snore, 2.6 s launch flight, cup-on-table landing, brook proximity, and A4 encounters', () => {
  const played: number[] = [];
  const gains: { gain: { value: number; target?: number } }[] = [];
  const node = () => ({ connect: (next: unknown) => next });
  const mockCtx = {
    sampleRate: 16000,
    currentTime: 0,
    destination: node(),
    createDynamicsCompressor: () => ({
      ...node(),
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 0 },
    }),
    createGain: () => {
      const g = {
        ...node(),
        gain: {
          value: 1,
          target: 0,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          setTargetAtTime(v: number) {
            this.target = v;
          },
          cancelScheduledValues() {},
        },
      };
      gains.push(g);
      return g;
    },
    createOscillator: () => ({
      ...node(),
      type: 'sine',
      frequency: { value: 0, setTargetAtTime() {} },
      start() {},
    }),
    createBuffer: (_c: number, length: number, sampleRate: number) => ({
      duration: length / sampleRate,
      getChannelData: () => new Float32Array(length),
    }),
    createBufferSource: () => {
      const src = {
        ...node(),
        loop: false,
        buffer: null as { duration: number } | null,
        start() {
          if (src.buffer && !src.loop) played.push(src.buffer.duration);
        },
        stop() {},
      };
      return src;
    },
  } as unknown as BaseAudioContext;

  const game = new Game(1, WHITE);
  const sound = new Sound();
  sound.attach(mockCtx);
  const snoreGain = gains[3]!; // 0=duck, 1=out, 2=hum, 3=snore

  // Title phase breathes with A2's sin(time * 1.85)^3 snore cadence.
  game.world.time = Math.PI / (2 * 1.85);
  sound.update(game.world, []);
  assert.ok((snoreGain.gain.target ?? 0) > 0.05, 'expected audible title snore peak');

  // launch() triggers the 2.62 s flight voice and silences snore.
  game.launch();
  sound.update(game.world, game.takeEvents());
  assert.equal(snoreGain.gain.target, 0, 'snore should stop on launch');
  assert.ok(
    played.some((d) => Math.abs(d - 2.62) < 0.03),
    `expected launchFlight (~2.62s), got ${played}`,
  );

  // Landing emits wall(size 1) -> cupLand (~0.62s).
  game.world.thrown = -1;
  sound.update(game.world, [{ type: 'wall', x: 180, y: 8800, size: 1 }]);
  assert.ok(
    played.some((d) => Math.abs(d - 0.62) < 0.03),
    `expected cupLand (~0.62s), got ${played}`,
  );

  // A4's Poppy puller (-110), Honey guard (-116), Fern caller (-125) each fire their own voice on warning.
  for (const [id, wantDur] of [
    [-110, 0.52],
    [-116, 0.44],
    [-125, 0.4],
  ] as const) {
    const foe = game.world.foes.find((f) => f.id === id);
    if (!foe) continue;
    foe.mood = 'warning';
    sound.update(game.world, []);
    assert.ok(
      played.some((d) => Math.abs(d - wantDur) < 0.03),
      `expected foe ${id} voice (~${wantDur}s), got ${played}`,
    );
  }
});

test('a voice made a little at a time is the same as one made at once, also when it is wanted half way', () => {
  const making = () => makeVoice('chord', 16000, { seed: 4 });
  const whole = renderVoice('chord', 16000, { seed: 4 });
  const bakery = new Bakery(new Map([1, 2, 3].map((n) => [`${n}`, making])));
  // No time at all: one slice each.
  for (let i = 0; i < 40; i++) bakery.bake(0);
  assert.equal(bakery.isMade('1'), false);
  assert.deepEqual(bakery.take('1'), whole);
  assert.deepEqual(bakery.take('3'), whole);
  while (!bakery.isMade('2')) bakery.bake(0);
  assert.deepEqual(bakery.take('2'), whole);
});
