// Things that fly off other things. Each pool is one shape, drawn as many copies with a hard cap: they tumble, fall,
// bounce on the real ground, squash if they are soft, and sink away at the end. Nothing here glows or fades.
import * as THREE from 'three';
import type { Vec } from '../../../math/index.ts';
import { clamp } from '../../../math/index.ts';
import { rippleHeightAt } from '../../ground/index.ts';
import type { Frame } from '../../stage/index.ts';
import { addInstances, hideInstances, showInstances, writeColor } from './instances.ts';
import { between, chance } from './random.ts';
import { tint } from './colors.ts';

/** tumble: falls and bounces. dart: points along its flight. away: a freed motion, hopping off for good. rise: floats up in a slow turn, then goes. */
export type Motion = 'tumble' | 'dart' | 'away' | 'rise';
const MOTIONS: readonly Motion[] = ['tumble', 'dart', 'away', 'rise'];

/** What the pieces of a pool are made of. */
export interface DebrisHabits {
  capacity: number;
  /** Units per second squared. */
  gravity: number;
  /** Share of falling speed kept on a bounce. */
  bounce: number;
  /** Share of sideways speed kept on touching down. */
  slide: number;
  /** Share of speed lost to the air, per second. */
  drag: number;
  castsShadow?: boolean;
  /** How much it flattens when it lands, 0..1. */
  softness?: number;
  /** Light enough to be dragged about by the Holds. */
  isLight?: boolean;
  /** How many units across the shape itself is. */
  shapeSize?: number;
  /** Everything in this pool is drawn this much larger. */
  enlarge?: number;
}

/** The force that drags light things along at a place. */
export type Pull = (position: Vec) => Vec;

// One piece is a run of numbers in a single array. These are the places in that run.
const X = 0;
const HEIGHT = 1;
const Y = 2;
const SPEED_X = 3;
const SPEED_UP = 4;
const SPEED_Y = 5;
/** Four numbers: a quaternion. */
const POSE = 6;
/** Three numbers: turning speed round each axis. */
const SPIN = 10;
const SIZE_X = 13;
const SIZE_Y = 14;
const SIZE_Z = 15;
/** Below zero while it waits to appear. */
const AGE = 16;
const LIFE = 17;
/** Height of the ground below it; NaN until first asked for. */
const GROUND = 18;
const SQUASH = 19;
const MOTION = 20;
/** Three numbers: red, green, blue. */
const COLOR = 21;
const STRIDE = 24;

/** The ground is asked for again only this often, each piece on its own frame. */
const FRAMES_BETWEEN_GROUND_CHECKS = 5;
/** How far past the edge of the picture pieces are still drawn, in units. */
const VISIBLE_MARGIN = 120;
/** Landing slower than this ends the bouncing, in units per second. */
const SETTLING_SPEED = 46;
const FORWARD = new THREE.Vector3(0, 0, 1);

const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const scale = new THREE.Vector3();
const pose = new THREE.Quaternion();
const heading = new THREE.Vector3();
const place: Vec = { x: 0, y: 0 };
/** The piece being moved, in full precision until it is stored again. */
const flight = { age: 0, speedX: 0, speedUp: 0, speedY: 0, height: 0, squash: 0 };

export class DebrisPool {
  private readonly mesh: THREE.InstancedMesh;
  private readonly pieces: Float32Array;
  private readonly habits: Required<DebrisHabits>;
  private count = 0;
  private lastReplaced = 0;
  private frameCount = 0;
  constructor(
    scene: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    habits: DebrisHabits,
  ) {
    this.habits = { castsShadow: true, softness: 0, isLight: false, shapeSize: 1, enlarge: 1, ...habits };
    this.pieces = new Float32Array(habits.capacity * STRIDE);
    this.mesh = addInstances(scene, geometry, material, habits.capacity, this.habits.castsShadow);
  }

  clear(): void {
    this.count = 0;
    hideInstances(this.mesh);
  }

  /** Sends one piece flying. When the pool is full, an old one gives way. */
  add(
    x: number,
    height: number,
    y: number,
    speedX: number,
    speedUp: number,
    speedY: number,
    sizeX: number,
    sizeY: number,
    sizeZ: number,
    life: number,
    color: string,
    motion: Motion = 'tumble',
    delay = 0,
    spin = 9,
  ): void {
    const { pieces } = this;
    const { enlarge } = this.habits;
    const at = this.claimPlace() * STRIDE;
    const { r, g, b } = tint(color);
    const shade = between(0.86, 1.1);
    pose.set(chance() - 0.5, chance() - 0.5, chance() - 0.5, chance() - 0.5).normalize();
    pieces[at + X] = x;
    pieces[at + HEIGHT] = height;
    pieces[at + Y] = y;
    pieces[at + SPEED_X] = speedX;
    pieces[at + SPEED_UP] = speedUp;
    pieces[at + SPEED_Y] = speedY;
    pose.toArray(pieces, at + POSE);
    pieces[at + SPIN] = between(-spin, spin);
    pieces[at + SPIN + 1] = between(-spin, spin);
    pieces[at + SPIN + 2] = between(-spin, spin);
    pieces[at + SIZE_X] = sizeX * enlarge;
    pieces[at + SIZE_Y] = sizeY * enlarge;
    pieces[at + SIZE_Z] = sizeZ * enlarge;
    pieces[at + AGE] = -delay;
    pieces[at + LIFE] = life;
    pieces[at + GROUND] = NaN;
    pieces[at + SQUASH] = 0;
    pieces[at + MOTION] = MOTIONS.indexOf(motion);
    pieces[at + COLOR] = r * shade;
    pieces[at + COLOR + 1] = g * shade;
    pieces[at + COLOR + 2] = b * shade;
  }

  private claimPlace(): number {
    const { capacity } = this.habits;
    if (this.count < capacity) return this.count++;
    this.lastReplaced = (this.lastReplaced + 1) % capacity;
    return this.lastReplaced;
  }

  /** `travel` is the share of its speed a piece really covers: less when motion is reduced. */
  update(frame: Frame, dt: number, travel: number, pull?: Pull): void {
    if (!this.count && !this.mesh.visible) return;
    this.frameCount++;
    const { pieces } = this;
    const { visible } = frame;
    const visibleRadius = visible.r + VISIBLE_MARGIN;
    const step = dt * travel;
    let shown = 0;
    let colorsChanged = false;
    for (let i = this.count - 1; i >= 0; i--) {
      const at = i * STRIDE;
      const age = (flight.age = pieces[at + AGE] = pieces[at + AGE]! + dt);
      if (age >= pieces[at + LIFE]!) {
        this.remove(at);
        continue;
      }
      if (age < 0) continue;
      this.move(at, i, frame, dt, step, pull);
      if (Math.hypot(pieces[at + X]! - visible.x, pieces[at + Y]! - visible.y) > visibleRadius) continue;
      this.draw(at, step, shown);
      if (this.paint(at, shown)) colorsChanged = true;
      shown++;
    }
    showInstances(this.mesh, shown, colorsChanged);
  }

  /** The last piece takes the empty place. */
  private remove(at: number): void {
    const last = --this.count * STRIDE;
    if (last !== at) this.pieces.copyWithin(at, last, last + STRIDE);
  }

  private move(at: number, i: number, frame: Frame, dt: number, step: number, pull?: Pull): void {
    const { pieces, habits } = this;
    const motion = MOTIONS[pieces[at + MOTION]!]!;
    const floor = this.floorUnder(at, i, frame);
    const kept = Math.exp(-habits.drag * dt);
    flight.speedX = pieces[at + SPEED_X]! * kept;
    flight.speedY = pieces[at + SPEED_Y]! * kept;
    flight.speedUp = pieces[at + SPEED_UP]!;
    if (pull && habits.isLight) {
      place.x = pieces[at + X]!;
      place.y = pieces[at + Y]!;
      const force = pull(place);
      flight.speedX += force.x * dt * 0.8;
      flight.speedY += force.y * dt * 0.8;
    }
    if (motion === 'rise') floatUp(flight.age / pieces[at + LIFE]!, dt);
    else flight.speedUp -= habits.gravity * dt;
    flight.height = pieces[at + HEIGHT]! + flight.speedUp * step;
    flight.squash = pieces[at + SQUASH]! * Math.exp(-7 * dt);
    if (flight.height < floor && flight.speedUp < 0) this.land(at, floor, motion);
    pieces[at + X] = pieces[at + X]! + flight.speedX * step;
    pieces[at + Y] = pieces[at + Y]! + flight.speedY * step;
    pieces[at + HEIGHT] = flight.height;
    pieces[at + SPEED_X] = flight.speedX;
    pieces[at + SPEED_UP] = flight.speedUp;
    pieces[at + SPEED_Y] = flight.speedY;
    pieces[at + SQUASH] = flight.squash;
  }

  /** Lowest its centre may go: the ground, and whatever wave is running through it. */
  private floorUnder(at: number, i: number, frame: Frame): number {
    const { pieces } = this;
    const x = pieces[at + X]!;
    const y = pieces[at + Y]!;
    const isDue = (this.frameCount + i) % FRAMES_BETWEEN_GROUND_CHECKS === 0;
    if (isDue || Number.isNaN(pieces[at + GROUND]!)) pieces[at + GROUND] = frame.ground(x, y);
    const ground = pieces[at + GROUND]!;
    const isNearGround = pieces[at + HEIGHT]! < ground + 60;
    return ground + pieces[at + SIZE_Y]! * 0.55 + (isNearGround ? rippleHeightAt(x, y) : 0);
  }

  private land(at: number, floor: number, motion: Motion): void {
    const { pieces, habits } = this;
    const impact = -flight.speedUp;
    flight.height = floor;
    flight.squash = Math.max(flight.squash, habits.softness * clamp(impact / 320, 0, 1));
    if (motion === 'away') {
      flight.speedUp = between(150, 230);
      return;
    }
    const settles = impact < SETTLING_SPEED;
    flight.speedUp = settles ? 0 : impact * habits.bounce * between(0.8, 1.15);
    flight.speedX *= habits.slide;
    flight.speedY *= habits.slide;
    const spinKept = settles ? 0.4 : 0.8;
    for (let axis = 0; axis < 3; axis++) pieces[at + SPIN + axis] = pieces[at + SPIN + axis]! * spinKept;
  }

  private draw(at: number, step: number, index: number): void {
    const { pieces, habits } = this;
    const { age } = flight;
    const life = pieces[at + LIFE]!;
    const ending = clamp((life - age) / Math.min(0.5, life * 0.3), 0, 1);
    const size = (Math.min(1, 0.45 + age * 12) * ending * (2 - ending)) / habits.shapeSize;
    position.set(pieces[at + X]!, flight.height, pieces[at + Y]!);
    scale.set(pieces[at + SIZE_X]! * size, pieces[at + SIZE_Y]! * size, pieces[at + SIZE_Z]! * size);
    if (MOTIONS[pieces[at + MOTION]!] === 'dart') pointAlongFlight();
    else this.turn(at, step);
    matrix.compose(position, pose, scale);
    if (flight.squash > 0.01) flatten(flight.squash, pieces[at + SIZE_Y]!);
    matrix.toArray(this.mesh.instanceMatrix.array, index * 16);
  }

  private paint(at: number, index: number): boolean {
    const { pieces } = this;
    return writeColor(
      this.mesh,
      index,
      pieces[at + COLOR]!,
      pieces[at + COLOR + 1]!,
      pieces[at + COLOR + 2]!,
    );
  }

  /** Turns the piece by its spin, and leaves the result in `pose`. */
  private turn(at: number, step: number): void {
    const { pieces } = this;
    pose.fromArray(pieces, at + POSE);
    const half = step * 0.5;
    const spinX = pieces[at + SPIN]! * half;
    const spinY = pieces[at + SPIN + 1]! * half;
    const spinZ = pieces[at + SPIN + 2]! * half;
    const { x, y, z, w } = pose;
    pose
      .set(
        x + spinX * w + spinY * z - spinZ * y,
        y + spinY * w + spinZ * x - spinX * z,
        z + spinZ * w + spinX * y - spinY * x,
        w - spinX * x - spinY * y - spinZ * z,
      )
      .normalize()
      .toArray(pieces, at + POSE);
  }
}

/** Up quickly, slower and slower, on a gently curving path. */
function floatUp(progress: number, dt: number): void {
  flight.speedUp = 46 * Math.sin(Math.min(1, progress * 1.25) * Math.PI) * (1 - progress * 0.4);
  const cos = Math.cos(dt * 0.5);
  const sin = Math.sin(dt * 0.5);
  const { speedX, speedY } = flight;
  flight.speedX = speedX * cos - speedY * sin;
  flight.speedY = speedX * sin + speedY * cos;
}

/** Long and thin when fast, stubby when slow. */
function pointAlongFlight(): void {
  const { speedX, speedUp, speedY } = flight;
  const speed = Math.hypot(speedX, speedUp, speedY);
  heading.set(speedX, speedUp, speedY).divideScalar(speed || 1);
  pose.setFromUnitVectors(FORWARD, heading);
  scale.z *= clamp(speed / 260, 0.35, 1.8);
}

/** Pressed lower and wider in the world's own directions, whichever way the piece lies. */
function flatten(squash: number, sizeY: number): void {
  const lower = 1 - squash;
  const wider = 1 + squash * 0.6;
  const rows = matrix.elements;
  for (let column = 0; column < 12; column += 4) {
    rows[column] = rows[column]! * wider;
    rows[column + 1] = rows[column + 1]! * lower;
    rows[column + 2] = rows[column + 2]! * wider;
  }
  rows[13] = rows[13]! - squash * sizeY * 0.4;
}
