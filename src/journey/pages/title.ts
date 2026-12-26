// The first page, and the way to all others.
import { DEEDS } from '../deeds.ts';
import { landOf } from '../places.ts';
import type { Shell } from '../shell.ts';
import { showGames } from './games.ts';
import { button } from './html.ts';
import { showLands } from './lands.ts';
import { showMarbles } from './marbles.ts';
import { showSettings } from './settings.ts';

export function showTitle(shell: Shell): void {
  const { journey, pages } = shell;
  const { opened, reached, freed, trip, deeds } = journey.book.saved;
  const many = trip ? trip.charms.length : 0;
  pages.show({
    name: 'menu',
    html: `<nav>
      ${trip ? button('continue', 'Continue', { note: landOf(trip.land).name + (many ? ` · ${many} charm${many > 1 ? 's' : ''}` : ''), isMain: true }) : ''}
      ${button('begin', trip || freed.length ? 'New journey' : 'Begin', { isMain: !trip })}
      ${freed.length ? button('home', 'Home') : ''}
      ${freed.length || reached.length > 1 ? button('lands', 'Lands') : ''}
      ${trip || opened || freed.length ? button('games', 'Games') : ''}
      ${freed.length || deeds.length ? button('marbles', 'Marbles', { note: `${deeds.length} of ${DEEDS.length}` }) : ''}
      ${button('settings', 'Settings')}
      ${window.pluckDesktop ? button('quit', 'Quit') : ''}
    </nav>`,
    on: {
      continue: () => {
        journey.resume();
        void shell.enter();
      },
      begin: (pressed) => {
        // What you have is not thrown away by one slip of the finger.
        if (trip && !pressed.dataset.sure) {
          pressed.dataset.sure = 'yes';
          pressed.innerHTML = 'Leave the old one?<i>Press again to begin</i>';
          return;
        }
        shell.beginJourney();
      },
      home: () => void shell.visitHome(),
      lands: () => showLands(shell),
      games: () => showGames(shell),
      marbles: () => showMarbles(shell),
      settings: () => showSettings(shell, () => shell.title()),
      quit: () => window.pluckDesktop?.quit(),
    },
  });
}
