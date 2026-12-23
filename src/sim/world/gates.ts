// The membranes across the way into a land are as open as the land itself.
import type { Land, Part, World } from '../../model/index.ts';
import { landById } from './lookup.ts';

const gatesByWorld = new WeakMap<World, { gate: Part; land: Land }[]>();

const findGates = (world: World): { gate: Part; land: Land }[] =>
  world.parts
    .filter((part) => part.kind === 'gate' && part.bank?.startsWith('land:'))
    .map((gate) => ({ gate, land: landById(world, gate.land) }));

export function openGates(world: World): void {
  let gates = gatesByWorld.get(world);
  if (!gates) gatesByWorld.set(world, (gates = findGates(world)));
  for (const { gate, land } of gates) gate.state = land.open;
}
