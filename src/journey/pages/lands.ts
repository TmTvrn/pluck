// The lands you have reached, one at a time, each with its own title view behind the words.
import { medalShare, rankFor } from '../../engine/sim/index.ts';
import { amount, clock } from '../../engine/ui/index.ts';
import { newLuck } from '../journey.ts';
import { landOf } from '../places.ts';
import type { Best, Kind } from '../save.ts';
import type { Shell } from '../shell.ts';
import { chooseCharms } from './choose.ts';
import { button, medal } from './html.ts';

/** The page waits this long after the last turn before it makes the land. */
const SETTLES = 320;
let turning = 0;

function bestLine(id: string, kind: Kind, best?: Best): string {
  if (!best) return '';
  const rank = rankFor(best.points, medalShare(landOf(id), kind));
  return `<p>${medal(rank, kind)}<b>${amount(best.points)}</b><span>${best.time ? clock(best.time) : ''}${kind === 'restless' ? ' · Restless' : ''}</span></p>`;
}

export function showLands(shell: Shell, start = shell.journey.land): void {
  const { journey, pages, stage } = shell;
  const { reached, freed, bests } = journey.book.saved;
  const isAlone = reached.length < 2;
  let at = Math.max(0, reached.indexOf(start));

  const show = (): void => {
    const id = reached[at]!;
    const { name, creature } = landOf(id);
    const isFreed = freed.includes(id);
    const own = bestLine(id, 'plain', bests[id]?.plain) + bestLine(id, 'restless', bests[id]?.restless);
    const arrow = (does: string, sign: string, label: string): string =>
      `<button data-do="${does}" class="turn" aria-label="${label}" ${isAlone ? 'hidden' : ''}>${sign}</button>`;
    pages.show({
      name: 'lands',
      html: `<header>
        ${arrow('left', '‹', 'The land before')}
        <h2>${name}</h2>
        ${arrow('right', '›', 'The next land')}
      </header>
      <div class="bests">${own || `<p><span>${isFreed ? '' : creature + ' is still asleep'}</span></p>`}</div>
      <nav>
        ${button('play', 'Play', { isMain: true })}
        ${isFreed ? button('restless', 'Restless', { note: 'Faster, and harder' }) : ''}
        ${button('back', 'Back')}
      </nav>`,
      on: {
        left: () => turn(-1),
        right: () => turn(1),
        play: () => {
          journey.visit(id, 'plain', [], shell.freshLuck);
          void shell.enter();
        },
        restless: () =>
          chooseCharms(shell, {
            title: 'Restless',
            line: 'Bring one charm.',
            most: 1,
            back: () => showLands(shell),
            go: (chosen) => {
              journey.visit(id, 'restless', chosen, newLuck());
              void shell.enter();
            },
          }),
        back: () => pages.back(),
      },
      back: () => {
        clearTimeout(turning);
        void shell.home();
      },
      ...(!isAlone && { turn }),
      key: ({ code }) => along(code === 'ArrowUp' ? -1 : code === 'ArrowDown' ? 1 : 0),
      pad: (pressed) => along(pressed === 12 ? -1 : pressed === 13 ? 1 : 0),
    });
  };
  // Up and down go along the row of buttons, because left and right turn the page.
  const along = (step: number): boolean => {
    if (!step) return false;
    const all = [...document.querySelectorAll<HTMLElement>('.page nav button')];
    const now = all.findIndex((each) => each.classList.contains('at'));
    all[(now + step + all.length) % all.length]!.focus();
    return true;
  };
  const turn = (step: number): void => {
    at = (at + step + reached.length) % reached.length;
    show();
    raise();
  };
  const raise = (): void => {
    clearTimeout(turning);
    turning = window.setTimeout(() => {
      const id = reached[at]!;
      if (stage.game.country.land.id === id || shell.isBusy) return;
      journey.visit(id, 'plain', [], shell.freshLuck);
      void shell.make({ big: '' }, { isQuiet: true });
    }, SETTLES);
  };
  show();
  raise();
}
