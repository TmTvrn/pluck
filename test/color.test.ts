import test from 'node:test';
import assert from 'node:assert/strict';
import { DAWN, GROUND, POWER_COLOR, ROLE, dawn, distance, gamma, linear, mix, oklab, rgb, tone } from '../src/color.ts';
import type { Lab } from '../src/color.ts';

const roles: Record<string, string> = { ship: ROLE.ship, accent: ROLE.shipAccent, lethal: ROLE.lethal, warn: ROLE.warn, ...POWER_COLOR };
const pairs = Object.keys(roles).flatMap((a, i, all) => all.slice(i + 1).map((b) => [a, b] as const));
const light = (c: string): number => oklab(c)[0]; const chroma = (c: string): number => Math.hypot(oklab(c)[1], oklab(c)[2]);
// Machado, Oliveira and Fernandes 2009, full severity.
const SEEN: Record<string, Lab[]> = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const seenAs = (c: string, m: Lab[]): string => { const v = rgb(c).map(linear); return `#${m.map((r) => Math.round(gamma(Math.min(1, Math.max(0, r[0] * v[0]! + r[1] * v[1]! + r[2] * v[2]!)))).toString(16).padStart(2, '0')).join('')}`; };

test('every role is its own colour', () => { for (const [a, b] of pairs) assert.ok(distance(roles[a]!, roles[b]!) > 0.1, `${a} and ${b}: ${distance(roles[a]!, roles[b]!).toFixed(3)}`); });
test('and stays apart for colour-blind players', () => { for (const [name, m] of Object.entries(SEEN)) for (const [a, b] of pairs) { const d = distance(seenAs(roles[a]!, m), seenAs(roles[b]!, m)); assert.ok(d > (a === 'lethal' || b === 'lethal' ? 0.1 : 0.06), `${name}: ${a} and ${b} are ${d.toFixed(3)} apart`); } });
test('grounds are quiet and roles are loud', () => { for (const [id, g] of Object.entries(GROUND)) for (const [part, c] of Object.entries(g)) assert.ok(chroma(c) < 0.1, `${id}.${part} is too vivid: ${chroma(c).toFixed(3)}`); for (const n of ['lethal', 'warn', ...Object.keys(POWER_COLOR)]) assert.ok(chroma(roles[n]!) > 0.12, `${n} is too quiet`); });
test('greyscale still reads: deep < sheets < walls < actors < ship', () => {
  for (const [id, g] of Object.entries(GROUND)) {
    const steps = [g.shadow, g.ink, g.far, g.back, g.mid, g.near, g.paperShade, g.paper, g.paperLit].map(light); steps.forEach((l, i) => { if (i) assert.ok(l > steps[i - 1]! + 0.02, `${id}: step ${i} is ${l.toFixed(3)} after ${steps[i - 1]!.toFixed(3)}`); });
    for (const [n, c] of Object.entries(roles)) assert.ok(light(c) - light(g.near) > 0.2, `${id}: ${n} sinks into the ground`);
    assert.ok(light(ROLE.ship) - light(g.paper) > 0.3, `${id}: the ship is lost against a wall`);
  }
});
test('regions differ by hue alone, on one value ladder', () => { const ids = Object.keys(GROUND) as (keyof typeof GROUND)[]; for (const a of ids) for (const b of ids) if (a < b) { assert.ok(distance(GROUND[a].near, GROUND[b].near) > 0.05, `${a} and ${b} look alike`); assert.ok(Math.abs(light(GROUND[a].paper) - light(GROUND[b].paper)) < 0.05); } });
test('morning turns the ladder over, in place', () => { const g = { ...GROUND.center }; assert.equal(dawn(g, 0).far, GROUND.center.far); dawn(g, 1); assert.deepEqual(g, DAWN); assert.ok(light(DAWN.far) > light(DAWN.near) && light(DAWN.near) > light(GROUND.center.paper)); });
test('mixing and toning behave', () => { assert.equal(mix('#102030', '#ffffff', 0), '#102030'); assert.equal(mix('#102030', '#ffffff', 1), '#ffffff'); const m = light(mix('#000000', '#ffffff', 0.5)); assert.ok(Math.abs(m - 0.5) < 0.02); assert.ok(light(tone('#806040', 0.5)) > light('#806040') && light(tone('#806040', -0.5)) < light('#806040')); });
