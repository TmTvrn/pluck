// The Loom's thieves: a reel of yarn that rolls along its thread, a pompon on a cord, a pincushion with a needle for a nose.
import * as THREE from 'three';
import { TAU, clamp } from '../../../math/index.ts';
import type { Foe } from '../../../engine/model/index.ts';
import { heightAt } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { INK, Many, joined, turned } from '../../../engine/view/index.ts';
import { FOES } from '../../../engine/sim/index.ts';
import { BOBBIN, POMPON, TAILOR, pointOn, riderOf } from '../sim/index.ts';
import { HIGH } from './silk.ts';
import type { Silk } from './silk.ts';
import type { Ropes } from './wool.ts';
import { CREAM, SILKS, fluff, wool } from './wool.ts';

const tintOf = (id: number): number => ((Math.abs(id) * 7) % 5) as number;
const up = (since: number): number => {
  const share = clamp(since / FOES.rise, 0, 1);
  return share <= 0 ? 0 : 1 - Math.exp(-6 * share) * Math.cos(9 * share);
};

export class Thieves implements Part {
  private readonly parts: Record<
    'flanges' | 'yarn' | 'pompon' | 'cushion' | 'tools' | 'whites' | 'pupils' | 'stars' | 'feet',
    Many
  >;
  private readonly jolts = new Map<number, number>();
  private readonly points = new Float32Array(20 * 3);

  constructor(scene: THREE.Scene, silk: Silk) {
    const glaze = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
    });
    const flange = (y: number): THREE.BufferGeometry =>
      turned(
        [
          [0, y - 5],
          [25, y - 5],
          [29, y],
          [25, y + 5],
          [0, y + 5],
        ],
        28,
      );
    const rows: [number, number][] = [[8, -17]];
    for (let i = 0; i < 5; i++)
      rows.push([20 - Math.abs(i - 2) * 1.2, -13.5 + i * 6.7], [17, -10.2 + i * 6.7]);
    rows.push([8, 17]);
    // The pincushion: six plump quarters, a leaf on top, and a thimble worn at an angle.
    const cushion = new THREE.SphereGeometry(28, 48, 24);
    const place = cushion.getAttribute('position');
    for (let i = 0; i < place.count; i++) {
      const [x, y, z] = [place.getX(i), place.getY(i), place.getZ(i)];
      const lobe = 0.86 + 0.14 * Math.abs(Math.cos(Math.atan2(z, x) * 3)) ** 0.6;
      place.setXYZ(i, x * lobe, y * 0.8, z * lobe);
    }
    cushion.computeVertexNormals();
    const dents: [number, number][] = [
      [17, 0],
      [18, 3],
      [16, 6],
    ];
    for (let i = 0; i < 4; i++) dents.push([15.6 - i, 8 + i * 5], [14 - i, 10.5 + i * 5]);
    dents.push([8, 30], [0, 32]);
    this.parts = {
      flanges: new Many(
        scene,
        joined([
          [flange(-21), '#ffe2b8'],
          [flange(21), '#ffe2b8'],
          [new THREE.CylinderGeometry(7, 7, 62, 14), '#ff8a4a'],
        ]),
        glaze,
        24,
      ),
      yarn: new Many(scene, joined([[turned(rows, 22), '#ffffff']]), wool(), 24),
      pompon: new Many(scene, fluff(24, 260, 17, '#8f8a9c', '#ffffff'), wool(), 16),
      cushion: new Many(scene, joined([[cushion, '#ff4a55']]), wool(), 10),
      tools: new Many(
        scene,
        joined([
          [turned(dents, 20).rotateZ(0.22).translate(-5, 21, 0), '#ffd070'],
          [new THREE.CylinderGeometry(0.5, 4, 74, 10).rotateZ(-Math.PI / 2).translate(60, 1, 0), '#eef1ff'],
          [new THREE.SphereGeometry(6.5, 12, 10).translate(-13, 14, 19), '#5fe08a'],
          [new THREE.SphereGeometry(6.5, 12, 10).translate(-20, 12, -16), '#4fc3ff'],
        ]),
        glaze,
        10,
      ),
      whites: new Many(
        scene,
        new THREE.SphereGeometry(1, 16, 12),
        new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.25, clearcoat: 1 }),
        110,
        false,
      ),
      pupils: new Many(
        scene,
        new THREE.SphereGeometry(1, 14, 10),
        new THREE.MeshPhysicalMaterial({ color: INK, roughness: 0.15, clearcoat: 1 }),
        110,
        false,
      ),
      stars: new Many(
        scene,
        new THREE.OctahedronGeometry(6.5),
        new THREE.MeshBasicMaterial({ color: '#ffd23e', toneMapped: false }),
        40,
        false,
      ),
      feet: new Many(
        scene,
        new THREE.SphereGeometry(1, 12, 8),
        new THREE.MeshPhysicalMaterial({ color: '#ff9a4a', roughness: 0.4 }),
        60,
        false,
      ),
    };
    silk.more.push((frame, ropes) => this.cords(frame, ropes));
  }

  /** Two eyes that look at you, on top of whatever this is. */
  private face(
    [x, y, z]: readonly [number, number, number],
    look: number,
    { apart, out, size }: { apart: number; out: number; size: number },
    foe: Foe,
    time: number,
  ): void {
    const isDizzy = foe.mood === 'dizzy';
    const isWide = foe.fright > 0 || (foe.alert >= 0 && foe.alert < 0.5);
    const blink = isWide ? 0 : Math.max(0, Math.cos(time * 2.7 + foe.id)) ** 40;
    const at = isDizzy ? look + Math.sin(time * 9) * 0.5 : look;
    const open = (isWide ? 1.35 : isDizzy ? 0.75 : foe.mood === 'warning' ? 0.8 : 1) * (1 - 0.85 * blink);
    for (const side of [-1, 1]) {
      const angle = at + side * apart;
      const [ex, ez] = [x + Math.cos(angle) * out, z + Math.sin(angle) * out];
      this.parts.whites.put([ex, y, ez], [-at, 0, 0], [size, size * 1.15 * open, size]);
      const swirl = isDizzy ? time * 11 + side : 0;
      const [px, py] = isDizzy ? [Math.cos(swirl) * 0.35, Math.sin(swirl) * 0.35] : [0, 0.2];
      this.parts.pupils.put(
        [
          ex + (Math.cos(at) * 0.52 - Math.sin(at) * px) * size,
          y + (py + 0.12) * size,
          ez + (Math.sin(at) * 0.52 + Math.cos(at) * px) * size,
        ],
        [-at, 0, 0],
        [size * 0.62, size * 0.8 * open, size * 0.62],
      );
    }
  }

  private stars(x: number, y: number, z: number, time: number): void {
    for (let i = 0; i < 3; i++) {
      const angle = time * 7 + (i * TAU) / 3;
      this.parts.stars.put(
        [x + Math.cos(angle) * 30, y + 4 * Math.sin(time * 11), z + Math.sin(angle) * 30],
        [time * 3, 0, 0],
        [1, 1, 1],
      );
    }
  }

  update({ world, events, dt, time, focus }: Frame): void {
    const { parts, jolts } = this;
    for (const part of Object.values(parts)) part.begin();
    for (const { type, x, y } of events)
      if (type === 'foe-hit' || type === 'foe-block' || type === 'clash')
        for (const foe of world.foes) if (Math.hypot(foe.x - x, foe.y - y) < 70) jolts.set(foe.id, 1);
    for (const foe of world.foes) {
      if (foe.kind !== 'bobbin' && foe.kind !== 'pompon' && foe.kind !== 'tailor') continue;
      if (Math.abs(foe.x - focus.x) > 1300 || Math.abs(foe.y - focus.y) > 1300) continue;
      const jolt = (jolts.get(foe.id) ?? 0) * Math.exp(-7 * dt);
      jolts.set(foe.id, jolt);
      const squash = 0.26 * jolt * Math.cos(jolt * 9);
      const born = foe.mood === 'rising' ? up(foe.since) : 1;
      if (born <= 0) continue;
      const look = Math.atan2(world.top.y - foe.y, world.top.x - foe.x);
      const tint = SILKS[tintOf(foe.id)]!;
      const floor = heightAt(foe.x, foe.y);
      if (foe.kind === 'bobbin') this.bobbin(world, foe, tint, look, squash, born, floor, time);
      else if (foe.kind === 'pompon') this.pompon(world, foe, tint, look, squash, born, floor, time);
      else this.tailor(foe, look, squash, born, floor, time);
    }
    for (const part of Object.values(parts)) part.end();
  }

  private bobbin(
    world: Frame['world'],
    foe: Foe,
    tint: THREE.Color,
    look: number,
    squash: number,
    born: number,
    floor: number,
    time: number,
  ): void {
    const { parts } = this;
    const { isOn, thread } = riderOf(world, foe);
    // It lies across its thread like a wheel, and rolls.
    const way = thread ? Math.atan2(thread.b.y - thread.a.y, thread.b.x - thread.a.x) : foe.angle;
    const run = isOn ? way : Math.atan2(foe.vy, foe.vx);
    const isDizzy = foe.mood === 'dizzy';
    const wind = foe.mood === 'warning' ? clamp(foe.since / BOBBIN.warn, 0, 1) : 0;
    const shake = wind * 3 * Math.sin(time * 70);
    const y =
      floor +
      (isOn ? HIGH + 10 : 28) +
      (isDizzy ? 14 * Math.abs(Math.sin(foe.since * 9)) * Math.exp(-foe.since) : 0);
    const size = (1.05 + 0.1 * wind) * born;
    const scale = [size * (1 + squash), size * (1 - squash), size * (1 + squash)] as const;
    // Its axle lies crosswise: a quarter turn, then it rolls round it.
    const turn = -run + Math.PI / 2;
    const tilt = isDizzy ? Math.PI / 2 + 0.5 * Math.sin(time * 9) : Math.PI / 2;
    parts.flanges.put([foe.x + shake, y, foe.y], [turn, foe.turn, tilt], scale);
    parts.yarn.put([foe.x + shake, y, foe.y], [turn, foe.turn, tilt], scale, tint);
    this.face(
      [foe.x + shake, y + 15 * size, foe.y],
      look,
      { apart: 0.62, out: 15, size: 8.5 * born },
      foe,
      time,
    );
    if (isDizzy) this.stars(foe.x, y + 44, foe.y, time);
  }

  private pompon(
    world: Frame['world'],
    foe: Foe,
    tint: THREE.Color,
    look: number,
    squash: number,
    born: number,
    floor: number,
    time: number,
  ): void {
    const { parts } = this;
    const { does, low, since } = riderOf(world, foe);
    const isDown = does === 'sit';
    const wind = does === 'warn' ? clamp(since / POMPON.warn, 0, 1) : 0;
    const land = isDown ? Math.exp(-since * 7) * Math.cos(since * 22) : 0;
    const high = 92 + 46 * wind;
    const y = floor + 36 + (high - 36) * (1 - low) + 4 * Math.sin(time * 2 + foe.id) * (1 - low);
    const fat = 1.12 + 0.12 * wind;
    parts.pompon.put(
      [foe.x, y - 12 * Math.max(0, land), foe.y],
      [time * 0.3 + foe.id, 0.2 * Math.sin(time * 1.7), 0],
      [
        fat * born * (1 + squash + 0.3 * land),
        fat * born * (1 - squash - 0.4 * land),
        fat * born * (1 + squash + 0.3 * land),
      ],
      tint,
    );
    this.face([foe.x, y + 12, foe.y], look, { apart: 0.4, out: 32, size: 10.5 * born }, foe, time);
    // Little feet that kick when it falls.
    for (const side of [-1, 1]) {
      const angle = look + side * 0.7;
      const kick = does === 'hang' || does === 'warn' ? Math.sin(time * 5 + side) * 4 : 0;
      parts.feet.put(
        [foe.x + Math.cos(angle) * 24, y - 32 + kick, foe.y + Math.sin(angle) * 24],
        [-look, 0, 0],
        [10 * born, 6 * born, 7.5 * born],
      );
    }
    if (isDown) this.stars(foe.x, y + 52, foe.y, time);
  }

  private tailor(foe: Foe, look: number, squash: number, born: number, floor: number, time: number): void {
    const { parts } = this;
    const isDizzy = foe.mood === 'dizzy';
    const isOff = foe.mood === 'charging';
    const wind = foe.mood === 'warning' ? clamp(foe.since / TAILOR.warn, 0, 1) : 0;
    const speed = Math.hypot(foe.vx, foe.vy);
    const step = Math.sin(time * (isOff ? 34 : 13) + foe.id) * Math.min(1, speed / 120);
    const at = isDizzy ? time * 9 : foe.angle;
    const y = floor + 33 + Math.abs(step) * 6 - 5 * wind;
    const lean = isOff ? -0.3 : 0.28 * wind + (isDizzy ? 0.3 * Math.sin(time * 9) : 0);
    const back = wind * 12;
    const [x, z] = [foe.x - Math.cos(at) * back, foe.y - Math.sin(at) * back];
    const scale = [born * (1 + squash), born * (1 - squash - 0.12 * wind), born * (1 + squash)] as const;
    parts.cushion.put([x, y, z], [-at, 0, lean], scale);
    parts.tools.put([x, y, z], [-at, 0, lean], scale);
    this.face([x, y + 9, z], isDizzy ? look : at, { apart: 0.5, out: 23, size: 8.5 * born }, foe, time);
    for (const side of [-1, 1]) {
      const angle = at + (side * Math.PI) / 2;
      parts.feet.put(
        [
          x + Math.cos(angle) * 14 + Math.cos(at) * step * side * 12,
          floor + 6 + Math.max(0, step * side) * 7,
          z + Math.sin(angle) * 14 + Math.sin(at) * step * side * 12,
        ],
        [-at, 0, 0],
        [12, 7, 8],
      );
    }
    if (isDizzy) this.stars(x, y + 58, z, time);
  }

  /** From its thread down to each pompon; from each tailor to the end it holds. */
  private cords({ world, focus, time }: Frame, ropes: Ropes): void {
    const { points } = this;
    for (const foe of world.foes) {
      if (Math.abs(foe.x - focus.x) > 1300 || Math.abs(foe.y - focus.y) > 1300 || foe.mood === 'rising')
        continue;
      const isPompon = foe.kind === 'pompon';
      if (!isPompon && foe.kind !== 'tailor') continue;
      const { thread, at, low, isOn, does, since } = riderOf(world, foe);
      if (!thread?.isWhole || (!isPompon && !isOn)) continue;
      const from = isPompon ? pointOn(thread, at) : thread.b;
      const wind = does === 'warn' ? clamp(since / POMPON.warn, 0, 1) : 0;
      const [h0, h1] = isPompon
        ? [HIGH + 4, heightAt(foe.x, foe.y) + 66 + (56 + 46 * wind) * (1 - low)]
        : [HIGH, 42];
      const count = 14;
      const long = Math.hypot(foe.x - from.x, foe.y - from.y);
      for (let i = 0; i < count; i++) {
        const share = i / (count - 1);
        // Slack it hangs in a bow over its thread; stretched it is straight.
        const bow = Math.sin(Math.PI * share) * Math.max(0, 1 - long / 130);
        points[i * 3] = from.x + (foe.x - from.x) * share + bow * 26 * Math.cos(foe.id);
        points[i * 3 + 1] = h0 + (h1 - h0) * share + bow * 30 + (isPompon ? 0 : Math.sin(time * 20) * 1.5);
        points[i * 3 + 2] = from.y + (foe.y - from.y) * share + bow * 26 * Math.sin(foe.id);
      }
      const tint = SILKS[isPompon ? tintOf(foe.id) : thread.tint]!;
      ropes.lay({
        points,
        count,
        thick: () => 4.6,
        color: (_share, _long, out) => out.copy(tint).lerp(CREAM, 0.25),
        glow: 0.15,
      });
    }
  }
}
