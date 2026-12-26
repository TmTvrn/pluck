// Every small object that can be struck. Each is the sum of the few ways it can ring, plus the touch that set it off.
import { CRYSTAL_RECIPES } from './crystal-recipes.ts';
import { FLESH_RECIPES } from './flesh-recipes.ts';
import { MACHINE_RECIPES } from './machine-recipes.ts';

export const STRUCK_OBJECTS = { ...MACHINE_RECIPES, ...CRYSTAL_RECIPES, ...FLESH_RECIPES };

export type StruckObject = keyof typeof STRUCK_OBJECTS;
