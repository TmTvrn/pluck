// What bursts, warns and splashes. The simulation never waits for any of it.
import * as THREE from 'three';
import type { GameEvent } from '../model/index.ts';
import { BOSS } from '../sim/index.ts';
import { TINTS } from '../model/index.ts';
import { MINT, TINT_COLORS, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';
import { tintColor } from './plants.ts';

const PIECES = 700;
const RINGS = 24;

interface Piece {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  turn: THREE.Vector3;
  size: number;
  left: number;
}
interface Wave {
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  age: number;
  lasts: number;
  size: number;
}

export class Effects implements Part {
  private readonly pieces: Piece[] = [];
  private readonly rubble: THREE.InstancedMesh;
  private readonly waves: Wave[] = [];
  private readonly beam: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private next = 0;

  constructor(scene: THREE.Scene) {
    this.rubble = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), porcelain('#fff'), PIECES);
    this.rubble.castShadow = true;
    this.rubble.frustumCulled = false;
    for (let i = 0; i < PIECES; i++) {
      this.rubble.setColorAt(i, new THREE.Color('#fff'));
      const [at, speed, turn] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      this.pieces.push({ at, speed, turn, size: 0, left: 0 });
    }
    for (let i = 0; i < RINGS; i++) {
      const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64), material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.waves.push({ mesh, age: 1, lasts: 1, size: 1 });
    }
    const strip = new THREE.PlaneGeometry(1200, BOSS.blastHalf * 2)
      .rotateX(-Math.PI / 2)
      .translate(600, 0, 0);
    this.beam = new THREE.Mesh(strip, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
    scene.add(this.rubble, this.beam);
  }

  update(frame: Frame): void {
    for (const event of frame.events) this.react(event);
    this.moveRubble(frame.dt);
    this.moveWaves(frame.dt);
    this.showBeam(frame);
  }

  private react({ type, x, y, size = 0.5, angle, tint: own }: GameEvent): void {
    const tint = own === undefined ? tintColor(x, y) : new THREE.Color(TINT_COLORS[TINTS[own]!]);
    if (type === 'arc-burst') this.burst(x, y, 26, 11, tint, angle);
    else if (type === 'arc-shed') this.burst(x, y, 9, 15, tint, angle);
    else if (type === 'comet-burst') this.burst(x, y, 46, 10, tint);
    else if (type === 'comet-hit') this.burst(x, y, 5, 6, new THREE.Color(TINT_COLORS.violet));
    else if (type === 'boss-counter') this.burst(x, y, 60, 10, new THREE.Color('#ffd23e'));
    else if (type === 'arc-crack' || type === 'arc-hit') this.burst(x, y, 6, 5, tint, angle);
    else if (type === 'foe-burst') this.burst(x, y, 40, 9, tint);
    else if (type === 'foe-hit' || type === 'mote-burst') this.burst(x, y, 8, 5, tint);
    else if (type === 'boss-hit') this.burst(x, y, 6, 6, tint);
    else if (type === 'boss-wound' || type === 'boss-freed') this.burst(x, y, 90, 14, tint);
    else if (type === 'clash') this.burst(x, y, 10, 4, new THREE.Color('#ffd76a'));
    if (type === 'bloom') this.wave(x, y, size, 0.7, tint);
    else if (type === 'boss-counter') this.wave(x, y, 420, 0.5, new THREE.Color('#ffd23e'));
    else if (type === 'ring-grow') this.wave(x, y, size + 90, 0.45, new THREE.Color('#ffae00'));
    else if (type === 'rings-turn') this.wave(x, y, 460, 0.45, new THREE.Color('#6fd400'));
    else if (type === 'hurt') this.wave(x, y, 150, 0.4, new THREE.Color('#ff3d3d'));
    else if (type === 'throw' || type === 'slingshot') this.wave(x, y, 120, 0.35, new THREE.Color(MINT));
    else if (type === 'foe-warn') this.wave(x, y, 170, 0.5, new THREE.Color('#ff8a2a'));
  }

  private burst(x: number, y: number, count: number, size: number, color: THREE.Color, away?: number): void {
    for (let i = 0; i < count; i++) {
      const index = this.next;
      this.next = (this.next + 1) % PIECES;
      const piece = this.pieces[index]!;
      const angle = away === undefined ? Math.random() * 6.28 : away + (Math.random() - 0.5) * 2.4;
      const speed = 90 + Math.random() * 380;
      piece.at.set(x + (Math.random() - 0.5) * 50, 14 + Math.random() * 34, y + (Math.random() - 0.5) * 50);
      piece.speed.set(Math.cos(angle) * speed, 160 + Math.random() * 380, Math.sin(angle) * speed);
      piece.turn.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      piece.size = size * (0.35 + Math.random() * 0.9);
      piece.left = 1.6 + Math.random() * 1.6;
      this.rubble.setColorAt(index, Math.random() < 0.45 ? new THREE.Color('#fff8f2') : color);
    }
    this.rubble.instanceColor!.needsUpdate = true;
  }

  private moveRubble(dt: number): void {
    const place = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    this.pieces.forEach((piece, i) => {
      piece.left -= dt;
      const size = piece.left > 0 ? piece.size * Math.min(1, piece.left * 3) : 0;
      if (size > 0) {
        piece.speed.y -= 1300 * dt;
        piece.at.addScaledVector(piece.speed, dt);
        if (piece.at.y < size) {
          piece.at.y = size;
          piece.speed.set(piece.speed.x * 0.6, Math.abs(piece.speed.y) * 0.4, piece.speed.z * 0.6);
        }
      }
      turn.setFromEuler(new THREE.Euler(piece.turn.x * piece.left, piece.turn.y * piece.left, piece.turn.z));
      place.compose(piece.at, turn, new THREE.Vector3().setScalar(size));
      this.rubble.setMatrixAt(i, place);
    });
    this.rubble.instanceMatrix.needsUpdate = true;
  }

  private wave(x: number, y: number, size: number, lasts: number, color: THREE.Color): void {
    const wave = this.waves.reduce((oldest, each) =>
      each.age / each.lasts > oldest.age / oldest.lasts ? each : oldest,
    );
    Object.assign(wave, { age: 0, lasts, size });
    wave.mesh.position.set(x, 9, y);
    wave.mesh.material.color.copy(color);
  }

  private moveWaves(dt: number): void {
    for (const wave of this.waves) {
      wave.age += dt;
      const t = wave.age / wave.lasts;
      wave.mesh.visible = t < 1;
      wave.mesh.scale.setScalar(wave.size * (1 - (1 - t) ** 3) + 1);
      wave.mesh.material.opacity = 0.85 * (1 - t);
    }
  }

  /** The big one. warnings.ts has shown where it will go. */
  private showBeam({ world: { boss }, time }: Frame): void {
    this.beam.visible = boss.mood === 'blasting';
    if (!this.beam.visible) return;
    this.beam.position.set(boss.x, 34, boss.y);
    this.beam.rotation.y = -boss.gaze;
    this.beam.scale.set(Math.min(1, 0.2 + boss.since * 5), 1, 1 + 0.08 * Math.sin(time * 60));
    this.beam.material.opacity = 0.95 * Math.min(1, (BOSS.blastFor - boss.since) * 8);
  }
}
