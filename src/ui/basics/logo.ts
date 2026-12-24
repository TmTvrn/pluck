import './logo.css';
import { TITLE } from './words.ts';

/** The letter that is drawn back and let go, while the rest hold still: the U, the middle of the string. */
const PLUCKED_LETTER = 2;

/** The name of the game, moulded letter by letter. */
export function logo(): string {
  const letters = [...TITLE.name.toUpperCase()].map((letter, i) => {
    const className = i === PLUCKED_LETTER ? 'plucked' : 'still';
    return `<span class="${className}" style="--index:${i}" aria-hidden="true"><b>${letter}</b></span>`;
  });
  return `<h1 aria-label="${TITLE.name}">${letters.join('')}</h1>`;
}
