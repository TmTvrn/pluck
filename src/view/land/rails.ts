// The rails you ride: a pair of polished wires over round rubber feet, one mesh of each for every Hold and every free rail, so what is out of view costs nothing.
import * as THREE from 'three';
import { TAU } from '../../math/index.ts';
import type { Rail, World } from '../../model/index.ts';
import { LAND_LOOK } from '../../theme/index.ts';
import type { ToyPiece } from '../geometry/index.ts';
import { fuse, join, lathe } from '../geometry/index.ts';
import { matte, steel } from '../materials/index.ts';
import { LAND_IDS } from '../ground/index.ts';
export const GAUGE = 10;
export const RAIL_TOP = 12;
const open = (rail: Rail): boolean => Boolean(rail.spiral);
/** Radius at a share of the way along. */
const at = (rail: Rail, t: number, side: number): THREE.Vector3 => {
  const s = rail.spiral;
  const a = s ? s.from + t * s.turns * TAU : t * TAU;
  const r = (s ? rail.r + (s.inner - rail.r) * t : rail.r) + side;
  return new THREE.Vector3(rail.x + Math.sin(a) * r, 0, rail.y - Math.cos(a) * r);
};
function wire(rail: Rail, side: number, y: number, thick: number, fine: boolean): THREE.BufferGeometry {
  const turns = rail.spiral?.turns ?? 1;
  const n = Math.max(
    Math.ceil(Math.abs(turns) * 40),
    Math.round((Math.abs(turns) * TAU * rail.r) / (fine ? 24 : 44)),
  );
  const k = fine ? 6 : 4;
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    p.copy(at(rail, t, side));
    q.copy(at(rail, t, side + 1));
    out.copy(q).sub(p).normalize();
    const cap = open(rail) && (i === 0 || i === n) ? 0.35 : 1;
    for (let j = 0; j <= k; j++) {
      const a = (j / k) * TAU;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(p.x + out.x * c * thick * cap, y + s * thick * cap, p.z + out.z * c * thick * cap);
      nor.push(out.x * c, s, out.z * c);
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < k; j++) {
      const a = i * (k + 1) + j;
      const b = a + k + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  return geo;
}
export function buildRails(world: World): THREE.Group {
  const root = new THREE.Group();
  const shine = steel(0.13);
  const soft = matte({ color: '#fff', mixed: true, scale: 0.3 });
  for (const fine of [true, false])
    for (const landId of LAND_IDS) {
      const pad = fine
        ? lathe(
            [
              [21, 0],
              [20, 4.5],
              [14, 6.5],
              [0, 6.5],
            ],
            2,
            18,
          )
        : lathe(
            [
              [21, 0],
              [18, 6],
              [0, 6.5],
            ],
            0,
            8,
          );
      const groups = new Map<string, Rail[]>();
      for (const rail of world.rails)
        if (rail.land === landId) {
          const k = rail.holdId ?? rail.id;
          groups.set(k, [...(groups.get(k) ?? []), rail]);
        }
      for (const all of groups.values()) {
        const wires: THREE.BufferGeometry[] = [];
        const ties: ToyPiece[] = [];
        for (const rail of all) {
          for (const s of [-GAUGE, GAUGE]) wires.push(wire(rail, s, RAIL_TOP - 4.2, 4.2, fine));
          const turns = Math.abs(rail.spiral?.turns ?? 1);
          const mean = rail.spiral ? (rail.r + rail.spiral.inner) / 2 : rail.r;
          const n = Math.max(3, Math.round((turns * TAU * mean) / 128));
          for (let i = open(rail) ? 1 : 0; i < n; i++) {
            const p = at(rail, i / n, 0);
            ties.push({
              g: pad.clone().translate(p.x, 0, p.z),
              color: LAND_LOOK[landId].hold,
              foot: [0.5, 5],
            });
          }
          if (open(rail))
            for (const t of [0, 1]) {
              const p = at(rail, t, 0);
              ties.push({
                g: lathe(
                  [
                    [0, 0],
                    [20, 0],
                    [19, 7],
                    [12, 10],
                    [0, 10],
                  ],
                  3,
                  24,
                ).translate(p.x, 0, p.z),
                color: LAND_LOOK[landId].hold,
                foot: [0.5, 8],
              });
            }
        }
        for (const [g, m] of [
          [join(wires), shine],
          [fuse(ties), soft],
        ] as const) {
          const mesh = new THREE.Mesh(g, m);
          mesh.castShadow = mesh.receiveShadow = true;
          mesh.userData.level = fine ? 1 : 2;
          mesh.userData.casts = true;
          g.computeBoundingSphere();
          root.add(mesh);
        }
      }
    }
  return root;
}
