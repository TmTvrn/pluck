// Colour on the move: glossy liquid drops lifting off the land and bursting back out — always parting clear of the player.
import * as THREE from 'three';
import { TAU } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import type { GameEvent, World } from '../../model/index.ts';
import { LAKE, TINTS, tintAt } from '../../model/index.ts';
import { BOSS, FOES, MOVE, paintAt } from '../../sim/index.ts';
import { MINT, TINT_COLORS, awake } from '../materials.ts';
import type { Frame, Part } from '../part.ts';

const DROPS = 520;
/** Radius around the spinning top that flying colour streams part around so the player is never hidden. */
const PLAYER_CLEAR = 96;

/** Pick a pure, clean glaze pigment at (x, y) — never a muddy olive-brown RGB blend. */
function pureGlazeAt(x: number, y: number): THREE.Color {
  const raw = tintAt(x, y);
  const low = Math.floor(raw);
  const high = Math.min(TINTS.length - 1, low + 1);
  const pick = Math.random() < raw - low ? high : low;
  return new THREE.Color(TINT_COLORS[TINTS[pick]!]);
}

/** Wet liquid teardrop oriented along +X: plump round front nose, sleek concave taper to a fine tail behind. */
function teardropGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  // Front rounded hemisphere: y from +1.0 (nose tip) down to +0.2 (widest belly).
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI * 0.55);
    pts.push(new THREE.Vector2(Math.sin(a) * 0.96, 0.2 + Math.cos(a) * 0.85));
  }
  // Concave wet trailing tail: y from +0.2 down to -2.75 (sharp tip).
  const tailSteps = 10;
  for (let i = 1; i <= tailSteps; i++) {
    const u = i / tailSteps;
    const r = Math.max(0.0, 0.95 * (1 - u) ** 2.2);
    const y = 0.2 - u * 2.95;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 12);
  // Rotate so +Y (nose) points along +X (direction of travel) and tail trails along -X.
  geo.rotateZ(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Glossy wet paint droplet with a crisp specular highlight and clean vibrant body colour. */
function dropletMaterial(): THREE.MeshPhysicalMaterial {
  const mat = awake('#ffffff');
  mat.roughness = 0.04;
  mat.clearcoat = 1.0;
  mat.clearcoatRoughness = 0.03;
  return patchShader(mat, {
    name: 'white-wet-droplet',
    fragment: {
      after: {
        lights_fragment_end: `
  // Crisp wet specular glint on the rounded head + clean internal glaze bounce so drops never look muddy.
  vec3 dropH = normalize(geometryViewDir + normalize(vec3(-0.45, 0.78, -0.35)));
  float dropSpec = pow(max(dot(geometryNormal, dropH), 0.0), 48.0);
  float dropRim = pow(1.0 - max(dot(geometryNormal, geometryViewDir), 0.0), 2.8);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.36;
  reflectedLight.directSpecular += vec3(1.0, 0.99, 0.96) * (dropSpec * 1.15 + dropRim * 0.28);`,
      },
    },
  });
}

interface Drop {
  from: THREE.Vector3;
  to: THREE.Vector3;
  age: number;
  lasts: number;
  size: number;
  /** How high it arcs, and how far it swings to the side. */
  rise: number;
  swing: number;
  isStolen: boolean;
  /** Rim spray and close bead pops start right at the top and stay small, so they skip PLAYER_CLEAR deflection. */
  skipClear: boolean;
}

export class Streams implements Part {
  private readonly drops: Drop[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly owed = new Map<number, number>();
  private next = 0;

  constructor(scene: THREE.Scene) {
    // True wet teardrop geometry with high-gloss specular highlight.
    this.mesh = new THREE.InstancedMesh(teardropGeometry(), dropletMaterial(), DROPS);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    for (let i = 0; i < DROPS; i++) {
      this.mesh.setColorAt(i, new THREE.Color('#fff'));
      const [from, to] = [new THREE.Vector3(), new THREE.Vector3()];
      this.drops.push({
        from,
        to,
        age: 1,
        lasts: 1,
        size: 0,
        rise: 0,
        swing: 0,
        isStolen: true,
        skipClear: false,
      });
    }
    scene.add(this.mesh);
  }

  update({ world, events, dt, focus, calm }: Frame): void {
    const share = calm ? 0.4 : 1;
    for (const event of events) this.release(event, share);
    for (const foe of world.foes)
      if (foe.isDrinking && Math.hypot(foe.x - focus.x, foe.y - focus.y) < 1300)
        this.steal(world, foe.id, foe, 26, FOES.drinks, 20 * share * dt);
    const { boss, top } = world;
    if (boss.mood === 'drinking') this.steal(world, 0, boss, 52, BOSS.drinkFrom, 420 * share * dt);
    else if (boss.mood === 'warning' && boss.act === 'blast')
      this.steal(world, 0, boss, 52, 800, 120 * share * dt, boss.gaze);
    else if (boss.mood === 'awake') this.steal(world, 0, boss, 52, 700, 26 * share * dt);

    // Skating over Fern Lake: fling glossy aqua water droplets off the rim of a fast top.
    const lakeDist = Math.hypot(top.x - LAKE.x, top.y - LAKE.y);
    const speed = Math.hypot(top.vx, top.vy);
    if (lakeDist < LAKE.r - 10 && speed > 210) this.lakeSpray(top, speed, share * dt);

    this.move(dt, top.x, top.y);
  }

  /** Flings crisp aqua water droplets tangentially off the rim of a fast top skating across Fern Lake. */
  private lakeSpray(
    top: { x: number; y: number; vx: number; vy: number },
    speed: number,
    dtShare: number,
  ): void {
    let owed = (this.owed.get(-1) ?? 0) + (speed / 440) * 32 * dtShare;
    const travel = Math.atan2(top.vy, top.vx);
    for (; owed >= 1; owed--) {
      const side = Math.random() < 0.5 ? 1 : -1;
      const rimAngle = travel + side * (1.25 + (Math.random() - 0.5) * 0.55);
      const flingAngle = rimAngle + side * (0.45 + Math.random() * 0.45);
      const rim = MOVE.r * 0.96;
      const fx = top.x + Math.cos(rimAngle) * rim;
      const fz = top.y + Math.sin(rimAngle) * rim;
      const reach = 38 + Math.random() * 58 + (speed / 700) * 28;
      const drop = this.take(new THREE.Color(Math.random() < 0.45 ? '#b4f9ff' : '#4ce5f5'));
      drop.from.set(fx, 6, fz);
      drop.to.set(fx + Math.cos(flingAngle) * reach, 2, fz + Math.sin(flingAngle) * reach);
      drop.lasts = 0.22 + Math.random() * 0.14;
      drop.size = 3.2 + Math.random() * 2.4;
      drop.rise = 16 + Math.random() * 22;
      drop.swing = 0;
      drop.isStolen = false;
      drop.skipClear = true;
    }
    this.owed.set(-1, owed);
  }

  /** Lifts drops off coloured ground near a thief and sends them into it. */
  private steal(
    world: World,
    id: number,
    thief: { x: number; y: number },
    height: number,
    reach: number,
    count: number,
    lane?: number,
  ): void {
    let owed = (this.owed.get(id) ?? 0) + count;
    for (; owed >= 1; owed--) {
      const sideBias = lane === undefined ? 0 : (Math.random() > 0.5 ? 1 : -1) * (0.06 + Math.random() * 0.1);
      const angle = lane === undefined ? Math.random() * TAU : lane + sideBias;
      const away = reach * (0.3 + 0.7 * Math.sqrt(Math.random()));
      const x = thief.x + Math.cos(angle) * away;
      const y = thief.y + Math.sin(angle) * away;
      if (paintAt(world.paint, x, y) < 0.15) continue;
      const drop = this.take(pureGlazeAt(x, y));
      drop.from.set(x, 4, y);
      drop.to.set(thief.x, height, thief.y);
      drop.lasts = 0.45 + away / 900 + Math.random() * 0.3;
      drop.size = 5.5 + Math.random() * 8;
      // Keep blast-lane suction lower and hugging the lane edges so it never obscures the player.
      drop.rise = lane === undefined ? 40 + Math.random() * 55 : 14 + Math.random() * 20;
      drop.swing = lane === undefined ? away * 0.35 : (sideBias > 0 ? 1 : -1) * (35 + Math.random() * 35);
      drop.isStolen = true;
      drop.skipClear = false;
    }
    this.owed.set(id, owed);
  }

  /** Bursting back out, to land where the colour lands — plus wet bead pops and happy trail-complete reward bursts. */
  private release({ type, x, y, size = 200, n = 1, tint }: GameEvent, share: number): void {
    if (type === 'drop') {
      const step = Math.min(8, Math.max(0, n - 1));
      const count = Math.max(2, Math.round((4 + step * 0.9) * share));
      const base = tint === undefined ? pureGlazeAt(x, y) : new THREE.Color(TINT_COLORS[TINTS[tint]!]);
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * TAU + (Math.random() - 0.5) * 0.45;
        const away = 22 + step * 7 + Math.random() * 22;
        const drop = this.take(base.clone());
        drop.from.set(x, 10, y);
        drop.to.set(x + Math.cos(angle) * away, 2, y + Math.sin(angle) * away);
        drop.lasts = 0.24 + step * 0.02 + Math.random() * 0.1;
        drop.size = 3.6 + step * 0.42 + Math.random() * 1.8;
        drop.rise = 28 + step * 7 + Math.random() * 18;
        drop.swing = 0;
        drop.isStolen = false;
        drop.skipClear = true;
      }
      return;
    }

    if (type === 'drops-all') {
      // Happy sunlit mint, warm gold & pure glaze reward shower (clearly joyful, never danger).
      const count = Math.max(10, Math.round((22 + Math.min(10, n)) * share));
      const own = tint === undefined ? pureGlazeAt(x, y) : new THREE.Color(TINT_COLORS[TINTS[tint]!]);
      const rewardPalette = [new THREE.Color(MINT), new THREE.Color('#ffe466'), own];
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * TAU + (Math.random() - 0.5) * 0.22;
        const away = 68 + Math.random() * 105;
        const drop = this.take(rewardPalette[i % rewardPalette.length]!.clone());
        drop.from.set(x, 16, y);
        drop.to.set(x + Math.cos(angle) * away, 2, y + Math.sin(angle) * away);
        drop.lasts = 0.42 + Math.random() * 0.24;
        drop.size = 5.2 + Math.random() * 4.2;
        drop.rise = 75 + Math.random() * 82;
        drop.swing = 0;
        drop.isStolen = false;
        drop.skipClear = true;
      }
      return;
    }

    if (type !== 'bloom') return;
    const isHollow = size >= 340;
    const count = Math.min(isHollow ? 140 : 90, (isHollow ? 36 : 6) + size / (isHollow ? 5.5 : 8)) * share;
    for (let i = 0; i < count; i++) {
      const angle = isHollow
        ? (i / Math.max(1, count)) * TAU + (Math.random() - 0.5) * 0.18
        : Math.random() * TAU;
      const away =
        size * (isHollow ? 0.45 + 0.72 * Math.sqrt(Math.random()) : 0.25 + 0.75 * Math.sqrt(Math.random()));
      const [toX, toY] = [x + Math.cos(angle) * away, y + Math.sin(angle) * away];
      const isOwn = tint !== undefined && i % 3 > 0;
      const drop = this.take(isOwn ? new THREE.Color(TINT_COLORS[TINTS[tint]!]) : pureGlazeAt(toX, toY));
      drop.from.set(x, isHollow ? 36 : 30, y);
      drop.to.set(toX, 2, toY);
      drop.lasts = isHollow ? 0.55 + Math.random() * 0.55 : 0.35 + Math.random() * 0.45;
      drop.size = isHollow ? 6.5 + Math.random() * 9.5 : 5 + Math.random() * 10;
      drop.rise = isHollow ? 110 + Math.random() * 175 : 70 + Math.random() * 160;
      drop.swing = 0;
      drop.isStolen = false;
      drop.skipClear = false;
    }
  }

  private take(color: THREE.Color): Drop {
    // The first one that has landed, so that only as many are drawn as fly.
    let index = this.drops.findIndex(({ age, lasts }) => age >= lasts);
    if (index < 0) {
      index = this.next;
      this.next = (this.next + 1) % DROPS;
    }
    this.mesh.setColorAt(index, color);
    this.mesh.instanceColor!.needsUpdate = true;
    const drop = this.drops[index]!;
    drop.age = 0;
    return drop;
  }

  private readonly at = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly place = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly long = new THREE.Vector3(1, 0, 0);

  private move(dt: number, topX: number, topY: number): void {
    const { at, last, size, place, turn, long } = this;
    let count = 0;
    this.drops.forEach((drop, i) => {
      drop.age += dt;
      const t = drop.age / drop.lasts;
      if (t >= 1) {
        this.mesh.setMatrixAt(i, place.makeScale(0, 0, 0));
        return;
      }
      count = i + 1;
      where(drop, Math.max(0, t - 0.02), last, topX, topY);
      where(drop, t, at, topX, topY);
      last.subVectors(at, last);
      const speed = last.length();
      if (speed > 0.01) turn.setFromUnitVectors(long, last.divideScalar(speed));
      // Keep the teardrop nose plump and round while its tail elongates gently with speed.
      const grown = drop.size * (drop.isStolen ? Math.min(1, t * 6) * (1 - 0.55 * t) : 1 - 0.45 * t * t);
      const stretch = 0.92 + Math.min(0.85, speed * 0.038);
      size.set(grown * stretch, grown * 0.84, grown * 0.84);
      this.mesh.setMatrixAt(i, place.compose(at, turn, size));
    });
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Where a drop is, `t` of the way through its flight, smoothly parting around the player so they are never hidden. */
function where(
  { from, to, rise, swing, isStolen, skipClear }: Drop,
  t: number,
  out: THREE.Vector3,
  topX: number,
  topY: number,
): void {
  const far = isStolen ? t * t * (1.4 - 0.4 * t) : 1 - (1 - t) ** 1.7;
  out.lerpVectors(from, to, far);
  const arch = Math.sin(Math.PI * Math.min(1, isStolen ? t ** 0.7 : t));
  out.y += rise * arch;
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const away = Math.hypot(dx, dz) || 1;
  out.x += (-dz / away) * swing * arch;
  out.z += (dx / away) * swing * arch;

  if (skipClear) return;
  // Part drops smoothly outside PLAYER_CLEAR so the spinning top always stays completely readable.
  const px = out.x - topX;
  const pz = out.z - topY;
  const pDist = Math.hypot(px, pz);
  if (pDist < PLAYER_CLEAR) {
    const push = (PLAYER_CLEAR - pDist) * 1.05;
    if (pDist > 0.1) {
      out.x += (px / pDist) * push;
      out.z += (pz / pDist) * push;
    } else {
      out.x += (-dz / away) * push;
      out.z += (dx / away) * push;
    }
    out.y = Math.min(out.y, 16);
  }
}
