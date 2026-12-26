// Thrown, a plain hard blow. Worn, it takes the next strike for you: see strikeTop.
import { pierceHold, pierceMinion } from './blows.ts';
import type { PowerBehaviour } from './power-behaviour.ts';

export const push: PowerBehaviour = {
  radius: 12,
  strength: { plain: 1, hot: 2 },
  wornFor: 30,
  strikeHold: pierceHold,
  strikeMinion: pierceMinion,
};
