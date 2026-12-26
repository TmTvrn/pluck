// The land is won: on to the next, or over again. The points above the buttons are in engine/ui/ending.ts.
import type { Verdict } from '../journey.ts';
import { isEndless } from '../journey.ts';
import { landOf } from '../places.ts';
import type { Shell } from '../shell.ts';
import { button } from './html.ts';

export function showWon(shell: Shell, { next, whole }: Verdict): void {
  const { journey, pages } = shell;
  const { what } = journey.run;
  const isVisit = what === 'visit';
  pages.show({
    name: 'won',
    html: `<nav>
      ${button('on', next ? `On to ${landOf(next).name}` : whole ? 'On' : 'Again', { isMain: true })}
      ${isVisit || isEndless(what) ? '' : button('again', 'Again')}
      ${button('home', 'Home')}
      ${isVisit ? button('lands', 'Lands') : ''}
    </nav>`,
    on: {
      on: () => {
        if (next) void shell.travel();
        else if (whole) void shell.close(whole);
        else if (isEndless(what)) shell.ride(what);
        else void shell.again();
      },
      again: () => void shell.again(),
      home: () => void shell.visitHome(),
      lands: () => void shell.toLands(),
    },
    key: ({ code, repeat }) => {
      if (code === 'KeyR' && !repeat) void shell.again();
      return code === 'KeyR';
    },
  });
}
