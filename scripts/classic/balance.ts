// node scripts/balance.ts [bouts] [hold] - how hard is each fight, really?
import { HOLD_SPECS } from '../../src/classic/sim/layout/index.ts';
import type { Bout } from '../../test/classic/support/bot.ts';
import { SKILLS, fight } from '../../test/classic/support/bot.ts';

type Count = 'time' | 'hits' | 'topples' | PerMinute;
type PerMinute = 'offered' | 'caught' | 'thrown' | 'blows' | 'shut' | 'broken';
const PER_MINUTE: readonly PerMinute[] = ['offered', 'caught', 'thrown', 'blows', 'shut', 'broken'];

const boutCount = Number(process.argv[2] ?? 12);
const onlyHold = process.argv[3];

const column = (n: number, digits = 0): string => n.toFixed(digits).padStart(7);
const mean = (bouts: readonly Bout[], count: Count): number =>
  bouts.reduce((sum, bout) => sum + bout[count], 0) / (bouts.length || 1);

/** What did the hurting, worst first, with hits a bout. */
function hurtBy(bouts: readonly Bout[]): string {
  const hits: Record<string, number> = {};
  for (const bout of bouts)
    for (const [cause, count] of Object.entries(bout.by)) hits[cause] = (hits[cause] ?? 0) + count;
  return Object.entries(hits)
    .sort((a, b) => b[1] - a[1])
    .map(([cause, count]) => `${cause} ${(count / bouts.length).toFixed(1)}`)
    .join(', ');
}

function describe(bouts: readonly Bout[]): string {
  const wins = bouts.filter((bout) => bout.won);
  const minutes = mean(bouts, 'time') / 60;
  const outcome = [
    column((100 * wins.length) / bouts.length),
    column(mean(wins, 'time')),
    column(mean(bouts, 'topples'), 1),
    column(mean(bouts, 'hits'), 1),
  ].join('');
  const rates = PER_MINUTE.map((count) => column(mean(bouts, count) / minutes, 1)).join('');
  return `${outcome} |   ${rates} | ${hurtBy(bouts)}`;
}

console.log(
  `${'fight'.padEnd(10)}${'skill'.padEnd(6)}   win%   time topples hits | /min offered caught thrown  blows   shut broken | hurt by`,
);
for (const { id } of HOLD_SPECS) {
  if (onlyHold && id !== onlyHold) continue;
  for (const skill of SKILLS) {
    const bouts = Array.from({ length: boutCount }, (_, i) => fight(id, skill, i + 1));
    console.log(`${id.padEnd(10)}${skill.name.padEnd(6)}${describe(bouts)}`);
  }
}
