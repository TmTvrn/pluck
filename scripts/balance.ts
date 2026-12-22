// node scripts/balance.ts : how three kinds of bot fare in each movement.
import { run } from '../test/bot.ts';
const skills = { good: { react: 0.05, slop: 0.05 }, okay: { react: 0.16, slop: 0.2 }, poor: { react: 0.3, slop: 0.5 } };
for (let i = 0; i < 8; i++) for (const [name, s] of Object.entries(skills)) {
  const runs = Array.from({ length: 12 }, (_, k) => run(i, s, k + 1));
  const won = runs.filter((r) => r.won); const avg = (f: (r: (typeof runs)[number]) => number, a = runs): string => (a.reduce((n, r) => n + f(r), 0) / (a.length || 1)).toFixed(1);
  console.log(i + 1, name.padEnd(5), `won ${won.length}/12`, `time ${avg((r) => r.time, won)}s turns ${avg((r) => r.turns, won)}`, `caught ${avg((r) => r.g.caught)} clean ${avg((r) => r.g.clean)}`);
}
