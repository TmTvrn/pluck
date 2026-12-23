// Guide rails never move, so each land's are built once: a steel tube at bumper height on rubber-footed pegs.
import * as THREE from 'three';
import type { Part, World } from '../../model/index.ts';
import { ROLE_COLOR } from '../../theme/index.ts';
import { cluster, fuse, join, lathe, tube } from '../geometry/index.ts';
import { LAND_IDS } from '../ground/index.ts';
import { matte, steel } from '../materials/index.ts';

const RAIL_HEIGHT = 22;
const LOWER_RAIL_HEIGHT = 9;

export function buildGuideRails(world: World, scene: THREE.Scene): void {
  const metal = steel(0.15);
  const rubber = matte({ color: '#fff', mixed: true, scale: 0.3 });
  const pegShape = peg();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material): void => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  };
  for (const land of LAND_IDS) {
    const walls = world.parts.filter((part) => part.kind === 'wall' && part.land === land);
    if (!walls.length) continue;
    const runs = joinedUp(walls);
    add(join(runs.flatMap(railsAlong)), metal);
    add(cluster(runs.flat().map(({ x, z }) => pegShape.clone().translate(x, 0, z))), rubber);
  }
}

/** Corners of every run of walls that carry on from one another. */
function joinedUp(walls: readonly Part[]): THREE.Vector3[][] {
  const runs: THREE.Vector3[][] = [];
  for (const wall of walls) {
    const from = new THREE.Vector3(wall.x, RAIL_HEIGHT, wall.y);
    const to = new THREE.Vector3(wall.x2, RAIL_HEIGHT, wall.y2);
    const lastRun = runs.at(-1);
    if (lastRun && lastRun.at(-1)!.distanceTo(from) < 2) lastRun.push(to);
    else runs.push([from, to]);
  }
  return runs;
}

const railsAlong = (run: THREE.Vector3[]): THREE.BufferGeometry[] => [
  tube(run, 7, false, run.length * 4, 9),
  tube(
    run.map((corner) => corner.clone().setY(LOWER_RAIL_HEIGHT)),
    3.4,
    false,
    run.length * 4,
    5,
  ),
];

const peg = (): THREE.BufferGeometry =>
  fuse([
    {
      geometry: lathe(
        [
          [13, 0],
          [11, 8],
          [6, 12],
          [6, 27],
          [10, 29],
          [8, 33],
          [0, 34],
        ],
        2,
        14,
      ),
      color: ROLE_COLOR.ivory,
      foot: [0.5, 12],
    },
  ]);
