// What the Loom has to say for itself: one short line where silk is the answer, until you have done it.
import type { World } from '../../../engine/model/index.ts';
import { riderOf } from './thieves.ts';
import { drawnOf, pointOn, silkOf } from './threads.ts';
import type { Weaver } from './weaver.ts';

type Line = 'lean' | 'let-go' | 'flick' | 'drop' | 'seam' | 'pull' | 'keep' | 'fly' | 'hit';

const LINES: Record<Line, string> = {
  lean: 'Push into the silk',
  'let-go': 'Now let go!',
  flick: 'Draw its thread, let go: off it flies',
  drop: 'Lean on its thread till it snaps',
  seam: 'It pants! Run into its seam and pull',
  pull: 'Run into its loose end and keep pushing',
  keep: 'Keep pulling!',
  fly: 'Glowing, and it is open: dash at it!',
  hit: 'Nothing on! Hit it now!',
};
/** How often you must have done it before it goes without saying; seconds a line stays; seconds before it comes again. */
const TIMES: Record<Line, number> = {
  lean: 1,
  'let-go': 2,
  flick: 2,
  drop: 1,
  seam: 1,
  pull: 2,
  keep: 1,
  fly: 2,
  hit: 2,
};
const STAYS = 9;
const RESTS = 7;

interface Told {
  done: Map<Line, number>;
  /** When each was last begun to be shown. */
  since: Map<Line, number>;
  was: { coats: number; bare: boolean; pompons: number };
}
const all = new WeakMap<World, Told>();

function toldOf(world: World): Told {
  let told = all.get(world);
  if (!told) {
    told = {
      done: new Map(),
      since: new Map(),
      was: { coats: 0, bare: false, pompons: 0 },
    };
    all.set(world, told);
  }
  return told;
}

const did = ({ done }: Told, line: Line): void => {
  done.set(line, (done.get(line) ?? 0) + 1);
};

/** Notices what you have found out, by yourself or not. Once a tick, after the threads have moved. */
export function learn(world: World, weaver: Weaver): void {
  const told = toldOf(world);
  const { flung, threads, arrow, tugs } = silkOf(world);
  for (const { drawn, thread } of flung) {
    if (drawn < 0.3) continue;
    did(told, 'let-go');
    if (world.foes.some((foe) => foe.kind === 'bobbin' && riderOf(world, foe).thread === thread))
      did(told, 'flick');
    if (weaver.coats.length && arrow > 0.45 && Math.hypot(world.top.x, world.top.y) < 640) did(told, 'fly');
  }
  if (threads.some((thread) => drawnOf(thread) > 0.5)) told.done.set('lean', 1);
  told.done.set('seam', tugs);
  const falling = world.foes.filter(
    (foe) => foe.kind === 'pompon' && riderOf(world, foe).does === 'fall',
  ).length;
  if (falling > told.was.pompons) did(told, 'drop');
  const coats = weaver.coats.length;
  if (coats < told.was.coats && weaver.tail !== undefined) did(told, 'pull');
  if (weaver.bare > 0 && !told.was.bare) for (const line of ['pull', 'keep'] as const) did(told, line);
  if (!weaver.bare && told.was.bare) did(told, 'hit');
  told.was = { coats, bare: weaver.bare > 0, pompons: falling };
}

/** The line for this moment, if any. */
export function hintOf(world: World, weaver: Weaver): string | undefined {
  const told = toldOf(world);
  for (const line of useful(world, weaver)) {
    if ((told.done.get(line) ?? 0) >= TIMES[line]) continue;
    const since = told.since.get(line);
    if (since === undefined || world.time - since > STAYS + RESTS) told.since.set(line, world.time);
    if (world.time - told.since.get(line)! < STAYS) return LINES[line];
  }
  return undefined;
}

/** Most pressing first. */
function* useful(world: World, weaver: Weaver): Generator<Line> {
  const { top, foes, boss } = world;
  const near = (it: { x: number; y: number }): number => Math.hypot(it.x - top.x, it.y - top.y);
  if (weaver.bare > 0) return yield 'hit';
  const held = silkOf(world).threads.find((thread) => thread.held && !thread.held.isLoose && thread.isWhole);
  if (boss.mood !== 'asleep' && boss.mood !== 'drinking') {
    if (held && held.held!.load >= 1 && boss.clear > 0) yield 'fly';
    if (held?.isTail) yield 'keep';
    if (weaver.tail && !held) yield 'pull';
    return;
  }
  const close = foes.filter((foe) => near(foe) < 420 && foe.mood !== 'rising');
  for (const foe of close) {
    if (foe.kind !== 'tailor') continue;
    const { isOn, thread } = riderOf(world, foe);
    if (isOn && thread?.isWhole) yield 'seam';
  }
  const isLaden = !!held?.isLaden;
  if (held && !isLaden && held.held!.drawn > 0.5) yield 'let-go';
  if (close.some((foe) => foe.kind === 'bobbin' && riderOf(world, foe).isOn)) yield 'flick';
  if (isLaden || close.some((foe) => foe.kind === 'pompon' && riderOf(world, foe).does === 'hang'))
    yield 'drop';
  if (silkOf(world).threads.some((thread) => thread.isWhole && near(pointOn(thread, 0.5)) < 330))
    yield 'lean';
}
