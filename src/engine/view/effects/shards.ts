// What breaks: thick glazed pieces with bright raw edges. They hang for a beat, fall, bounce once and melt away.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import type { BossAct, World } from '../../model/index.ts';
import { BOSS } from '../../sim/index.ts';
import { MINT, awake } from '../materials.ts';
import type { Crowns } from './crowns.ts';

/** So many at once, in the air and on the floor. After that the oldest makes room. */
const PIECES = 60;
/** No piece lies nearer to you than this: it would hide the top. */
const HERO_CLEAR = 108;
/** Half as wide as each warning on the floor. Nothing lies in one, so that it is easy to read. */
const LANE_HALVES: Record<BossAct, number> = {
  shot: 21,
  fan: 21,
  motes: 17,
  comet: 46,
  blast: BOSS.blastHalf,
};
const LANE_ROOM = 26;

/** Thick curved porcelain shard geometry: jagged broken ceramic wedge with a glazed outer face and raw broken edges. */
function shardGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-1.1, -0.55);
  shape.lineTo(0.25, -0.95);
  shape.lineTo(1.25, -0.2);
  shape.lineTo(0.85, 0.78);
  shape.lineTo(-0.35, 0.92);
  shape.lineTo(-1.05, 0.3);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.78,
    bevelEnabled: true,
    bevelSize: 0.11,
    bevelThickness: 0.11,
    bevelSegments: 2,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);

  // Subtle ceramic curvature so it reads like a real broken piece of a ring or vessel.
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setY(i, y - (x * x + z * z) * 0.08);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Glazed outer face (clean bright instance colour) with fresh, bright, rough raw bisque along the broken side edges. */
function shardMaterial(): THREE.MeshPhysicalMaterial {
  return patchShader(awake('#ffffff'), {
    name: 'white-porcelain-shard',
    vertex: {
      after: {
        common: 'varying vec3 vShardNorm;',
        begin_vertex: 'vShardNorm = normalize(normal);',
      },
    },
    fragment: {
      after: {
        common: 'varying vec3 vShardNorm;',
        roughnessmap_fragment: `
  // Top/bottom faces carry the wet glazed colour; broken vertical side walls show fresh bright raw bisque.
  float rawEdge = 1.0 - smoothstep(0.28, 0.64, abs(vShardNorm.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.99, 0.97, 0.92), rawEdge * 0.92);
  roughnessFactor = mix(roughnessFactor, 0.86, rawEdge * 0.9);`,
        lights_fragment_end: `
  // Keep shadowed glazed faces luminous and clean so gold and green shards never turn muddy brown or olive.
  float glazeFace = smoothstep(0.28, 0.64, abs(vShardNorm.y));
  reflectedLight.indirectDiffuse += diffuseColor.rgb * glazeFace * 0.34;`,
      },
    },
  });
}

interface Piece {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  rot: THREE.Vector3;
  turn: THREE.Vector3;
  scale: THREE.Vector3;
  color: THREE.Color;
  restTiltX: number;
  restTiltZ: number;
  left: number;
  maxLeft: number;
  hold: number;
  bounces: number;
  ringOnLand: boolean;
  heavy: boolean;
  ram: boolean;
  born: number;
}
export interface BurstWays {
  /** The side it flies off to. Without one it flies to all sides. */
  away?: number;
  /** How fast it is carried round as well. */
  spin?: number;
  isLow?: boolean;
  /** Big slabs that crack, wait a beat and drop, not light chips. */
  isHeavy?: boolean;
}

const none = (): Piece => ({
  at: new THREE.Vector3(),
  speed: new THREE.Vector3(),
  rot: new THREE.Vector3(),
  turn: new THREE.Vector3(),
  scale: new THREE.Vector3(1, 1, 1),
  color: new THREE.Color('#fff'),
  restTiltX: 0.3,
  restTiltZ: 0.25,
  left: 0,
  maxLeft: 1,
  hold: 0,
  bounces: 0,
  ringOnLand: false,
  heavy: false,
  ram: false,
  born: 0,
});

export class Shards {
  private readonly crowns: Crowns;
  private readonly pieces: Piece[] = [];
  private readonly rubble: THREE.InstancedMesh;
  private readonly place = new THREE.Matrix4();
  private readonly quat = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly size = new THREE.Vector3();
  private seq = 0;

  constructor(scene: THREE.Scene, crowns: Crowns) {
    this.crowns = crowns;
    this.rubble = new THREE.InstancedMesh(shardGeometry(), shardMaterial(), PIECES);
    this.rubble.castShadow = true;
    this.rubble.frustumCulled = false;
    for (let i = 0; i < PIECES; i++) {
      this.rubble.setColorAt(i, new THREE.Color('#fff'));
      this.pieces.push(none());
    }
    scene.add(this.rubble);
  }

  /** An empty place, or else that of the oldest. */
  private free(): number {
    let best = 0;
    let oldest = Infinity;
    for (let i = 0; i < PIECES; i++) {
      const { left, born } = this.pieces[i]!;
      if (left <= 0) return i;
      if (born < oldest) [best, oldest] = [i, born];
    }
    return best;
  }

  /** Splinters thrown back along the way a charged top came: more and bigger with its `power` from 0 to 1. */
  ram(x: number, y: number, power: number, backAngle: number, tint: THREE.Color, scale: number): void {
    const count = Math.max(6, Math.round((9 + power * 13) * scale));
    const baseSize = 9.5 + power * 8.5;
    const goldFlash = new THREE.Color('#ffd23e');
    const goldBright = new THREE.Color('#ffae22');
    const mintSpark = new THREE.Color(MINT);

    for (let i = 0; i < count; i++) {
      const index = this.free();
      const piece = this.pieces[index]!;
      const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
      const spread = 1.2 + power * 0.35;
      const dir = backAngle + frac * spread + (Math.random() - 0.5) * 0.22;

      const tier = i % 3;
      const sizeMult =
        i < 3
          ? 1.28 + Math.random() * 0.24
          : i < Math.ceil(count * 0.6)
            ? 0.86 + Math.random() * 0.26
            : 0.48 + Math.random() * 0.22;
      const sz = baseSize * sizeMult;

      const speed = 380 + power * 290 + tier * 145 + Math.random() * 90;
      const spawnOut = 24 + tier * 26 + Math.random() * 14;
      piece.at.set(
        x + Math.cos(dir) * spawnOut + (Math.random() - 0.5) * 14,
        28 + tier * 8 + Math.random() * 18,
        y + Math.sin(dir) * spawnOut + (Math.random() - 0.5) * 14,
      );
      piece.speed.set(Math.cos(dir) * speed, 185 + power * 120 + Math.random() * 110, Math.sin(dir) * speed);
      piece.rot.set((Math.random() - 0.5) * 0.5, dir, (Math.random() - 0.5) * 0.5);
      const tumble = 4.6 + power * 2.4 + Math.random() * 3.2;
      piece.turn.set(Math.sin(dir) * tumble, (Math.random() - 0.5) * tumble * 0.8, -Math.cos(dir) * tumble);
      piece.restTiltX = (Math.random() < 0.5 ? -1 : 1) * (0.26 + Math.random() * 0.22);
      piece.restTiltZ = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.18);
      // Sleek, sharp ceramic splinter silhouette flying back along the entry line.
      piece.scale.set(
        sz * (1.42 + Math.random() * 0.44),
        sz * (0.92 + Math.random() * 0.2),
        sz * (0.44 + Math.random() * 0.2),
      );
      const col = i % 4 === 0 ? goldFlash : i % 4 === 1 ? goldBright : i % 4 === 2 ? mintSpark : tint;
      piece.color.copy(col);
      Object.assign(piece, { heavy: false, ram: true, hold: 0, bounces: 0, ringOnLand: false });
      // Short, punchy lifetime so the ram explodes dramatically and clears fast.
      piece.maxLeft = 0.5 + power * 0.22 + Math.random() * 0.14;
      piece.left = piece.maxLeft;
      piece.born = ++this.seq;
      this.rubble.setColorAt(index, col);
    }
    this.rubble.instanceColor!.needsUpdate = true;
  }

  burst(
    x: number,
    y: number,
    count: number,
    size: number,
    color: THREE.Color,
    { away, spin = 0, isLow = false, isHeavy = false }: BurstWays = {},
  ): void {
    const tangX = away === undefined ? 0 : -Math.sin(away) * spin;
    const tangZ = away === undefined ? 0 : Math.cos(away) * spin;
    for (let i = 0; i < count; i++) {
      const index = this.free();
      const piece = this.pieces[index]!;
      // Evenly distributed angular slots across a wider fan so settled chunks spread cleanly instead of piling into one blot.
      const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
      const spread = isLow ? 3.6 : 2.85;
      const angle =
        away === undefined
          ? (i / Math.max(1, count)) * 6.28 + (Math.random() - 0.5) * 0.32
          : away + frac * spread + (Math.random() - 0.5) * 0.28;

      // Distinct size hierarchy (2 hero slabs, 4-5 medium wedges, 3 crisp smaller chips) + staggered radial landing tiers.
      const tier = i % 3;
      const sizeMult = isHeavy
        ? i < 2
          ? 1.24 + Math.random() * 0.28
          : i < 6
            ? 0.74 + Math.random() * 0.28
            : 0.42 + Math.random() * 0.24
        : 0.45 + Math.random() * 0.42;
      const sz = size * sizeMult;

      const tierSpeed = tier === 0 ? 115 : tier === 1 ? 205 : 295;
      const speed = isHeavy ? tierSpeed + Math.random() * 60 : 100 + Math.random() * 210;

      const spawnOut = isHeavy ? (isLow ? 22 + tier * 14 : 16 + tier * 14) : 6 + Math.random() * 12;
      piece.at.set(
        x + Math.cos(angle) * spawnOut + (Math.random() - 0.5) * 16,
        isHeavy ? (isLow ? 12 + Math.random() * 12 : 18 + Math.random() * 16) : 12 + Math.random() * 16,
        y + Math.sin(angle) * spawnOut + (Math.random() - 0.5) * 16,
      );
      piece.speed.set(
        Math.cos(angle) * speed + tangX,
        isHeavy ? (isLow ? 60 + Math.random() * 52 : 95 + Math.random() * 72) : 105 + Math.random() * 135,
        Math.sin(angle) * speed + tangZ,
      );
      // Initial outward tip orientation + slow heavy stoneware tumble.
      piece.rot.set((Math.random() - 0.5) * 0.7, angle, (Math.random() - 0.5) * 0.7);
      const tumble = isHeavy ? 1.5 + Math.random() * 1.9 : 3.5 + Math.random() * 4.5;
      piece.turn.set(
        Math.sin(angle) * tumble,
        (Math.random() - 0.5) * tumble * 0.7,
        -Math.cos(angle) * tumble,
      );
      // Rest tilted slightly on the floor so the thick bright raw-bisque fracture edge always remains clearly visible.
      const tiltSignX = Math.random() < 0.5 ? -1 : 1;
      const tiltSignZ = Math.random() < 0.5 ? -1 : 1;
      piece.restTiltX = tiltSignX * (0.28 + Math.random() * 0.2);
      piece.restTiltZ = tiltSignZ * (0.22 + Math.random() * 0.18);
      piece.scale.set(
        sz * (0.9 + Math.random() * 0.45),
        sz * (isHeavy ? 1.25 : 1.05),
        sz * (0.82 + Math.random() * 0.38),
      );
      piece.color.copy(color);
      piece.heavy = isHeavy || isLow;
      piece.ram = false;
      // Crack-beat: heavy chunks hang & fracture apart for a brief beat before tipping and falling.
      piece.hold = isHeavy ? 0.055 + Math.random() * 0.04 : 0;
      piece.bounces = 0;
      piece.ringOnLand = isHeavy && i < 2;
      // All shards settle quickly and melt cleanly away within 2 seconds.
      piece.maxLeft = isHeavy ? 1.35 + Math.random() * 0.48 : 0.65 + Math.random() * 0.4;
      piece.left = piece.maxLeft;
      piece.born = ++this.seq;
      // Every shard carries its own glaze colour; raw bisque white appears only on the snapped vertical edges.
      this.rubble.setColorAt(index, color);
    }
    this.rubble.instanceColor!.needsUpdate = true;
  }

  update(dt: number, world: World): void {
    this.pieces.forEach((piece, i) => {
      if (piece.left > 0) {
        piece.left -= dt;
        this.clearLanes(piece, dt, world);
      }
      const shrink = clamp(piece.left / 0.45, 0, 1);
      if (shrink > 0) {
        this.fall(piece, dt);
        if (piece.bounces > 0) this.keepApart(piece, i);
        // Splinters of a ram may first fly past you.
        if (!(piece.ram && piece.bounces === 0 && piece.at.y > 24)) this.keepOff(piece, dt, world.top);
        this.land(piece);
        this.quat.setFromEuler(this.euler.set(piece.rot.x, piece.rot.y, piece.rot.z));
        this.place.compose(piece.at, this.quat, this.size.copy(piece.scale).multiplyScalar(shrink));
      } else this.place.makeScale(0, 0, 0);
      this.rubble.setMatrixAt(i, this.place);
    });
    this.rubble.instanceMatrix.needsUpdate = true;
  }

  /** Whatever lies in a warning melts at once. */
  private clearLanes(piece: Piece, dt: number, { boss }: World): void {
    const [x, y] = [piece.at.x - boss.x, piece.at.z - boss.y];
    const half = LANE_HALVES[boss.act] + LANE_ROOM;
    for (const lane of boss.lanes) {
      const [cos, sin] = [Math.cos(lane), Math.sin(lane)];
      const along = x * cos + y * sin;
      if (along <= 30 || along >= 1180 || Math.abs(y * cos - x * sin) >= half) continue;
      piece.left = Math.min(piece.left, 0.14) - dt * 4;
      return;
    }
  }

  private fall(piece: Piece, dt: number): void {
    const { at, speed, rot, turn } = piece;
    if (piece.hold > 0) {
      // It has cracked, and leans outward before it falls.
      piece.hold -= dt;
      at.x += speed.x * dt * 0.18;
      at.z += speed.z * dt * 0.18;
      rot.addScaledVector(turn, dt * 0.45);
      return;
    }
    speed.y -= (piece.heavy ? 2900 : 1850) * dt;
    at.addScaledVector(speed, dt);
    rot.addScaledVector(turn, dt);
  }

  /** Those on the floor push one another aside, or many would look like one big blot. */
  private keepApart(piece: Piece, i: number): void {
    for (let j = i + 1; j < this.pieces.length; j++) {
      const other = this.pieces[j]!;
      if (other.left <= 0 || other.bounces === 0) continue;
      const [dx, dz] = [piece.at.x - other.at.x, piece.at.z - other.at.z];
      const room = (piece.scale.x + other.scale.x) * 1.15;
      const square = dx * dx + dz * dz;
      if (square <= 0.01 || square >= room * room) continue;
      const away = Math.sqrt(square);
      const push = ((room - away) * 0.25) / away;
      piece.at.x += dx * push;
      piece.at.z += dz * push;
      other.at.x -= dx * push;
      other.at.z -= dz * push;
    }
  }

  private keepOff(piece: Piece, dt: number, top: World['top']): void {
    const { at } = piece;
    const [dx, dz] = [at.x - top.x, at.z - top.y];
    const away = Math.hypot(dx, dz);
    if (away >= HERO_CLEAR) return;
    at.y = Math.min(at.y, 8);
    piece.left -= dt * 3.2;
    if (away <= 0.1) return;
    const push = ((HERO_CLEAR - away) * 0.42) / away;
    at.x += dx * push;
    at.z += dz * push;
  }

  /** One heavy bounce, and then it settles a little tilted, so that its bright raw edge shows. */
  private land(piece: Piece): void {
    const { at, speed, rot, turn } = piece;
    const floor = piece.scale.y * 0.42;
    if (at.y >= floor) return;
    at.y = floor;
    if (piece.bounces === 0 && Math.abs(speed.y) > 90) {
      piece.bounces = 1;
      speed.set(speed.x * 0.62, Math.abs(speed.y) * (piece.heavy ? 0.25 : 0.28), speed.z * 0.62);
      turn.multiplyScalar(0.42);
      if (!piece.ringOnLand) return;
      piece.ringOnLand = false;
      this.crowns.start(at.x, at.z, 46, 0.28, piece.color);
      return;
    }
    piece.bounces = 2;
    speed.set(speed.x * 0.24, 0, speed.z * 0.24);
    turn.multiplyScalar(0.1);
    rot.x += (piece.restTiltX - rot.x) * 0.28;
    rot.z += (piece.restTiltZ - rot.z) * 0.28;
  }
}
