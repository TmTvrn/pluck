// Every table part in the world: the six tables, then the membranes that close the lands.
import { layMembranes } from './membranes.ts';
import type { PartSpec } from './part-shapes.ts';
import type { TableBuilder } from './table-builder.ts';
import { gill } from './table-gill.ts';
import { marrow } from './table-marrow.ts';
import { pith } from './table-pith.ts';
import { plaster } from './table-plaster.ts';
import { suede } from './table-suede.ts';
import { tendon } from './table-tendon.ts';

/** Their order is the order of parts and free rails in the world, and so which is met first in a tie. */
export const TABLES: readonly TableBuilder[] = [suede, gill, pith, marrow, tendon, plaster];

export const PART_SPECS: readonly PartSpec[] = [...TABLES.flatMap((table) => table.parts), ...layMembranes()];
