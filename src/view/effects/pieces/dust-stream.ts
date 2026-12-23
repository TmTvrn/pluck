// The pull, made visible: dust and glints that lie about and are dragged along the ground by whatever drags you.
// Where the pull is strong there are many, long and quick; at its edge they thin out and stop. Read them and you can see the current you swim in.
import * as THREE from 'three';
import type { Vec } from '../../../math/index.ts';
import { clamp } from '../../../math/index.ts';
import type { Hold, LandId, Part, World } from '../../../model/index.ts';
import { pullAt } from '../../../sim/holds/index.ts';
import { addWellPull } from '../../../sim/table/index.ts';
import { LAND_LOOK } from '../../../theme/index.ts';
import type { Frame } from '../../stage/index.ts';
import { crystalStuff, flockStuff } from './debris-materials.ts';
import { tuftShape } from './debris-shapes.ts';
import { addInstances, hideInstances, showInstances, writeColor } from './instances.ts';
import { between, chance, pick } from './random.ts';

const MOST_SPECKS = 340;
const MOST_GLINTS = 60;
const GLINT_SHARE = 0.16;
/** Places asked for a pull each frame. The ones that answer get a speck. */
const TRIES_PER_FRAME = 16;
/** Pulls weaker than this, in units per second squared, carry nothing. */
const WEAKEST_PULL = 10;
/** Holds that pull less than this are left out altogether. */
const WEAKEST_HOLD = 5;
const TOP_SPEED = 330;
const FRAMES_BETWEEN_WELL_CHECKS = 20;
const FRAMES_BETWEEN_PULLS = 3;
const FRAMES_BETWEEN_GROUND_CHECKS = 6;

interface Speck extends Vec {
  vx: number;
  vy: number;
  height: number;
  ground: number;
  size: number;
  age: number;
  life: number;
  color: THREE.Color;
  isGlint: boolean;
}

/** While a Hold lets go, everything streams toward a point (or away from it, when the force is negative). */
export interface Gale extends Vec {
  force: number;
}

interface Area extends Vec {
  r: number;
}

interface SpeckColors {
  tufts: readonly THREE.Color[];
  glint: THREE.Color;
}

const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const pose = new THREE.Quaternion();
const scale = new THREE.Vector3();
const euler = new THREE.Euler(0, 0, 0, 'YXZ');

const distance = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
const isWell = (part: Part): boolean => part.kind === 'well';

export class DustStream {
  gale: Gale | undefined;
  private readonly tufts: THREE.InstancedMesh;
  private readonly glints: THREE.InstancedMesh;
  private readonly specks: Speck[] = [];
  private readonly colorsOf = new Map<LandId, SpeckColors>();
  private visibleWells: readonly Part[] = [];
  /** The world without the parts that never pull, so asking for the pull costs little. */
  private pulling: World | undefined;
  private frameCount = 0;

  constructor(scene: THREE.Object3D) {
    this.tufts = addInstances(scene, tuftShape(), flockStuff(), MOST_SPECKS);
    this.glints = addInstances(
      scene,
      new THREE.OctahedronGeometry(1, 0),
      crystalStuff('#ffffff', 0.3, 1),
      MOST_GLINTS,
    );
  }

  reset(world: World): void {
    this.pulling = { ...world, parts: world.parts.filter(isWell) };
    this.specks.length = 0;
    this.gale = undefined;
    hideInstances(this.tufts);
    hideInstances(this.glints);
  }

  /** Every awake Hold, and every well: the same forces the top feels. */
  readonly pullAt = (place: Vec): Vec => {
    const force = pullAt(this.pulling!, place);
    addWellPull(this.pulling!, place.x, place.y, force);
    return force;
  };

  /** Whether anything in sight pulls at all. */
  hasPullInSight({ world, visible }: Frame): boolean {
    return this.visibleWells.length > 0 || world.holds.some((hold) => pullsInSight(hold, visible));
  }

  update(frame: Frame, dt: number): void {
    if (this.frameCount++ % FRAMES_BETWEEN_WELL_CHECKS === 0) this.findVisibleWells(frame.visible);
    this.sow(frame);
    this.drift(frame, dt);
  }

  private findVisibleWells(visible: Area): void {
    this.visibleWells = this.pulling!.parts.filter((well) => distance(well, visible) < visible.r + well.r);
  }

  private forceAt(place: Vec): Vec {
    const force = this.pullAt(place);
    const { gale } = this;
    if (gale) {
      const dx = gale.x - place.x;
      const dy = gale.y - place.y;
      const far = Math.hypot(dx, dy) || 1;
      const strength = gale.force * clamp(1.4 - far / 900, 0, 1);
      force.x += (dx / far) * strength;
      force.y += (dy / far) * strength;
    }
    return force;
  }

  /** Lays new specks where it pulls: asks a few places a frame and keeps the ones that answer. */
  private sow(frame: Frame): void {
    const { world, visible } = frame;
    const { gale, visibleWells, specks } = this;
    const hold = world.holds.find((candidate) => pullsInSight(candidate, visible));
    if (!gale && !hold && !visibleWells.length) return;
    const fullness = gale ? 1 : hold ? clamp(Math.abs(hold.pull) / 320, 0.34, 1) : 0.5;
    const most = (frame.calm ? 0.5 : 1) * MOST_SPECKS * fullness;
    const field = gale
      ? { x: gale.x, y: gale.y, r: 900 }
      : hold && { x: hold.x, y: hold.y, r: hold.reach * 0.95 };
    for (let i = 0; i < TRIES_PER_FRAME && specks.length < most; i++) {
      const area = visibleWells.length && (!field || chance() < 0.22) ? pick(visibleWells) : field!;
      const speck = this.trySpeck(frame, area);
      if (speck) specks.push(speck);
    }
  }

  private trySpeck(frame: Frame, area: Area): Speck | undefined {
    const { world } = frame;
    const radius = Math.sqrt(chance()) * area.r;
    const angle = chance() * 6.283;
    const x = area.x + Math.cos(angle) * radius;
    const y = area.y + Math.sin(angle) * radius;
    const force = this.forceAt({ x, y });
    const strength = Math.hypot(force.x, force.y);
    if (strength < WEAKEST_PULL || chance() > strength / 70 + 0.2) return undefined;
    if (world.holds.some((hold) => Math.hypot(hold.x - x, hold.y - y) < hold.organ.r + 60)) return undefined;
    const colors = this.colorsFor(world.currentLand);
    const isGlint = chance() < GLINT_SHARE;
    return {
      x,
      y,
      vx: force.x * 0.2,
      vy: force.y * 0.2,
      height: between(1.5, 9),
      ground: frame.ground(x, y),
      size: isGlint ? between(2.6, 4.6) : between(3, 6.6),
      age: 0,
      life: between(1.6, 3.4),
      color: isGlint ? colors.glint : pick(colors.tufts),
      isGlint,
    };
  }

  private drift(frame: Frame, dt: number): void {
    const { specks } = this;
    const step = dt * (frame.calm ? 0.6 : 1);
    let tufts = 0;
    let glints = 0;
    let tuftColorsChanged = false;
    let glintColorsChanged = false;
    for (let i = specks.length - 1; i >= 0; i--) {
      const speck = specks[i]!;
      speck.age += dt;
      if (this.isSwallowed(speck)) speck.life = speck.age + 0.25;
      if (speck.age >= speck.life) {
        specks[i] = specks[specks.length - 1]!;
        specks.pop();
        continue;
      }
      this.move(speck, i, frame, dt, step);
      const size = speck.size * Math.min(1, speck.age * 3, (speck.life - speck.age) * 2.5);
      if (size < 0.2) continue;
      const { r, g, b } = speck.color;
      if (!speck.isGlint) {
        poseSpeck(speck, size).toArray(this.tufts.instanceMatrix.array, tufts * 16);
        if (writeColor(this.tufts, tufts++, r, g, b)) tuftColorsChanged = true;
      } else if (glints < MOST_GLINTS) {
        poseSpeck(speck, size).toArray(this.glints.instanceMatrix.array, glints * 16);
        if (writeColor(this.glints, glints++, r, g, b)) glintColorsChanged = true;
      }
    }
    showInstances(this.tufts, tufts, tuftColorsChanged);
    showInstances(this.glints, glints, glintColorsChanged);
  }

  /** Down the hole of a well, unless it is on its way out already. */
  private isSwallowed(speck: Speck): boolean {
    if (speck.age >= speck.life - 0.3) return false;
    for (const well of this.visibleWells) if (distance(well, speck) < well.r * 0.24) return true;
    return false;
  }

  private move(speck: Speck, i: number, frame: Frame, dt: number, step: number): void {
    const turn = this.frameCount + i;
    if (turn % FRAMES_BETWEEN_PULLS === 0) {
      const force = this.forceAt(speck);
      speck.vx += force.x * dt * FRAMES_BETWEEN_PULLS * 1.1;
      speck.vy += force.y * dt * FRAMES_BETWEEN_PULLS * 1.1;
      if (turn % FRAMES_BETWEEN_GROUND_CHECKS === 0) speck.ground = frame.ground(speck.x, speck.y);
    }
    const kept = Math.exp(-1.7 * dt) * (TOP_SPEED / Math.max(TOP_SPEED, Math.hypot(speck.vx, speck.vy)));
    speck.vx *= kept;
    speck.vy *= kept;
    speck.x += speck.vx * step;
    speck.y += speck.vy * step;
  }

  private colorsFor(landId: LandId): SpeckColors {
    let colors = this.colorsOf.get(landId);
    if (!colors) this.colorsOf.set(landId, (colors = mixColors(landId)));
    return colors;
  }
}

const pullsInSight = (hold: Hold, visible: Area): boolean =>
  Math.abs(hold.pull) > WEAKEST_HOLD && distance(hold, visible) < hold.reach + visible.r;

function mixColors(landId: LandId): SpeckColors {
  const land = LAND_LOOK[landId];
  const mix = (from: string, to: string, share: number): THREE.Color =>
    new THREE.Color(from).lerp(new THREE.Color(to), share);
  return {
    tufts: [mix(land.ridge, land.glow, 0.4), mix(land.ridge, land.mid, 0.35), mix(land.glow, '#fff4e4', 0.4)],
    glint: new THREE.Color(land.accent),
  };
}

/** Specks hop as they run. Tufts lie along their path and stretch with speed; glints roll. */
function poseSpeck(speck: Speck, size: number): THREE.Matrix4 {
  const speed = Math.hypot(speck.vx, speck.vy);
  const heading = Math.atan2(speck.vx, speck.vy);
  const hop =
    Math.abs(Math.sin(speck.age * (3 + speed * 0.02) + speck.size * 9)) * Math.min(7, speed * 0.035);
  position.set(speck.x, speck.ground + speck.height * 0.5 + hop + size * 0.4, speck.y);
  if (speck.isGlint) {
    pose.setFromEuler(euler.set(speck.age * speed * 0.05, heading, 0));
    scale.setScalar(size);
  } else {
    pose.set(0, Math.sin(heading / 2), 0, Math.cos(heading / 2));
    scale.set(size * 0.8, size * 0.7, size * (1 + Math.min(2.4, speed * 0.016)));
  }
  return matrix.compose(position, pose, scale);
}
