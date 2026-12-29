// The one short line of each lesson, in the words of whatever you play with.
import type { World } from '../model/index.ts';
import { HERE, duelOf } from '../sim/index.ts';
import { keyName } from './options.ts';
import { PAD } from './pad.ts';
import type { Lesson } from './teach.ts';

const SAME: Partial<Record<Lesson, string>> = {
  throw: 'Let go to throw it back',
  whirl: 'Whirl round the groove till you glow',
  fetch: 'Fetch your blade: six keep you up',
  spring: 'Roll onto the spring',
  strike: 'Its mouth is open: hit it now!',
  charm: 'Roll over one charm: it is yours to keep',
  respin: 'Run round it and round it. Give it your spin',
};

type Lines = Partial<Record<Lesson, string>>;
const byTouch: Lines = {
  move: 'Drag on the left to move',
  shoot: 'Hold Shoot',
  catch: 'Hold Catch near a shot',
  dash: 'Tap Dash to knock a thief over',
  ram: 'Glowing! Tap Dash to ram',
  dive: 'Tap Dash up here to dive',
};
const byButton = (move: string, shoot: string, hold: string, dash: string): Lines => ({
  move,
  shoot: `${shoot}  Hold to shoot`,
  catch: `${hold}  Hold to catch`,
  dash: `${dash}  Dash into a thief`,
  ram: `Glowing!  ${dash}  Ram`,
  dive: `${dash}  Dive onto a thief`,
});

function lines(): Lines {
  const { classList } = document.body;
  if (classList.contains('touch')) return byTouch;
  if (classList.contains('pad'))
    return byButton('Left stick to move', PAD.nameOf('shoot'), PAD.nameOf('hold'), PAD.nameOf('dash'));
  const arrows = ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'].map(keyName).join(' ');
  return byButton(`${arrows}  Move`, keyName('KeyC'), keyName('KeyX'), keyName('KeyZ'));
}

/** What to do about a rival right now. */
function duelLine(world: World): string {
  const does = duelOf(world)?.does;
  if (does === 'aims' || does === 'leaps') return 'It is coming: step aside!';
  return does === 'spent' ? 'It totters! Dash at it!' : 'Dash at it! Out of the ring it must go';
}

export function lineFor(lesson: Lesson, world: World): string {
  if (lesson === 'own') return HERE.hint?.(world) ?? '';
  if (lesson === 'duel') return duelLine(world);
  return SAME[lesson] ?? lines()[lesson] ?? '';
}
