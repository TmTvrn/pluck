// How thieves are born. Who lives where is told by each country: lands/white is the first.
import type { Foe } from '../model/index.ts';
import type { Born } from './country.ts';
import { HERE } from './country.ts';
import { FOES } from './tuning.ts';

const LIVES: Record<string, number> = {
  rival: FOES.rivalLife,
  pod: FOES.podLife,
  bearer: FOES.bearerLife,
};

export const makeFoe = ({ id, kind, x, y, life, does, way, role }: Born): Foe => ({
  id,
  kind,
  x,
  y,
  home: { x, y },
  ...(does && { does }),
  ...(way && { way }),
  ...(role && { role }),
  vx: 0,
  vy: 0,
  r: 28,
  life: life ?? HERE.kinds?.[kind]?.life ?? LIVES[kind]!,
  mood: 'idle',
  since: 0,
  rest: 0,
  fright: 0,
  alert: -1,
  leg: 0,
  angle: Math.PI / 2,
  turn: 0,
  full: 0.7,
  isDrinking: false,
});

export const makeFoes = (): Foe[] =>
  HERE.first.map((born, i) => Object.assign(makeFoe(born), { since: i * 0.4 }));
