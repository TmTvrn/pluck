// The tray: which marbles you have, and what is still to do for the others.
import type { Deed } from '../deeds.ts';
import { DEEDS } from '../deeds.ts';
import type { Shell } from '../shell.ts';
import { button, tellAbout } from './html.ts';

/** A glass marble with a swirl in it. */
export const marbleOf = ({ glass: [glass, swirl, turn] }: Deed): string =>
  `<i class="glass" style="--glass:${glass};--swirl:${swirl};--turn:${turn}deg"></i>`;

export function showMarbles(shell: Shell): void {
  const { journey, pages } = shell;
  const mine = journey.book.saved.deeds;
  const hollow = (deed: Deed): string => {
    const { id, name, line } = deed;
    const isMine = mine.includes(id);
    return `<button data-do="look" data-id="${id}" aria-label="${name}. ${line}${isMine ? ' Yours.' : ''}">${isMine ? marbleOf(deed) : '<i class="dent"></i>'}</button>`;
  };
  pages.show(
    {
      name: 'marbles sheet',
      html: `<section>
        <h2>Marbles</h2><p class="line">${mine.length} of ${DEEDS.length}</p>
        <div class="tray">${DEEDS.map(hollow).join('')}</div>
        <p class="about"></p>
        <nav>${button('back', 'Back', { isMain: true })}</nav>
      </section>`,
      on: { back: () => shell.title() },
      back: () => shell.title(),
      onto: ({ dataset }) =>
        tellAbout(
          pages,
          DEEDS.find(({ id }) => id === dataset.id),
          mine.length < DEEDS.length
            ? 'Every dent in the tray is something to try.'
            : 'Every single one. Give them a good roll.',
        ),
    },
    '[data-do=look]',
  );
}
