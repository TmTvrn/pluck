// The small things every page is made of. All words are our own, so nothing here has to be escaped.
import type { Kind } from '../save.ts';
import type { Pages } from './pages.ts';

interface Look {
  /** A smaller line below the words. */
  note?: string;
  isMain?: boolean;
  isOpen?: boolean;
}

/** `does` is what it is called in the `on` of its page. */
export const button = (
  does: string,
  words: string,
  { note = '', isMain = false, isOpen = true }: Look = {},
): string =>
  `<button data-do="${does}"${isMain ? ' class="main"' : ''}${isOpen ? '' : ' disabled'}>${words}${note && `<i>${note}</i>`}</button>`;

export const medal = (rank: number, kind?: Kind): string =>
  `<i class="medal" data-rank="${rank}"${kind ? ` data-way="${kind}"` : ''}></i>`;

/** The toy of a charm, or its name where nothing can be drawn. */
export const toy = (src: string | undefined, name: string): string =>
  src ? `<img src="${src}" alt="${name}" title="${name}">` : `<em>${name}</em>`;

/** The line below a tray or a row of tiles: what the button you are on is about. */
export function tellAbout(
  pages: Pages,
  it: { name: string; line: string } | undefined,
  otherwise = '',
): void {
  const about = pages.find('.about');
  if (about) about.innerHTML = it ? `<b>${it.name}</b>${it.line}` : otherwise;
}
