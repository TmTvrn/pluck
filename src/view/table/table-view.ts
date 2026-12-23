// The table furniture, built like real toys and squashed when struck.
import * as THREE from 'three';
import { TAU } from '../../math/index.ts';
import type { GameEvent, LandId, Part, World } from '../../model/index.ts';
import { POWERS } from '../../model/index.ts';
import { WELL_DISH, FLIPPER_SHAPE, landSpec } from '../../sim/layout/index.ts';
import { flipperInReach } from '../../sim/table/index.ts';
import { LAND_LOOK, POWER_COLOR, ROLE_COLOR } from '../../theme/index.ts';
import {
  cluster,
  facet,
  fuse,
  gemShape,
  join,
  lathe as fullLathe,
  slab as fullSlab,
  spar,
  tube,
  InstancePool,
  swayInWind,
} from '../geometry/index.ts';
import { LAND_IDS, castLandAt, dishDepthAt, smoothBetween, aliveAt } from '../ground/index.ts';
import { crystal, matte, steel } from '../materials/index.ts';
import type { Footprint, Frame } from '../stage/index.ts';
import { measureFootprint, isWithin } from '../stage/index.ts';
const FLIPPER = FLIPPER_SHAPE.length;
const V = THREE.Vector3;
const IVORY = ROLE_COLOR.ivory;
const quarter = Math.PI / 2;
/** A struck spring: 1 at the blow, then rings down. */
const ring = (t: number, rate = 26, die = 6): number =>
  t < 0 || t > 1.4 ? 0 : Math.exp(-t * die) * Math.cos(t * rate);
/** The outline round two circles, extruded with soft edges, lying along +x from its pivot. */
function paddle(
  a: number,
  b: number,
  length: number,
  height: number,
  bevel: number,
  fine = true,
): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const t = Math.acos((a - b) / length);
  s.absarc(0, 0, a - bevel, t, TAU - t, false);
  s.absarc(length, 0, b - bevel, -t, t, false);
  return new THREE.ExtrudeGeometry(s, {
    depth: height - 2 * bevel,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: fine ? 3 : 1,
    curveSegments: fine ? 9 : 5,
  })
    .rotateX(-quarter)
    .translate(0, bevel, 0);
}
/** The dish of a well: ribs that wind down into the dark. */
function funnel(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, 56, 16);
  const p = g.attributes.position!;
  const c = new Float32Array(p.count * 3);
  const rim = new THREE.Color(1, 1, 1);
  for (let i = 0; i < p.count; i++) {
    const a = -(p.getX(i) + 0.5) * TAU;
    const t = p.getY(i) + 0.5;
    const r = t * 1.1;
    const rib = Math.cos(a * 7 + 9 * (1 - t) ** 0.8) * 0.5 + 0.5;
    const lip = r > 1 ? (r - 1) * 0.0 + 0.012 : 0;
    const y =
      (r <= 1 ? dishDepthAt(r) : 0) +
      lip +
      rib * 0.055 * smoothBetween(1, 0.7, r) * smoothBetween(0, 0.3, r) +
      0.03 * Math.exp(-(((r - 1) / 0.05) ** 2));
    p.setXYZ(i, Math.sin(a) * r, y, -Math.cos(a) * r);
    const dark = 0.02 + 0.98 * smoothBetween(0.05, 1, r) ** 1.5;
    rim.setRGB(1, 1, 1).multiplyScalar(dark * (0.55 + 0.45 * rib));
    rim.toArray(c, i * 3);
  }
  const ix = g.index!;
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i);
    ix.setX(i, ix.getX(i + 1));
    ix.setX(i + 1, a);
  }
  g.computeVertexNormals();
  const N = g.attributes.normal!;
  for (let j = 0; j <= 16; j++) {
    const a = j * 57;
    const b = a + 56;
    const m = new V().fromBufferAttribute(N, a).add(new V().fromBufferAttribute(N, b)).normalize();
    N.setXYZ(a, m.x, m.y, m.z);
    N.setXYZ(b, m.x, m.y, m.z);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}

type Tones = {
  a: THREE.Color;
  b: THREE.Color;
  deep: THREE.Color;
  hold: THREE.Color;
  accent: THREE.Color;
  flip: THREE.Color;
};
const TONES = ['a', 'b', 'deep', 'hold', 'accent', 'flip'] as const;
/** Not worth drawing from as far back as the ending goes. */
const SMALL = new Set(['stud', 'roll', 'bed', 'hub', 'band', 'slot', 'stand', 'axle', 'collar']);
/** What still throws a shadow when the lens is pulled back in play. */
const KEEP = new Set(['head', 'paddle', 'strap', 'skin', 'peg']);
interface Feeling {
  t: number;
  side: number;
  spin: number;
  swing: number;
  down: number;
}
export class PartsView {
  private pools: Record<string, InstancePool> = {};
  private feel = new Map<string, Feeling>();
  private now: Tones[] = [];
  private full: Tones[];
  private alive = new Float32Array(6);
  private flood = new Map<string, Tones>();
  private mix: Tones;
  private foot: Footprint = { x0: 0, x1: 0, y0: 0, y1: 0 };
  private fixed = new THREE.Group();
  private built = false;
  private white = new THREE.Color(1, 1, 1);
  private tone = new THREE.Color();
  constructor(scene: THREE.Scene) {
    const mixed = matte({ color: '#fff', mixed: true, scale: 0.3 });
    const metal = steel(0.14);
    const glass = crystal({ color: '#ffffff', deep: '#7d6f9a', size: 15 });
    const bowed = swayInWind(matte({ color: '#fff', mixed: true, scale: 0.3 }));
    const P = (
      k: string,
      geometry: THREE.BufferGeometry,
      m: THREE.Material,
      n: number,
      o?: ConstructorParameters<typeof InstancePool>[4],
    ): void => {
      this.pools[k] = new InstancePool(scene, geometry, m, n, o);
    };
    let rough = false;
    const slab = (w: number, h: number, d: number, b: number): THREE.BufferGeometry =>
      fullSlab(w, h, d, rough ? Math.min(b, 2.4) : b);
    const lathe = (p: readonly (readonly number[])[], round: number, n: number): THREE.BufferGeometry =>
      fullLathe(p, rough ? 0 : round, rough ? Math.max(8, Math.round(n * 0.45)) : n);
    const tyre = (
      r: number,
      w: number,
      y: number,
      around = rough ? 18 : 40,
      across = rough ? 5 : 10,
    ): THREE.BufferGeometry =>
      new THREE.TorusGeometry(r, w, across, around).rotateX(quarter).translate(0, y, 0);
    const two = (
      make: () => THREE.BufferGeometry,
      use: (g: THREE.BufferGeometry, r: THREE.BufferGeometry) => void,
    ): void => {
      rough = true;
      const geometry = make();
      rough = false;
      use(make(), geometry);
    };
    // Pop bumper, for r = 54: a skirt that stays, a rubber head that squashes, a steel band and a crystal knob.
    two(
      () =>
        fuse([
          {
            g: lathe(
              [
                [50, 0],
                [47, 9],
                [35, 16],
                [33, 24],
              ],
              4,
              40,
            ),
            color: IVORY,
            feel: 'rubber',
            foot: [0.45, 12],
          },
        ]),
      (geometry, r) => P('skirt', geometry, mixed, 48, { plain: true, rough: r }),
    );
    two(
      () =>
        fuse([
          { g: tyre(44, 10.5, 0), color: '#ffffff', feel: 'rubber', tint: true },
          {
            g: lathe(
              [
                [38, 2],
                [30, 16],
                [15, 22],
                [0, 23],
              ],
              8,
              40,
            ),
            color: '#d6d6d6',
            feel: 'pores',
            tint: true,
          },
        ]),
      (geometry, r) => P('head', geometry, mixed, 48, { rough: r }),
    );
    two(
      () =>
        join([
          tyre(36.5, 2.6, 8, rough ? 20 : 40, rough ? 4 : 6),
          lathe(
            [
              [17, 18],
              [17, 24],
              [13, 26],
              [12, 22],
            ],
            0,
            28,
          ),
        ]),
      (geometry, r) => P('band', geometry, metal, 48, { plain: true, rough: r }),
    );
    P('knob', facet(new THREE.IcosahedronGeometry(13, 0).scale(1, 1.15, 1)), glass, 48);
    // Slings and membranes stretch between pegs; both bow when struck.
    two(
      () => fuse([{ g: slab(1, 9, 30, 3), color: IVORY, foot: [0.4, 9] }]),
      (geometry, r) => P('bed', geometry, mixed, 64, { plain: true, rough: r }),
    );
    const strap = (h: number, w: number): THREE.BufferGeometry => {
      const g = new THREE.CylinderGeometry(1, 1, 1, rough ? 6 : 10, rough ? 6 : 12, false).rotateZ(quarter);
      return g.scale(1, h / 2, w / 2);
    };
    two(
      () =>
        fuse([
          { g: strap(9, 9).translate(0, 14, 0), color: '#fff0e0' },
          { g: strap(13, 14).translate(0, 27, 0), color: '#ffffff', tint: true },
        ]),
      (geometry, r) => P('strap', geometry, bowed, 64, { bend: true, rough: r }),
    );
    two(
      () =>
        fuse([
          {
            g: lathe(
              rough
                ? [
                    [17, 0],
                    [9.5, 11],
                    [9, 30],
                    [14, 36],
                    [0, 43],
                  ]
                : [
                    [17, 0],
                    [15.5, 6],
                    [9.5, 11],
                    [9, 30],
                    [14, 33],
                    [14, 39],
                    [11, 42],
                    [0, 43],
                  ],
              0,
              16,
            ),
            color: IVORY,
            foot: [0.5, 12],
          },
          { g: tyre(10.5, 5, 20, rough ? 9 : 16, rough ? 4 : 6), color: '#ffffff', tint: true },
        ]),
      (geometry, r) => P('peg', geometry, mixed, 220, { rough: r }),
    );
    P(
      'stud',
      lathe(
        [
          [0, 40],
          [8, 40],
          [8, 46],
          [5, 48.5],
          [0, 49],
        ],
        0,
        12,
      ),
      metal,
      220,
      { plain: true, shadow: false },
    );
    two(
      () =>
        fuse([
          {
            g: strap(60, 16).translate(0, 32, 0),
            color: '#ffffff',
            feel: 'rubber',
            tint: true,
            foot: [0.5, 20],
          },
          { g: strap(9, 13).translate(0, 62, 0), color: '#ffffff', tint: true },
        ]),
      (geometry, r) => P('skin', geometry, bowed, 48, { bend: true, rough: r }),
    );
    P(
      'thorn',
      cluster(
        [0, 1, 2, 3, 4].map((i) =>
          spar(34 + ((i * 29) % 37), 9 + ((i * 5) % 7), 6, i + 3).applyMatrix4(
            new THREE.Matrix4()
              .makeRotationFromEuler(new THREE.Euler(i % 2 ? 0.35 : -0.4, 0, (i - 2) * -0.24))
              .setPosition((i - 2) * 24, 0, i % 2 ? 9 : -9),
          ),
        ),
      ),
      glass,
      48,
    );
    // Flipper: a thick boot in a rubber nothing else here is made of, with an ivory sole on top. Yours to press.
    two(
      () =>
        fuse([
          { g: paddle(27, 18, FLIPPER, 27, 6, !rough), color: '#ffffff', tint: true, foot: [0.35, 9] },
          { g: paddle(17, 8.5, FLIPPER, 9, 3, !rough).translate(0, 23, 0), color: IVORY },
        ]),
      (geometry, r) => P('paddle', geometry, mixed, 24, { rough: r }),
    );
    two(
      () =>
        join([
          lathe(
            [
              [0, 28],
              [13, 28],
              [13, 36],
              [9, 40],
              [0, 40],
            ],
            2.5,
            20,
          ),
          lathe(
            [
              [0, 30],
              [8, 30],
              [8, 34],
              [0, 35],
            ],
            0,
            14,
          ).translate(FLIPPER, 0, 0),
        ]),
      (geometry, r) => P('hub', geometry, metal, 24, { plain: true, shadow: false, rough: r }),
    );
    // Spinner: a plate on an axle, one face ivory, one dyed.
    two(
      () =>
        fuse([
          { g: slab(1, 34, 6, 2.5).translate(0, -17, 0), color: IVORY },
          { g: slab(0.86, 8, 9, 3).translate(0, 5, 0), color: '#ffffff', tint: true },
          { g: slab(0.86, 8, 9, 3).translate(0, -13, 0), color: '#ffffff', tint: true },
        ]),
      (geometry, r) => P('vane', geometry, mixed, 32, { rough: r }),
    );
    P('axle', new THREE.CylinderGeometry(2.6, 2.6, 1, 10).rotateZ(quarter), metal, 32, { plain: true });
    // Drop target: a tile that clunks down into a slot.
    two(
      () =>
        fuse([
          { g: slab(50, 46, 13, 5), color: '#ffffff', tint: true, foot: [0.4, 10] },
          { g: slab(34, 24, 17, 4).translate(0, 12, 0), color: IVORY },
        ]),
      (geometry, r) => P('tile', geometry, mixed, 48, { rough: r }),
    );
    P('slot', join([slab(64, 5, 24, 2)]), matte({ color: '#1b1420', scale: 0.4 }), 48, {
      plain: true,
      shadow: false,
    });
    // Saucer: a steel cup in a rubber collar, and three beads showing where it will send you.
    two(
      () =>
        lathe(
          [
            [36, 2],
            [36, 12],
            [33, 14],
            [29, 9],
            [16, 3],
            [0, 2],
          ],
          3,
          40,
        ),
      (geometry, r) => P('cup', geometry, steel(0.1), 12, { plain: true, shadow: false, rough: r }),
    );
    two(
      () => fuse([{ g: tyre(41, 8, 6), color: '#ffffff', tint: true }]),
      (geometry, r) => P('collar', geometry, mixed, 12, { rough: r }),
    );
    // Everything set in the ground is a moulded lens: rollovers, beads, lamps.
    two(
      () =>
        fuse([
          {
            g: lathe(
              [
                [11, 0],
                [10, 2.2],
                [6.5, 4],
                [0, 5],
              ],
              0,
              12,
            ),
            color: '#ffffff',
            tint: true,
          },
          ...(rough ? [] : [{ g: tyre(11.8, 1.9, 0.6, 14, 4), color: '#342a3c' }]),
        ]),
      (geometry, r) =>
        P('lens', geometry, matte({ color: '#fff', mixed: true, scale: 0.05 }), 520, {
          shadow: false,
          rough: r,
        }),
    );
    two(
      () =>
        tube(
          [new V(-22, -3, 0), new V(-17, 8, 0), new V(0, 11, 0), new V(17, 8, 0), new V(22, -3, 0)],
          2.6,
          false,
          20,
          8,
        ),
      (geometry, r) => P('roll', geometry, metal, 40, { plain: true, rough: r }),
    );
    P('well', funnel(), matte({ color: '#ffffff', vertexColors: true, feel: 'glaze', scale: 0.2 }), 10, {
      shadow: false,
    });
    P('wellrim', fuse([{ g: tyre(1.03, 0.055, 0.01), color: '#ffffff', tint: true }]), mixed, 10);
    for (const power of POWERS)
      P(power, gemShape(power), crystal({ color: POWER_COLOR[power], size: 16 }), 24, { plain: true });
    two(
      () =>
        lathe(
          [
            [17, 0],
            [21, 0],
            [21, 5],
            [17, 6],
          ],
          2,
          32,
        ),
      (geometry, r) => P('stand', geometry, metal, 40, { plain: true, rough: r }),
    );
    const tones = (landId: LandId): Tones => {
      const l = LAND_LOOK[landId];
      return {
        a: new THREE.Color(l.toyA),
        b: new THREE.Color(l.toyB),
        deep: new THREE.Color(l.mid),
        hold: new THREE.Color(l.hold),
        accent: new THREE.Color(l.accent),
        flip: new THREE.Color(l.flip),
      };
    };
    this.full = LAND_IDS.map(tones);
    this.now = LAND_IDS.map(tones);
    this.mix = tones('plaster');
    scene.add(this.fixed);
  }
  reset(world: World): void {
    this.feel.clear();
    if (!this.built) {
      this.built = true;
      this.guides(world);
    }
  }
  /** Guide rails never move: one mesh per land. A steel tube at bumper height on rubber-footed pegs. */
  private guides(world: World): void {
    for (const landId of LAND_IDS) {
      const all = world.parts.filter((part) => part.kind === 'wall' && part.land === landId);
      if (!all.length) continue;
      const runs: THREE.Vector3[][] = [];
      for (const part of all) {
        const last = runs[runs.length - 1];
        const a = new V(part.x, 22, part.y);
        const b = new V(part.x2, 22, part.y2);
        if (last && last[last.length - 1]!.distanceTo(a) < 2) last.push(b);
        else runs.push([a, b]);
      }
      const g = join(
        runs.flatMap((r) => [
          tube(r, 7, false, r.length * 4, 9),
          tube(
            r.map((q) => q.clone().setY(9)),
            3.4,
            false,
            r.length * 4,
            5,
          ),
        ]),
      );
      const mesh = new THREE.Mesh(g, steel(0.15));
      mesh.castShadow = mesh.receiveShadow = true;
      this.fixed.add(mesh);
      const foot = fullLathe(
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
      );
      const f = new THREE.Mesh(
        fuse(
          runs.flatMap((r) =>
            r.map((q) => ({
              g: foot.clone().translate(q.x, 0, q.z),
              color: IVORY,
              foot: [0.5, 12] as [number, number],
            })),
          ),
        ),
        matte({ color: '#fff', mixed: true, scale: 0.3 }),
      );
      f.castShadow = f.receiveShadow = true;
      this.fixed.add(f);
    }
  }
  private of(part: Part): Feeling {
    let f = this.feel.get(part.id);
    if (!f) this.feel.set(part.id, (f = { t: 9, side: 1, spin: 0, swing: part.state, down: part.state }));
    return f;
  }
  /** In the last land each toy takes the colour of the land it was cast from, once the colour comes. */
  private toned(part: Part, i: number): Tones {
    const c = this.now[i]!;
    if (part.land !== 'plaster') return c;
    const l = landSpec('plaster');
    const a = aliveAt(part.x, part.y, i);
    if (a <= 0) return c;
    let t = this.flood.get(part.id);
    if (!t) this.flood.set(part.id, (t = this.full[castLandAt(part.x - l.x, part.y - l.y)]!));
    for (const k of TONES) this.mix[k].copy(c[k]).lerp(t[k], a);
    return this.mix;
  }
  update(frame: Frame, e: readonly GameEvent[]): void {
    const { world: world, dt } = frame;
    measureFootprint(frame, this.foot, 40);
    const L = this.pools;
    const far = frame.camera.distance > (frame.quality > 0.8 ? 1850 : 1500);
    const high = frame.camera.distance > 2600;
    const tiny = frame.camera.distance > 3800;
    for (const k in L) {
      L[k]!.begin();
      L[k]!.back(far, !high && KEEP.has(k));
    }
    for (const event of e)
      if (event.type === 'part') {
        const m = this.feel.get(event.id);
        if (m) {
          m.t = 0;
          const part = world.parts.find((otherPart) => otherPart.id === event.id);
          if (part) m.side = Math.sign(event.nx * -(part.y2 - part.y) + event.ny * (part.x2 - part.x)) || 1;
        }
      }
    // Toys in a still land are a little faded, like everything there.
    LAND_IDS.forEach((_landId, i) => {
      const land = world.lands[i]!;
      const a = (this.alive[i] = aliveAt(land.x + 400, land.y, i));
      for (const k of TONES) {
        const c = this.now[i]![k].copy(this.full[i]![k]);
        const y = c.r * 0.3 + c.g * 0.55 + c.b * 0.15;
        c.lerp(this.tone.setRGB(y, y, y), 0.26 * (1 - a)).multiplyScalar(0.88 + 0.12 * a);
      }
    });
    const mine = flipperInReach(world);
    let n = 0;
    for (const part of world.parts) {
      n++;
      if (
        !isWithin(
          this.foot,
          part.x,
          part.y,
          40 +
            Math.max(
              part.kind === 'well' ? part.r * WELL_DISH : part.r,
              Math.abs(part.x2 - part.x),
              Math.abs(part.y2 - part.y),
            ),
        )
      )
        continue;
      const i = LAND_IDS.indexOf(part.land);
      const c = this.toned(part, i);
      const m = this.of(part);
      m.t += dt;
      const lit = part.lit;
      const hue = n % 3 === 0 ? c.b : c.a;
      const mx = (part.x + part.x2) / 2;
      const my = (part.y + part.y2) / 2;
      const long = Math.hypot(part.x2 - part.x, part.y2 - part.y);
      switch (part.kind) {
        case 'bumper': {
          const k = part.r / 54;
          const s = ring(m.t) * (frame.calm ? 0.5 : 1);
          const idle = this.alive[i]! * Math.sin(frame.time * 2.2 + n) * 0.045;
          L.skirt!.put(part.x, 0, part.y, 0, k);
          const sq = 1 - s * 0.4 + idle;
          L.head!.put(
            part.x,
            24 * k,
            part.y,
            0,
            k * (1 + s * 0.16 - idle * 0.3),
            k * sq,
            k * (1 + s * 0.16 - idle * 0.3),
            hue,
            lit * 0.6,
          );
          L.band!.put(part.x, 24 * k, part.y, 0, k * (1 + s * 0.05), k * sq, k * (1 + s * 0.05));
          L.knob!.put(
            part.x,
            (24 + 33 * sq - s * 4) * k,
            part.y,
            frame.time * (0.25 + 0.6 * this.alive[i]!) + n,
            k * (1 + lit * 0.35),
            k * (1 + lit * 0.35),
            k * (1 + lit * 0.35),
            c.accent,
            0.1 + lit,
          );
          break;
        }
        case 'sling': {
          const bend = -m.side * ring(m.t, 34, 5) * 22;
          L.bed!.put(mx, 0, my, part.angle - quarter, long, 1, 1);
          L.strap!.put(
            mx,
            0,
            my,
            part.angle - quarter,
            long,
            1 - Math.abs(bend) * 0.008,
            1,
            hue,
            lit * 0.7,
            0,
            0,
            bend,
          );
          L.peg!.put(part.x, 0, part.y, 0, 1, 1, 1, c.deep);
          L.peg!.put(part.x2, 0, part.y2, 0, 1, 1, 1, c.deep);
          L.stud!.put(part.x, 0, part.y, 0);
          L.stud!.put(part.x2, 0, part.y2, 0);
          break;
        }
        case 'gate': {
          const open = Math.min(1, Math.max(0, part.state));
          if (open >= 0.995) break;
          const y = -86 * open * open * (3 - 2 * open);
          const bend = -m.side * ring(m.t, 22, 4) * 26 + Math.sin(frame.time * 1.1 + n * 1.7) * 2.5;
          L.skin!.put(mx, y, my, part.angle - quarter, long + 10, 1, 1, c.hold, lit * 0.5, 0, 0, bend);
          L.peg!.put(part.x, y, part.y, 0, 1.5, 1.75, 1.5, c.deep);
          L.stud!.put(part.x, y + 1, part.y, 0, 1.5, 1.75, 1.5);
          L.peg!.put(part.x2, y, part.y2, 0, 1.5, 1.75, 1.5, c.deep);
          L.stud!.put(part.x2, y + 1, part.y2, 0, 1.5, 1.75, 1.5);
          L.thorn!.put(
            mx,
            y * 1.2 - 4,
            my,
            part.angle - quarter + (n % 2 ? Math.PI : 0),
            1.15,
            1 + 0.25 * Math.sin(n * 2.3),
            1.15,
            c.accent,
            0.05 + lit,
          );
          break;
        }
        case 'flipper': {
          m.swing += (part.state - m.swing) * Math.min(1, dt * 40);
          const a = part.angle + (part.side ?? 1) * FLIPPER_SHAPE.swing * m.swing;
          const k = long / FLIPPER;
          L.paddle!.put(
            part.x,
            0,
            part.y,
            a - quarter,
            k,
            1,
            1,
            c.flip,
            lit * 0.5 + (part === mine ? 0.16 + 0.12 * Math.sin(frame.time * 9) : 0),
          );
          L.hub!.put(part.x, 0, part.y, a - quarter, k, 1, 1);
          break;
        }
        case 'spinner': {
          m.spin = (m.spin + part.state * dt) % TAU;
          if (Math.abs(part.state) < 0.4) m.spin *= Math.exp(-dt * 4);
          const ox = Math.cos(part.angle) * part.r;
          const oy = Math.sin(part.angle) * part.r;
          for (const s of [-1, 1]) {
            L.peg!.put(part.x + ox * s, 0, part.y + oy * s, 0, 1, 1.15, 1, c.deep);
            L.stud!.put(part.x + ox * s, 0, part.y + oy * s, 0, 1, 1.15, 1);
          }
          L.axle!.put(part.x, 33, part.y, part.angle, part.r * 2, 1, 1);
          L.vane!.put(part.x, 33, part.y, part.angle, part.r * 1.62, 1, 1, hue, lit * 0.5, m.spin);
          break;
        }
        case 'drop': {
          const was = m.down;
          m.down += (part.state - m.down) * Math.min(1, dt * (part.state > m.down ? 26 : 9));
          if (was < 0.5 && m.down >= 0.5) m.t = 0;
          L.slot!.put(part.x, -2.4, part.y, part.angle);
          const y = -45 * m.down;
          if (m.down < 0.99)
            L.tile!.put(
              part.x,
              y,
              part.y,
              part.angle + Math.PI,
              1,
              1,
              1,
              hue,
              lit * 0.8,
              part.state < 0.5 ? ring(m.t, 30, 6) * 0.2 : 0,
            );
          else L.tile!.put(part.x, -43.5, part.y, part.angle, 0.94, 1, 0.94, c.deep, 0);
          break;
        }
        case 'saucer': {
          const hold = Math.min(1, part.state * 3);
          const s = ring(m.t, 24, 5);
          L.cup!.put(part.x, 0, part.y, 0, part.r / 36);
          L.collar!.put(
            part.x,
            0,
            part.y,
            0,
            (part.r / 40) * (1 + s * 0.06),
            1 - s * 0.25,
            (part.r / 40) * (1 + s * 0.06),
            c.a,
            Math.max(lit, hold) * 0.7,
          );
          for (let k = 0; k < 3; k++) {
            const d = part.r + 28 + k * 24;
            const on =
              hold > 0
                ? Math.max(0, Math.sin(frame.time * 12 - k * 1.2))
                : 0.12 + 0.2 * Math.max(0, Math.sin(frame.time * 2.4 - k * 0.7));
            L.lens!.put(
              part.x + Math.sin(part.angle) * d,
              -0.5,
              part.y - Math.cos(part.angle) * d,
              0,
              0.85 - k * 0.16,
              1,
              0.85 - k * 0.16,
              c.accent,
              on,
            );
          }
          break;
        }
        case 'post': {
          const s = ring(m.t, 40, 8);
          const k = part.r / 15;
          L.peg!.put(
            part.x,
            0,
            part.y,
            0,
            k * (1 + s * 0.12),
            k * (1 - s * 0.18),
            k * (1 + s * 0.12),
            hue,
            lit,
          );
          L.stud!.put(part.x, -s * 6, part.y, 0, k);
          break;
        }
        case 'lane': {
          const on = part.state >= 1 ? 1 : lit;
          L.lens!.put(part.x, -0.4, part.y, part.angle, 1.55, 1, 2.3, on ? this.white : c.accent, on * 0.9);
          L.roll!.put(part.x, -3 * on, part.y, part.angle + quarter, 0.9);
          break;
        }
        case 'well': {
          const r = part.r * WELL_DISH;
          const pull = part.state > 3 ? Math.min(1, part.state / 460) : Math.min(1, part.state);
          m.spin = (m.spin + dt * (0.35 + 1.5 * pull)) % TAU;
          L.well!.put(part.x, 0.4, part.y, m.spin, r, r, r, c.deep, lit * 0.2);
          L.wellrim!.put(part.x, 0, part.y, 0, r, r, r, c.a, lit * 0.5 + 0.12 * pull);
          break;
        }
        case 'crystal': {
          if (part.state >= 1 || !part.power) break;
          const y = 25 + Math.sin(frame.time * 1.8 + n) * 3;
          L[part.power]!.put(
            part.x,
            y,
            part.y,
            frame.time * 0.8 + n,
            1.25,
            1.25,
            1.25,
            this.white,
            0.25 + lit,
          );
          L.stand!.put(part.x, 0, part.y, 0);
          break;
        }
        case 'wall':
          break;
      }
    }
    for (const lamp of world.lamps) {
      if (!isWithin(this.foot, lamp.x, lamp.y)) continue;
      const i = LAND_IDS.indexOf(lamp.land);
      const c = this.now[i]!;
      L.lens!.put(
        lamp.x,
        -0.5,
        lamp.y,
        0,
        1,
        1,
        1,
        this.tone
          .copy(c.deep)
          .multiplyScalar(1.15)
          .lerp(c.accent, 0.12 + 0.88 * lamp.on),
        lamp.on * 1.1,
      );
    }
    for (const k in L) {
      L[k]!.end();
      if (tiny && SMALL.has(k)) L[k]!.mesh.visible = false;
    }
  }
}
