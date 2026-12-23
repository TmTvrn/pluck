// The voice cap is the one promise in the sound that ears cannot check: under any flood, only so many sounds at once.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Sound } from '../src/audio.ts'; import { makeWorld } from '../src/sim/world.ts'; import type { GameEvent } from '../src/types.ts';
interface Live { from: number; to: number; }
function fake(): { ctx: BaseAudioContext; at(t: number): void; now(t: number): number } {
  const live: Live[] = []; const state = { t: 0 }; const param = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} };
  const node = (): Record<string, unknown> => { const n: Record<string, unknown> = { connect: (d: unknown) => d, disconnect() {} }; for (const k of ['gain', 'frequency', 'Q', 'pan', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = { ...param }; return n; };
  const source = (): Record<string, unknown> => { const v: Live = { from: Infinity, to: Infinity }; const n = node(); live.push(v); n.start = (t = 0) => { v.from = t; }; n.stop = (t = 0) => { v.to = t; }; return n; };
  const ctx = { sampleRate: 2000, destination: node(), get currentTime() { return state.t; }, createBuffer: (_c: number, n: number, r: number) => { const d = new Float32Array(n); return { duration: n / r, getChannelData: () => d }; }, createOscillator: source, createBufferSource: source };
  for (const k of ['Gain', 'WaveShaper', 'DynamicsCompressor', 'BiquadFilter', 'Convolver', 'StereoPanner']) Object.assign(ctx, { [`create${k}`]: node }); return { ctx: ctx as unknown as BaseAudioContext, at: (t) => { state.t = t; }, now: (t) => live.filter((v) => v.from <= t && v.to > t && v.to < Infinity).length };
}
test('sound: silent and harmless before a context exists', () => { const s = new Sound(); s.update(makeWorld(), [{ type: 'net-open' }], 1 / 60); s.suspend(); s.resume(); assert.equal(s.toggle(), true); assert.equal(s.toggle(), false); });
test('sound: a flood of events never stacks past the voice cap', () => {
  const f = fake(); const s = new Sound(); s.attach(f.ctx); const w = makeWorld(); w.phase = 'play'; const x = w.ship.x; const y = w.ship.y; let most = 0;
  const flood: GameEvent[] = [{ type: 'break', castle: 'blink', ring: 0, cell: 0, x, y, angle: 0 }, { type: 'blast', x, y, r: 84 }, { type: 'catch', power: 'slug', hot: true, count: 2, x, y }, { type: 'throw', power: 'split', hot: true, x, y, angle: 0 }, { type: 'eye-hit', castle: 'blink', x, y, damage: 2, hp: 1, counter: true }, { type: 'snipe', castle: 'blink', x, y, angle: 0 }];
  for (let i = 0; i < 240; i++) { f.at(i / 60); w.time = i / 60; s.update(w, i === 60 ? [...flood, { type: 'shut', castle: 'blink' }] : flood, 1 / 60); most = Math.max(most, f.now(i / 60 + 0.005)); }
  assert.ok(most > 8, `something should sound, got ${most}`); assert.ok(most <= 48, `22 voices plus their short fades, got ${most}`);
});
