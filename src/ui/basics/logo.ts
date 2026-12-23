import './logo.css';
import { TITLE } from './words.ts';

/** Letters of the name that move while the rest stands still. */
const MOVING_LETTERS = 2;

/** The name of the game, moulded letter by letter. */
export function logo(): string {
  const letters = [...TITLE.name.toUpperCase()].map((letter, i) => {
    const className = i < MOVING_LETTERS ? 'un' : 'still';
    return `<span class="${className}" style="--index:${i}" aria-hidden="true"><b>${letter}</b></span>`;
  });
  return `<h1 aria-label="${TITLE.name}">${letters.join('')}</h1>`;
}
