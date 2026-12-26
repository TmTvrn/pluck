// Which charms to bring, into a restless land and to the creatures.
import { charmOf, charms } from '../../engine/sim/index.ts';
import { charmPictures } from '../../engine/view/index.ts';
import type { Shell } from '../shell.ts';
import { button, tellAbout, toy } from './html.ts';

interface Choice {
  title: string;
  line: string;
  /** How many you may bring. */
  most: number;
  back: () => void;
  go: (chosen: string[]) => void;
}

export function chooseCharms({ journey, pages }: Shell, { title, line, most, back, go }: Choice): void {
  const { found } = journey.book.saved;
  if (!found.length) return go([]);
  const all = charms();
  const pictures = charmPictures();
  const chosen = found.length <= most ? [...found] : [];
  const mark = (): void => {
    for (const { id } of all) {
      const tile = pages.find(`[data-id=${id}]`);
      tile?.classList.toggle('chosen', chosen.includes(id));
      tile?.setAttribute('aria-pressed', String(chosen.includes(id)));
    }
    const left = Math.min(most, found.length) - chosen.length;
    pages.find('[data-do=go]')!.innerHTML = left ? `Go<i>${left} more to choose</i>` : 'Go';
  };
  const tiles = all.map(({ id, name }) =>
    found.includes(id)
      ? `<button data-do="take" data-id="${id}" aria-label="${name}">${toy(pictures[id], name)}</button>`
      : '<button disabled aria-label="Not found yet">?</button>',
  );
  pages.show(
    {
      name: 'choose sheet',
      html: `<section>
        <h2>${title}</h2><p class="line">${line}</p>
        <div class="tiles">${tiles.join('')}</div>
        <p class="about"></p>
        <nav>${button('go', '', { isMain: true })}${button('back', 'Back')}</nav>
      </section>`,
      on: {
        take: ({ dataset }) => {
          const id = dataset.id!;
          const now = chosen.indexOf(id);
          if (now >= 0) chosen.splice(now, 1);
          else {
            chosen.push(id);
            if (chosen.length > most) chosen.shift();
          }
          mark();
        },
        go: () => go(chosen),
        back: () => pages.back(),
      },
      back,
      onto: ({ dataset }) =>
        tellAbout(pages, charmOf(dataset.id ?? ''), `${found.length} of ${all.length} charms found`),
    },
    chosen.length ? '[data-do=go]' : '[data-do=take]',
  );
  mark();
}
