// Keeps the tree honest. Each folder may import only from folders listed before it, and only through their index.ts.
//   npm run layers
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src');

/** Lowest first. A folder may use anything above it in this list, nothing below. */
const ORDER = [
  'math',
  'shaders',
  'engine/model',
  'engine/sim',
  'engine/audio',
  'engine/ui',
  'engine/view',
  'engine',
  // The view of the first land still lives in the engine, and this only has its rules.
  // No land knows another, and no game a land.
  'lands/white',
  'lands/garden',
  'lands/wheel',
  'lands/pool',
  'lands/box',
  'lands/loom',
  'games/carousel',
  'journey',
  // The game before this one. It lives by itself.
  'classic/model',
  'classic/theme',
  'classic/sim/layout',
  'classic/sim/top',
  'classic/sim/table',
  'classic/sim/holds/grammar',
  'classic/sim/holds/habits',
  'classic/sim/holds',
  'classic/sim/hostiles',
  'classic/sim/movement',
  'classic/sim/powers',
  'classic/sim/world',
  'classic/sim',
  'classic/input',
  'classic/camera',
  'classic/audio/synthesis',
  'classic/audio/mixer',
  'classic/audio/layers',
  'classic/audio/reactions',
  'classic/audio',
  'classic/ui/basics',
  'classic/ui/hud',
  'classic/ui/screens',
  'classic/ui',
  'classic/view/materials',
  'classic/view/geometry',
  'classic/view/ground',
  'classic/view/stage',
  'classic/view/crystals',
  'classic/view/land/growths/flora',
  'classic/view/land/growths',
  'classic/view/land',
  'classic/view/table/toys',
  'classic/view/table',
  'classic/view/holds/body',
  'classic/view/holds/organs',
  'classic/view/holds',
  'classic/view/actors/top',
  'classic/view/actors/shots',
  'classic/view/actors/minions',
  'classic/view/actors',
  'classic/view/effects/pieces',
  'classic/view/effects/warnings',
  'classic/view/effects/reactions',
  'classic/view/effects',
  'classic/view',
  'classic/app',
  'classic/lookdev',
  'classic',
];

const isWithin = (folder: string, layer: string): boolean =>
  folder === layer || folder.startsWith(`${layer}/`);

/** Neighbours that must not know each other, whatever the order says. */
const STRANGERS: readonly (readonly [string, string])[] = [
  ['classic/sim', 'classic/theme'],
  ['classic/input', 'classic/sim'],
  ['classic/camera', 'classic/input'],
  ['classic/audio', 'classic/ui'],
  ['classic/audio', 'classic/theme'],
  ['classic/view', 'classic/audio'],
  ['classic/view', 'classic/ui'],
  ['classic/view', 'classic/input'],
  ['engine/sim', 'classic/view'],
  ['engine/sim', 'engine/audio'],
  ['engine/audio', 'engine/ui'],
  ['engine/view', 'engine/audio'],
  ['engine/view', 'engine/ui'],
];

/** Folders inside these belong to them: each part of the engine and each land may be split up as its owner likes. */
const ROOMY = [
  'engine/sim',
  'engine/audio',
  'engine/ui',
  'engine/view',
  'lands/white',
  'lands/garden',
  'lands/wheel',
  'lands/pool',
  'lands/box',
  'lands/loom',
  'games/carousel',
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
    if (!target.endsWith('index.ts') && to !== 'classic/sim' && to !== 'classic/view')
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
