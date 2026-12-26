// The small things in your way: blank porcelain tops, rooted pods and pears with shields, that steal colour into their bellies.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import type { Foe } from '../../model/index.ts';
import { FOES, HERE } from '../../sim/index.ts';
import { INK, awake } from '../materials.ts';
import type { Frame, Part } from '../part.ts';
import { tintColor } from '../tints.ts';
import { Corks } from './corks.ts';
import { Faces } from './faces.ts';
import type { Figure } from './figures.ts';
import { FIGURES } from './figures.ts';

// Room for every thief in the long land, even if they all converge.
const MAX_THIEVES = 48;
/** Spikes round the belly of a top. */
const SPIKES = 4;

/** What some thieves of a land wear besides, and how it moves. */
export interface Crests {
  dress(figure: Figure, foe: Foe): void;
  /** `wind` goes from 0 to 1 while it winds up. */
  pose(figure: Figure, foe: Foe, wind: number, time: number): void;
}

const leaf = new THREE.OctahedronGeometry(1);
/** Two long leaves for ears: this one runs from you. */
export function sproutEars(group: THREE.Group): void {
  const glaze = awake('#97d627');
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(leaf, glaze);
    ear.position.set(side * 11, 51, 0);
    ear.scale.set(8, 20, 4);
    ear.rotation.z = -side * 0.65;
    group.add(ear);
  }
}

export class Foes implements Part {
  private readonly scene: THREE.Scene;
  private readonly crests: Crests | undefined;
  private readonly frustum = new THREE.Frustum();
  // Include the longest cast shadow and start posing before crossing the frame edge.
  private readonly bounds = new THREE.Sphere(new THREE.Vector3(), 180);
  private readonly live = new Set<number>();
  private readonly shown = new Map<number, Figure>();
  private readonly faces: Faces;
  private readonly corks: Corks;
  private readonly spikes: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3(1, 1, 1);
  private readonly euler = new THREE.Euler();

  constructor(scene: THREE.Scene, crests?: Crests) {
    this.scene = scene;
    this.crests = crests;
    this.faces = new Faces(scene, MAX_THIEVES);
    this.corks = new Corks(scene, MAX_THIEVES);
    this.spikes = new THREE.InstancedMesh(
      new THREE.ConeGeometry(6.8, 24, 5),
      awake(INK),
      MAX_THIEVES * SPIKES,
    );
    this.spikes.castShadow = true;
    this.spikes.frustumCulled = false;
    this.spikes.count = 0;
    scene.add(this.spikes);
  }

  *rehearse(): Iterable<THREE.Object3D> {
    for (const build of Object.values(FIGURES)) {
      const { group } = build(new THREE.Color());
      sproutEars(group);
      yield group;
    }
  }

  update(frame: Frame): void {
    const { world, events, time, dt, lens } = frame;
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse),
    );
    for (const { type, x, y } of events)
      if (type === 'foe-hit' || type === 'foe-block') this.jolt(x, y, world.foes);
    this.live.clear();
    this.faces.begin();
    this.corks.begin();
    this.spikes.count = 0;
    for (const foe of world.foes) {
      // A land draws its own kinds itself.
      if (HERE.kinds?.[foe.kind]) continue;
      this.live.add(foe.id);
      const figure = this.figureOf(foe);
      if (!figure) continue;
      figure.jolt *= Math.exp(-7 * dt);
      this.pose(figure, foe, time);
      figure.group.updateMatrixWorld(true);
      this.faces.put(figure, foe, world.top, time);
      this.corks.put(figure, foe, time);
      if (figure.spinning) this.spike(figure.spinning);
    }
    for (const [id, { group }] of this.shown) {
      if (this.live.has(id)) continue;
      this.scene.remove(group);
      this.shown.delete(id);
    }
    this.faces.end();
    this.corks.end(frame);
    this.spikes.instanceMatrix.needsUpdate = true;
  }

  private jolt(x: number, y: number, foes: readonly Foe[]): void {
    for (const foe of foes) {
      const figure = this.shown.get(foe.id);
      if (figure && Math.hypot(foe.x - x, foe.y - y) < 60) figure.jolt = 1;
    }
  }

  /** The one that stands for this thief, built when it first comes into sight. None while it is out of sight. */
  private figureOf(foe: Foe): Figure | undefined {
    let figure = this.shown.get(foe.id);
    this.bounds.center.set(foe.x, 32, foe.y);
    if (!this.frustum.intersectsSphere(this.bounds)) {
      if (figure) figure.group.visible = false;
      return undefined;
    }
    if (!figure) {
      // A kind of one land only: that land draws it.
      figure = FIGURES[foe.kind]?.(tintColor(foe.home.x, foe.home.y));
      if (!figure) return undefined;
      if (foe.does === 'run') sproutEars(figure.group);
      this.crests?.dress(figure, foe);
      this.shown.set(foe.id, figure);
      this.scene.add(figure.group);
    }
    figure.group.visible = true;
    return figure;
  }

  private spike(spinning: THREE.Object3D): void {
    for (let i = 0; i < SPIKES; i++) {
      const angle = (i / SPIKES) * Math.PI * 2;
      this.pos.set(Math.cos(angle) * 32, 22, Math.sin(angle) * 32);
      this.quat.setFromEuler(this.euler.set(0, -angle, -Math.PI / 2 - 0.5, 'YXZ'));
      this.local.compose(this.pos, this.quat, this.scale);
      this.spikes.setMatrixAt(
        this.spikes.count++,
        this.matrix.multiplyMatrices(spinning.matrixWorld, this.local),
      );
    }
  }

  private pose(figure: Figure, foe: Foe, time: number): void {
    const { group, uniforms, belly, hot, slurp, spinning, shield, mark, stars, jolt } = figure;
    const isStuffed = foe.mood === 'stuffed';
    const stuffing = isStuffed ? clamp(foe.since / FOES.stuffed, 0, 1) : 0;
    uniforms.uFoeFull.value = isStuffed ? 1 : clamp(foe.full, 0, 1);
    uniforms.uFoeDrink.value = foe.isDrinking || isStuffed ? 1 : 0;

    // Swells and gulps rhythmically as it drinks colour out of the ground; swallows hard on its own shot.
    const fullnessSwell = 1 + foe.full * 0.14 + 0.5 * stuffing;
    const gulp = isStuffed
      ? 0.14 * Math.sin(foe.since * 42)
      : foe.isDrinking
        ? 0.085 * Math.sin(time * 10 + foe.id)
        : 0;
    // A blow squashes it; fright stretches it thin.
    const squash = 0.24 * jolt * Math.cos(jolt * 9) - (foe.fright > 0 ? 0.16 : 0);
    belly.scale.set(
      fullnessSwell + gulp + squash,
      fullnessSwell - gulp * 0.85 - squash,
      fullnessSwell + gulp + squash,
    );

    const isRising = foe.mood === 'rising';
    const rise = isRising ? clamp(foe.since / FOES.rise, 0, 1) : 1;
    slurp.visible = foe.isDrinking || isRising;
    if (isRising) slurp.scale.setScalar(0.4 + 1.5 * rise);
    else if (foe.isDrinking) slurp.scale.setScalar(0.85 + 0.25 * Math.sin(time * 12 + foe.id));

    const isRooted = foe.kind === 'pod';
    const windUp = isRooted ? 0.65 : foe.kind === 'bearer' ? FOES.bearerWarn : FOES.warn;
    const wind = foe.mood === 'warning' ? clamp(foe.since / windUp, 0, 1) : 0;
    const isDizzy = foe.mood === 'dizzy';
    // Pops up past its height and settles; jumps when it sees you, and higher when a neighbour bursts.
    const out = isRising ? -80 * Math.exp(-6 * rise) * Math.cos(8 * rise) : 0;
    const seen = foe.alert - (-foe.id % 4) * 0.07;
    const hop = (since: number, lasts: number, high: number): number =>
      since > 0 && since < lasts ? high * Math.sin((Math.PI * since) / lasts) : 0;
    const jump = Math.max(hop(seen, 0.36, 40), hop(FOES.fright - foe.fright, 0.34, foe.fright > 0 ? 46 : 0));
    const tremble = foe.fright > 0 ? 2.5 * Math.sin(time * 70 + foe.id) : 0;
    group.position.set(foe.x + tremble, isRising && foe.since <= 0 ? -200 : out + jump, foe.y);
    if (foe.kind === 'rival') {
      const lean = isDizzy ? 0.42 : 0.1 + 0.24 * wind;
      const pace = isDizzy ? 9 : 6;
      group.rotation.set(Math.sin(time * pace + foe.id) * lean, 0, Math.cos(time * pace + foe.id) * lean);
      if (spinning) spinning.rotation.y = -foe.turn;
    } else {
      const lean = isDizzy ? 0.3 : 0;
      group.rotation.set(Math.sin(time * 9) * lean, -foe.angle, Math.cos(time * 9) * lean, 'YXZ');
      if (isRooted) group.scale.set(1 - 0.15 * wind, 1 + 0.25 * wind, 1 - 0.15 * wind);
    }
    if (shield) {
      // Drawn back to shove, thrust out in the shove, and flat on the ground when it has been knocked over.
      const isShoving = foe.mood === 'charging';
      shield.position.set(
        isDizzy ? 46 : 36 - 9 * wind + (isShoving ? 9 : 0) - 8 * jolt,
        isDizzy ? 8 : 27 + 4 * wind,
        0,
      );
      shield.rotation.set(0, 0, isDizzy ? Math.PI / 2 : 0.12 + 0.2 * jolt);
    }
    stars.visible = isDizzy;
    if (isDizzy) {
      stars.position.y = (foe.kind === 'bearer' ? 78 : 60) + 4 * Math.sin(time * 11);
      stars.rotation.y = -time * 7;
    }
    mark.visible = foe.mood === 'warning' && !isRooted;
    if (mark.visible) {
      // Flat on the floor whichever way it leans. It fills out, and turns solid once the aim is fixed.
      this.quat.copy(group.quaternion).invert();
      mark.position.set(0, 24, 0).applyQuaternion(this.quat);
      this.euler.set(0, -foe.angle, 0);
      mark.quaternion.setFromEuler(this.euler).premultiply(this.quat);
      const isLocked = foe.since > windUp - FOES.locked;
      mark.scale.set(110 + 250 * Math.min(1, wind * 1.4), 1, isLocked ? 1 : 0.35 + 0.5 * wind);
      (mark.material as THREE.MeshBasicMaterial).opacity = isLocked ? 0.95 : 0.35 + 0.3 * wind;
    }
    this.crests?.pose(figure, foe, wind, time);
    hot.visible = isRooted ? !isStuffed : wind > 0;
    hot.scale.setScalar(1 + 0.9 * wind + foe.full * 0.2);
  }
}
