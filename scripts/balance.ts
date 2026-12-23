// node scripts/balance.ts [bouts] [hold] - how hard is each fight, really?
import { HOLD_SPECS } from '../src/sim/layout/index.ts';
import { SKILLS, fight } from '../test/support/bot.ts';
const bouts = Number(process.argv[2] ?? 12);
const only = process.argv[3];
const f = (n: number, d = 0): string => n.toFixed(d).padStart(7);
console.log(
  `${'fight'.padEnd(10)}${'skill'.padEnd(6)}   win%   time topples hits | /min offered caught thrown  blows   shut broken | hurt by`,
);
for (const { id } of HOLD_SPECS)
  for (const skill of SKILLS) {
    if (only && id !== only) continue;
    const runs = Array.from({ length: bouts }, (_, i) => fight(id, skill, i + 1));
    const wins = runs.filter((r) => r.won);
    type K = 'time' | 'hits' | 'topples' | 'caught' | 'thrown' | 'blows' | 'shut' | 'offered' | 'broken';
    const mean = (of: typeof runs, k: K): number => of.reduce((n, r) => n + r[k], 0) / (of.length || 1);
    const min = mean(runs, 'time') / 60;
    const by: Record<string, number> = {};
    for (const r of runs) for (const [k, n] of Object.entries(r.by)) by[k] = (by[k] ?? 0) + n;
    console.log(
      `${id.padEnd(10)}${skill.name.padEnd(6)}${f((100 * wins.length) / runs.length)}${f(mean(wins, 'time'))}${f(mean(runs, 'topples'), 1)}${f(mean(runs, 'hits'), 1)} |   ${(['offered', 'caught', 'thrown', 'blows', 'shut', 'broken'] as const).map((k) => f(mean(runs, k) / min, 1)).join('')} | ${Object.entries(
        by,
      )
        .sort((a, b) => b[1] - a[1])
        .map(([k, n]) => `${k} ${(n / runs.length).toFixed(1)}`)
        .join(', ')}`,
    );
  }
