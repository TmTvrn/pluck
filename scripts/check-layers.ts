// Keeps the tree honest. Each folder may import only from folders listed before it, and only through their index.ts.
//   npm run layers
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src');

/** Lowest first. A folder may use anything above it in this list, nothing below. */
const ORDER = [
  'math',
  'model',
  'theme',
  'sim/layout',
  'sim/top',
  'sim/table',
  'sim/holds/grammar',
  'sim/holds/habits',
  'sim/holds',
  'sim/hostiles',
  'sim/movement',
  'sim/powers',
  'sim/world',
  'sim',
  'input',
  'camera',
  'audio/synthesis',
  'audio/mixer',
  'audio/layers',
  'audio/reactions',
  'audio',
  'ui/basics',
  'ui/hud',
  'ui/screens',
  'ui',
  'view/materials',
  'view/geometry',
  'view/ground',
  'view/stage',
  'view/crystals',
  'view/land/growths/flora',
  'view/land/growths',
  'view/land',
  'view/table/toys',
  'view/table',
  'view/holds/body',
  'view/holds/organs',
  'view/holds',
  'view/actors/top',
  'view/actors/shots',
  'view/actors/minions',
  'view/actors',
  'view/effects/pieces',
  'view/effects/warnings',
  'view/effects/reactions',
  'view/effects',
  'view',
  'white/model',
  'white/sim',
  'white/audio',
  'white/ui',
  'white/view',
  'white',
  // The lands after the first, and the journey through all of them.
  'bud',
  'wheel',
  'pool',
  'box',
  'loom',
  'rink',
  'journey',
  'app',
  '.',
];

const isWithin = (folder: string, layer: string): boolean =>
  folder === layer || folder.startsWith(`${layer}/`);

/** Neighbours that must not know each other, whatever the order says. */
const STRANGERS: readonly (readonly [string, string])[] = [
  ['sim', 'theme'],
  ['input', 'sim'],
  ['camera', 'input'],
  ['audio', 'ui'],
  ['audio', 'theme'],
  ['view', 'audio'],
  ['view', 'ui'],
  ['view', 'input'],
  ['white/sim', 'view'],
  ['white/sim', 'white/audio'],
  ['white/audio', 'white/ui'],
  ['white/view', 'white/audio'],
  ['white/view', 'white/ui'],
];

/** Folders inside these belong to them: each part of the white world may be split up as its owner likes. */
const ROOMY = [
  'white/sim',
  'white/audio',
  'white/ui',
  'white/view',
  'bud',
  'wheel',
  'pool',
  'box',
  'loom',
  'rink',
  'journey',
];
const layerOf = (folder: string): string => ROOMY.find((layer) => isWithin(folder, layer)) ?? folder;

const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts'));
const problems: string[] = [];

for (const file of files) {
  const from = layerOf(dirname(file));
  const own = ORDER.indexOf(from);
  if (own < 0) problems.push(`${file}: folder "${from}" is not in ORDER`);
  for (const [, path] of readFileSync(join(SRC, file), 'utf8').matchAll(/from '(\.[^']+\.ts)'/g)) {
    const target = relative(SRC, resolve(SRC, dirname(file), path!));
    const to = layerOf(dirname(target));
    if (to === from) continue;
    if (ORDER.indexOf(to) >= own) problems.push(`${file} reaches up to ${target}`);
    // Files directly in a parent folder (sim/game.ts, view/view.ts) are their own front door.
    if (!target.endsWith('index.ts') && to !== 'sim' && to !== 'view')
      problems.push(`${file} goes round the front door of ${to} (${target})`);
    for (const [a, b] of STRANGERS)
      if (isWithin(from, a) && isWithin(to, b)) problems.push(`${file}: ${a} must not know about ${b}`);
  }
}

if (problems.length) {
  console.error([...new Set(problems)].join('\n'));
  process.exit(1);
}
console.log(`${files.length} files, all in their layers`);
