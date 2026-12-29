// The game stands still: on, over again, settings or away. Below it, the charms you carry.
import { charmOf } from '../../engine/sim/index.ts';
import { charmPictures } from '../../engine/view/index.ts';
import { isEndless } from '../journey.ts';
import { landOf } from '../places.ts';
import type { Shell } from '../shell.ts';
import { button, toy } from './html.ts';
import { showSettings } from './settings.ts';

export function showPaused(shell: Shell, start = '.main'): void {
  const { stage, pages, journey, isHome } = shell;
  const { what } = journey.run;
  const mine = stage.game.world.charms;
  const pictures = mine.length ? charmPictures() : {};
  const carried = mine.map((id) => {
    const { name = '', line = '' } = charmOf(id) ?? {};
    return `<li>${toy(pictures[id], '')}<b>${name}</b><span>${line}</span></li>`;
  });
  pages.show(
    {
      name: 'paused sheet',
      html: `<section>
        <h2>${isHome ? 'Home' : landOf(journey.land).name}</h2>
        <nav>
          ${button('continue', 'Continue', { isMain: true })}
          ${isHome ? button('opening', 'How it began') : button('again', isEndless(what) || what === 'two' ? 'Start again' : 'Start this land over')}
          ${button('settings', 'Settings')}
          ${button('title', 'Back to the title')}
        </nav>
        ${carried.length ? `<ul>${carried.join('')}</ul>` : ''}
      </section>`,
      on: {
        continue: () => shell.play(),
        again: () => void shell.again(),
        opening: () => void shell.tellOpening(() => void shell.home()),
        settings: () => showSettings(shell, () => showPaused(shell, '[data-do=settings]')),
        title: () => shell.toTitle(),
      },
      back: () => shell.play(),
      key: ({ code, repeat }) => {
        if (code === 'KeyR' && !repeat && !isHome) void shell.again();
        return code === 'KeyR';
      },
    },
    start,
  );
}
