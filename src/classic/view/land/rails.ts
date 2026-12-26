// The rails you ride: a pair of polished wires over round rubber feet.
// Every Hold and every free rail gets its own meshes, so what is out of view costs nothing.
import * as THREE from 'three';
import { TAU } from '../../../math/index.ts';
import type { Vec } from '../../../math/index.ts';
import type { Rail, World } from '../../model/index.ts';
import { LAND_LOOK } from '../../theme/index.ts';
import { cluster, fuse, join, lathe } from '../geometry/index.ts';
import { matte, steel } from '../materials/index.ts';
import { LandPieces } from './land-pieces.ts';

/** Distance from the middle of the rail to each of its wires. */
const GAUGE = 10;
const WIRE_THICKNESS = 4.2;
/** Height of the wires' middle; their tops are at 12. */
const WIRE_HEIGHT = 7.8;
const FOOT_SPACING = 128;
/** Units of rail to each straight piece of wire, and how many sides the wire has. */
const FINE_WIRE = { pieceLength: 24, sides: 6 };
const THIN_WIRE = { pieceLength: 44, sides: 4 };
type WireDetail = typeof FINE_WIRE;

/** Builds every rail and adds them to the scene. */
export function buildRails(world: World, scene: THREE.Scene): LandPieces {
  const pieces = new LandPieces(scene, { thinBeyond: 1850, shadowsWithin: 2600 });
  const metal = steel(0.13);
  const rubber = matte({ color: '#fff', mixed: true, scale: 0.3 });
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh => {
    geometry.computeBoundingSphere();
    const made = new THREE.Mesh(geometry, material);
    made.castShadow = made.receiveShadow = true;
    return made;
  };
  for (const rails of railsThatBelongTogether(world.rails)) {
    pieces.add(mesh(wiresOf(rails, FINE_WIRE), metal), mesh(wiresOf(rails, THIN_WIRE), metal));
    pieces.add(mesh(feetOf(rails, fineFoot()), rubber), mesh(feetOf(rails, thinFoot()), rubber));
  }
  return pieces;
}

/** All rails of a Hold together, every free rail on its own. */
function railsThatBelongTogether(rails: readonly Rail[]): Iterable<Rail[]> {
  const groups = new Map<string, Rail[]>();
  for (const rail of rails) {
    const key = rail.holdId ?? rail.id;
    const group = groups.get(key);
    if (group) group.push(rail);
    else groups.set(key, [rail]);
  }
  return groups.values();
}

const turnsOf = (rail: Rail): number => Math.abs(rail.spiral?.turns ?? 1);

/** Angle and radius of a rail, `share` of the way along it. */
function alongRail(rail: Rail, share: number): { angle: number; radius: number } {
  if (!rail.spiral) return { angle: share * TAU, radius: rail.r };
  const { from, turns, inner } = rail.spiral;
  return { angle: from + share * turns * TAU, radius: rail.r + (inner - rail.r) * share };
}
function pointOnRail(rail: Rail, share: number): Vec {
  const { angle, radius } = alongRail(rail, share);
  return { x: rail.x + Math.sin(angle) * radius, y: rail.y - Math.cos(angle) * radius };
}

const wiresOf = (rails: readonly Rail[], detail: WireDetail): THREE.BufferGeometry =>
  join(rails.flatMap((rail) => [wire(rail, -GAUGE, detail), wire(rail, GAUGE, detail)]));

function wire(rail: Rail, side: number, { pieceLength, sides }: WireDetail): THREE.BufferGeometry {
  const pieces = Math.max(
    Math.ceil(turnsOf(rail) * 40),
    Math.round((turnsOf(rail) * TAU * rail.r) / pieceLength),
  );
  const positions: number[] = [];
  const normals: number[] = [];
  for (let i = 0; i <= pieces; i++) {
    const { angle, radius } = alongRail(rail, i / pieces);
    const outX = Math.sin(angle);
    const outZ = -Math.cos(angle);
    const x = rail.x + outX * (radius + side);
    const z = rail.y + outZ * (radius + side);
    const isLooseEnd = rail.spiral !== undefined && (i === 0 || i === pieces);
    const thickness = WIRE_THICKNESS * (isLooseEnd ? 0.35 : 1);
    for (let j = 0; j <= sides; j++) {
      const outward = Math.cos((j / sides) * TAU);
      const up = Math.sin((j / sides) * TAU);
      positions.push(
        x + outX * outward * thickness,
        WIRE_HEIGHT + up * thickness,
        z + outZ * outward * thickness,
      );
      normals.push(outX * outward, up, outZ * outward);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(wireTriangles(pieces, sides));
  return geometry;
}

function wireTriangles(pieces: number, sides: number): number[] {
  const corners: number[] = [];
  for (let i = 0; i < pieces; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * (sides + 1) + j;
      const b = a + sides + 1;
      corners.push(a, a + 1, b, b, a + 1, b + 1);
    }
  return corners;
}

/** A foot under every so many units of rail, and a broader one at each loose end. */
function feetOf(rails: readonly Rail[], foot: THREE.BufferGeometry): THREE.BufferGeometry {
  const color = LAND_LOOK[rails[0]!.land].hold;
  const paintedFoot = fuse([{ geometry: foot, color, foot: [0.5, 5] }]);
  const paintedEnd = fuse([{ geometry: endFoot(), color, foot: [0.5, 8] }]);
  const feet: THREE.BufferGeometry[] = [];
  const place = (shape: THREE.BufferGeometry, { x, y }: Vec): void => {
    feet.push(shape.clone().translate(x, 0, y));
  };
  for (const rail of rails) {
    const meanRadius = rail.spiral ? (rail.r + rail.spiral.inner) / 2 : rail.r;
    const count = Math.max(3, Math.round((turnsOf(rail) * TAU * meanRadius) / FOOT_SPACING));
    for (let i = rail.spiral ? 1 : 0; i < count; i++) place(paintedFoot, pointOnRail(rail, i / count));
    if (rail.spiral) for (const end of [0, 1]) place(paintedEnd, pointOnRail(rail, end));
  }
  return cluster(feet);
}

const fineFoot = (): THREE.BufferGeometry =>
  lathe(
    [
      [21, 0],
      [20, 4.5],
      [14, 6.5],
      [0, 6.5],
    ],
    2,
    18,
  );
const thinFoot = (): THREE.BufferGeometry =>
  lathe(
    [
      [21, 0],
      [18, 6],
      [0, 6.5],
    ],
    0,
    8,
  );
const endFoot = (): THREE.BufferGeometry =>
  lathe(
    [
      [0, 0],
      [20, 0],
      [19, 7],
      [12, 10],
      [0, 10],
    ],
    3,
    24,
  );
