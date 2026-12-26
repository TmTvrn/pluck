// Promises about sound that ears cannot check: never too many at once, never a click, never a gap where a sound should be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sound, STRUCK_OBJECTS, word } from '../../src/classic/audio/index.ts';
import { seededRandom } from '../../src/math/index.ts';
import type { GameEvent, HoldKind } from '../../src/classic/model/index.ts';
import { makeWorld } from '../../src/classic/sim/world/index.ts';
interface Live {
  from: number;
  to: number;
}
function fake(): { ctx: BaseAudioContext; at(t: number): void; now(t: number): number } {
  const live: Live[] = [];
  const state = { t: 0 };
  const param = {
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
    cancelScheduledValues() {},
  };
  const node = (): Record<string, unknown> => {
    const n: Record<string, unknown> = { connect: (d: unknown) => d, disconnect() {} };
    for (const k of [
      'gain',
      'frequency',
      'Q',
      'pan',
      'playbackRate',
      'threshold',
      'knee',
      'ratio',
      'attack',
      'release',
    ])
      n[k] = { ...param };
    return n;
  };
  const source = (): Record<string, unknown> => {
    const v: Live = { from: Infinity, to: Infinity };
    const n = node();
    live.push(v);
    n.start = (t = 0) => {
      v.from = t;
    };
    n.stop = (t = 0) => {
      v.to = t;
    };
    return n;
  };
  const ctx = {
    sampleRate: 4000,
    destination: node(),
    get currentTime() {
      return state.t;
    },
    createBuffer: (_c: number, n: number, r: number) => {
      const d = new Float32Array(n);
      return { duration: n / r, getChannelData: () => d };
    },
    createOscillator: source,
    createBufferSource: source,
  };
  for (const k of ['Gain', 'WaveShaper', 'DynamicsCompressor', 'BiquadFilter', 'Convolver', 'StereoPanner'])
    Object.assign(ctx, { [`create${k}`]: node });
  return {
    ctx: ctx as unknown as BaseAudioContext,
    at: (t) => {
      state.t = t;
    },
    now: (t) => live.filter((v) => v.from <= t && v.to > t && v.to < Infinity).length,
  };
}
test('sound: silent and harmless before a context exists', () => {
  const s = new Sound();
  s.update(makeWorld(), [{ type: 'field-open' }], 1 / 60);
  s.suspend();
  s.resume();
  assert.equal(s.toggle(), true);
  assert.equal(s.toggle(), false);
});
test('sound: a flood of events never stacks past the voice cap', () => {
  const f = fake();
  const s = new Sound();
  s.attach(f.ctx);
  const world = makeWorld();
  world.phase = 'play';
  const { x, y } = world.top;
  const hold = world.holds[0]!.id;
  let most = 0;
  const flood: GameEvent[] = [
    { type: 'break', holdId: hold, cell: 0, x, y, angle: 0, power: 'push' },
    { type: 'blast', x, y, r: 84 },
    { type: 'catch', power: 'push', hot: true, count: 2, x, y },
    { type: 'throw', power: 'split', hot: true, x, y, angle: 0 },
    { type: 'organ-hit', holdId: hold, x, y, damage: 2, hp: 1, counter: true },
    { type: 'fire', holdId: hold, x, y, angle: 0 },
    { type: 'part', kind: 'bumper', id: 'none', x, y, nx: 0, ny: 1, speed: 700 },
    { type: 'act', holdId: hold, act: 'blow!', x, y },
  ];
  for (let i = 0; i < 240; i++) {
    f.at(i / 60);
    world.time = i / 60;
    s.update(
      world,
      i === 60
        ? [...flood, { type: 'freed', holdId: hold }, { type: 'word', holdId: hold, word: 'go', x, y }]
        : flood,
      1 / 60,
    );
    most = Math.max(most, f.now(i / 60 + 0.005));
  }
  assert.ok(most > 8, `something should sound, got ${most}`);
  assert.ok(most <= 48, `22 voices plus their short fades, got ${most}`);
});
test('sound: every object starts and ends on nothing, fills its range, and is never the same twice', () => {
  for (const [name, make] of Object.entries(STRUCK_OBJECTS)) {
    const a = make(44100, seededRandom(3));
    const b = make(44100, seededRandom(4));
    let peak = 0;
    let step = 0;
    let same = 0;
    for (let i = 0; i < a.length; i++) {
      assert.ok(Number.isFinite(a[i]!), name);
      peak = Math.max(peak, Math.abs(a[i]!));
      if (i) step = Math.max(step, Math.abs(a[i]! - a[i - 1]!));
      if (a[i] === b[i]) same++;
    }
    assert.ok(Math.abs(peak - 1) < 0.001, `${name} peaks at ${peak}`);
    assert.ok(
      Math.abs(a[0]!) < 0.12 && Math.abs(a[a.length - 1]!) < 0.001,
      `${name} clicks: ${a[0]} ${a[a.length - 1]}`,
    );
    assert.ok(step < 0.75, `${name} jumps ${step}`);
    assert.ok(same < a.length * 0.5, `${name} repeats itself`);
    assert.ok(a.length < 44100 * 2.6, name);
  }
});
test('sound: every Hold can say every word, and any other', () => {
  const kinds: HoldKind[] = ['looker', 'listener', 'gulper', 'throb', 'clutch', 'still'];
  for (const k of kinds)
    for (const t of ['stay', 'hush', 'mine', 'let go']) {
      const d = word(16000, seededRandom(1), t, k);
      let e = 0;
      for (const x of d) {
        assert.ok(Number.isFinite(x));
        e += x * x;
      }
      assert.ok(e / d.length > 0.002, `${k} says ${t} too quietly`);
      assert.ok(Math.abs(d[d.length - 1]!) < 0.01);
    }
});
