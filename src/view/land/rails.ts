// OWNER: Maker. The rails you ride: a pair of polished wires over round rubber feet, one mesh of each for every Hold and every free rail, so what is out of view costs nothing.
import * as THREE from 'three';
import type { Groove, World } from '../../types.ts';
import { TAU } from '../../types.ts';
import { fuse, join, lathe } from '../kit/kit.ts';
import type { Piece } from '../kit/kit.ts';
import { matte, steel } from '../materials.ts';
import { LOOK } from '../palette.ts';
import { LAND_IDS } from './shape.ts';
export const GAUGE = 10;
export const RAIL_TOP = 12;
const open = (g: Groove): boolean => Boolean(g.spiral);
/** Radius at a share of the way along. */
const at = (g: Groove, t: number, side: number): THREE.Vector3 => {
  const s = g.spiral;
  const a = s ? s.from + t * s.turns * TAU : t * TAU;
  const r = (s ? g.r + (s.inner - g.r) * t : g.r) + side;
  return new THREE.Vector3(g.x + Math.sin(a) * r, 0, g.y - Math.cos(a) * r);
};
function wire(g: Groove, side: number, y: number, thick: number, fine: boolean): THREE.BufferGeometry {
  const turns = g.spiral?.turns ?? 1;
  const n = Math.max(
    Math.ceil(Math.abs(turns) * 40),
    Math.round((Math.abs(turns) * TAU * g.r) / (fine ? 24 : 44)),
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
    p.copy(at(g, t, side));
    q.copy(at(g, t, side + 1));
    out.copy(q).sub(p).normalize();
    const cap = open(g) && (i === 0 || i === n) ? 0.35 : 1;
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
export function buildRails(w: World): THREE.Group {
  const root = new THREE.Group();
  const shine = steel(0.13);
  const soft = matte({ color: '#fff', mixed: true, scale: 0.3 });
  for (const fine of [true, false])
    for (const id of LAND_IDS) {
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
      const groups = new Map<string, Groove[]>();
      for (const g of w.grooves)
        if (g.land === id) {
          const k = g.hold ?? g.id;
          groups.set(k, [...(groups.get(k) ?? []), g]);
        }
      for (const all of groups.values()) {
        const wires: THREE.BufferGeometry[] = [];
        const ties: Piece[] = [];
        for (const g of all) {
          for (const s of [-GAUGE, GAUGE]) wires.push(wire(g, s, RAIL_TOP - 4.2, 4.2, fine));
          const turns = Math.abs(g.spiral?.turns ?? 1);
          const mean = g.spiral ? (g.r + g.spiral.inner) / 2 : g.r;
          const n = Math.max(3, Math.round((turns * TAU * mean) / 128));
          for (let i = open(g) ? 1 : 0; i < n; i++) {
            const p = at(g, i / n, 0);
            ties.push({ g: pad.clone().translate(p.x, 0, p.z), color: LOOK[id].hold, foot: [0.5, 5] });
          }
          if (open(g))
            for (const t of [0, 1]) {
              const p = at(g, t, 0);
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
                color: LOOK[id].hold,
                foot: [0.5, 8],
              });
            }
        }
        for (const [g, m] of [
          [join(wires), shine],
          [fuse(ties), soft],
        ] as const) {
          const o = new THREE.Mesh(g, m);
          o.castShadow = o.receiveShadow = true;
          o.userData.level = fine ? 1 : 2;
          o.userData.casts = true;
          g.computeBoundingSphere();
          root.add(o);
        }
      }
    }
  return root;
}
