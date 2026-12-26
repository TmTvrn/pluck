// What you can play besides the journey.
import { newLuck } from '../journey.ts';
import type { Shell } from '../shell.ts';
import { chooseCharms } from './choose.ts';
import { button } from './html.ts';

export function showGames(shell: Shell): void {
  const { journey, pages } = shell;
  const { freed, rink, cup } = journey.book.saved;
  // One finger steers one top. Two of you need keys, or gamepads.
  const canShare = !matchMedia('(hover: none)').matches || navigator.getGamepads().some(Boolean);
  const game = (
    does: string,
    words: string,
    note: string,
    isOpen = !!freed.length,
    without = 'Free a creature first',
  ): string => button(does, words, { note: isOpen ? note : without, isOpen });
  pages.show({
    name: 'menu games',
    html: `<nav>
      ${game('cup', 'The Cup', cup ? `Best: ${cup.round} beaten` : 'Six rivals, three falls', true)}
      ${game('two', 'Two Tops', 'You and somebody beside you', canShare, 'Needs keys or gamepads')}
      ${game('rink', 'Carousel', rink ? `Best: round ${rink.round}` : 'Round and round, for ever')}
      ${game('creatures', 'Creatures', 'One after another')}
      ${button('back', 'Back')}
    </nav>`,
    on: {
      cup: () => shell.ride('cup'),
      two: () => shell.ride('two'),
      rink: () => shell.ride('rink'),
      creatures: () =>
        chooseCharms(shell, {
          title: 'Creatures',
          line: 'One after another. Bring three charms.',
          most: 3,
          back: () => showGames(shell),
          go: (chosen) => {
            journey.meetCreatures(chosen, newLuck());
            void shell.enter();
          },
        }),
      back: () => shell.title(),
    },
    back: () => shell.title(),
  });
}
