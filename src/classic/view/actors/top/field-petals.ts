import * as THREE from 'three';
import { Spring, TAU, approach, clamp } from '../../../../math/index.ts';
import { FIELD } from '../../../sim/powers/index.ts';
import { ROLE_COLOR } from '../../../theme/index.ts';
import { InstancedDraw, moveVertices } from '../../geometry/index.ts';
import { matte } from '../../materials/index.ts';
import type { Moment } from './moment.ts';

const PETALS = 12;
/** How far the open flower reaches: a little past what the field itself can catch. */
const OPEN_REACH = FIELD.reach + 7;
/** How far from the middle a petal hinges, and how long it is modelled. */
const HINGE = 20;
const PETAL_LENGTH = 38;
const SHUT_SIZE = 0.36;
const OPEN_SIZE = (OPEN_REACH - HINGE) / PETAL_LENGTH;
/** The flower leans with the top, but less. */
const SHARE_OF_LEAN = 0.55;

const IVORY = new THREE.Color(ROLE_COLOR.ivory);
const MINT = new THREE.Color(ROLE_COLOR.mint);
const SPENT = new THREE.Color('#7f8a86');

const UPRIGHT = new THREE.Quaternion();
const underTop = new THREE.Matrix4();
const matrix = new THREE.Matrix4();
const part = new THREE.Matrix4();
const lean = new THREE.Quaternion();
const color = new THREE.Color();

/**
 * A flower of rubber under the tyre. Open, it is as wide as what it can catch; each petal is a twelfth of
 * your breath.
 */
export class FieldPetals extends InstancedDraw {
  private readonly open = new Spring(300, 19);
  private breath = 1;
  private turn = 0;

  constructor(scene: THREE.Scene) {
    const rubber = matte({ color: '#ffffff', surface: 'rubber', scale: 0.6, glow: '#d6fff2' });
    super(scene, petal(), rubber, PETALS, { isTinted: true });
  }

  pose(moment: Moment, leanOfTop: THREE.Quaternion): void {
    const { top, height, dt } = moment;
    const open = this.open.pullTo(top.fieldUp ? 1 : 0, dt);
    this.breath = approach(this.breath, top.breath, 20, dt);
    this.turn -= dt * (top.fieldUp ? 1.1 : 3.4) * (0.3 + top.spin);
    this.begin();
    if (!moment.isDown) {
      lean.copy(leanOfTop).slerp(UPRIGHT, SHARE_OF_LEAN);
      underTop.makeTranslation(top.x, height + 13, top.y).multiply(part.makeRotationFromQuaternion(lean));
      for (let i = 0; i < PETALS; i++) this.addPetal(i, open, moment);
    }
    this.end();
  }

  /** `open` overshoots its 0..1 a little. */
  private addPetal(i: number, open: number, { frame, catchPop }: Moment): void {
    const breath = clamp(this.breath * PETALS - i, 0, 1);
    const flutter = frame.calm ? 0 : Math.sin(frame.time * 9 + i * 1.7) * 0.03 * open;
    const fold =
      -0.95 + 1.02 * clamp(open, -0.1, 1.25) - (1 - breath) * 0.42 * open + flutter - catchPop * 0.34 * open;
    const size = SHUT_SIZE + (OPEN_SIZE - SHUT_SIZE) * clamp(open, 0, 1.2);
    matrix
      .makeRotationY(this.turn + (i / PETALS) * TAU)
      .multiply(part.makeTranslation(0, 0, 4 * (1 - open) - 21))
      .multiply(part.makeRotationX(fold))
      .multiply(part.makeScale(0.5 + 0.62 * open, 1, size))
      .premultiply(underTop);
    this.place(matrix);
    color
      .copy(SPENT)
      .lerp(MINT, breath)
      .lerp(IVORY, catchPop * 0.8);
    this.tint(i, color.r, color.g, color.b);
  }
}

/** A spoon of rubber, hinged at the origin, reaching along -z. */
function petal(): THREE.BufferGeometry {
  const spoon = moveVertices(new THREE.SphereGeometry(1, 14, 10), (point) => {
    const { x, y, z } = point;
    const along = (1 - z) / 2;
    const width = 0.55 + 0.75 * Math.sin(Math.min(1, along * 1.05) * 2.6);
    point.set(x * width * 9.2, y * 1.7 + along * along * 9 + x * x * 7 * along, -along * PETAL_LENGTH + 2);
  });
  spoon.computeVertexNormals();
  return spoon;
}
