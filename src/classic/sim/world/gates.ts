// The membranes across the way into a land are as open as the land itself.
import type { Land, Part, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import { landById } from './lookup.ts';

const gatesOf = privateNotes((world: World): { gate: Part; land: Land }[] =>
  world.parts
    .filter((part) => part.kind === 'gate' && part.bank?.startsWith('land:'))
    .map((gate) => ({ gate, land: landById(world, gate.land) })),
);

export function openGates(world: World): void {
  for (const { gate, land } of gatesOf(world)) gate.state = land.open;
}
