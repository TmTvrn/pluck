import type { Power } from '../../model/index.ts';
import { bore } from './bore.ts';
import { burst } from './burst.ts';
import { mend } from './mend.ts';
import type { PowerBehaviour } from './power-behaviour.ts';
import { push } from './push.ts';
import { split } from './split.ts';

export const POWER_BEHAVIOURS: Readonly<Record<Power, PowerBehaviour>> = { push, split, bore, burst, mend };
