// OWNER: Warden. node scripts/balance.ts [bouts] - how hard is each fight, really?
import { SKILLS, fight } from '../test/bot.ts';
const bouts = Number(process.argv[2] ?? 20); const only = process.argv[3]; const f = (n: number, d = 0): string => n.toFixed(d).padStart(6);
console.log(`${'fight'.padEnd(12)}${'skill'.padEnd(7)}   win%  time  lights  /min: offered caught thrown eye-hits red   hurt by`);
for (const ids of [['blink'], ['left', 'right'], ['squint'], ['sleepless'], ['great']]) for (const skill of SKILLS) {
  if (only && !ids.includes(only)) continue;
  const runs = Array.from({ length: bouts }, (_, i) => fight(ids, skill, i + 1)); const wins = runs.filter((r) => r.won); const mean = (of: typeof runs, k: 'time' | 'lost' | 'caught' | 'thrown' | 'hits' | 'offered' | 'red'): number => of.reduce((n, r) => n + r[k], 0) / (of.length || 1); const all = mean(runs, 'time') / 60;
  const by: Record<string, number> = {}; for (const r of runs) for (const [k, n] of Object.entries(r.by)) by[k] = (by[k] ?? 0) + n;
  console.log(`${ids[0]!.padEnd(12)}${skill.name.padEnd(7)}${f(100 * wins.length / runs.length)}${f(mean(wins, 'time'))}${f(mean(runs, 'lost'), 1)}      ${f(mean(runs, 'offered') / all, 1)}${f(mean(runs, 'caught') / all, 1)}${f(mean(runs, 'thrown') / all, 1)}${f(mean(runs, 'hits') / all, 1)}${f(mean(runs, 'red') / all, 1)}   ${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${(n / runs.length).toFixed(1)}`).join(', ')}`);
}
