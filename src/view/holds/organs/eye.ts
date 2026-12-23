// A wet eye with two heavy lids, unable to hide what it feels.
import * as THREE from 'three';
import { ROLE_COLOR } from '../../../theme/index.ts';
import type { Surface } from '../../../theme/index.ts';
import { addSolid, fuse, sculpt } from '../../geometry/index.ts';
import type { Mood } from '../body/index.ts';
import { addFlesh, flesh } from '../body/index.ts';
import { EYEBALL } from './eye.glsl.ts';

export interface EyeLook {
  radius: number;
  white: string;
  iris: string;
  /** Round the pupil. */
  heart: string;
  lid: THREE.Color;
  /** Inside the lid. */
  fold: THREE.Color;
  /** Its wet edge. */
  rim: THREE.Color;
  surface: Surface;
  scale: number;
  glow: string;
}

export interface EyePose {
  /** Where the iris is, from straight up toward the front, in radians. */
  gaze: number;
  /** How far it glances aside, in radians. */
  side: number;
  /** 0..1. */
  lids: number;
  /** Where they meet, measured as gaze is. Past the gaze, they make a smile. */
  seam: number;
  squint?: number;
}

export class Eye {
  readonly root = new THREE.Group();
  /** Turn this to turn the eye and its lids together. */
  readonly head = new THREE.Group();
  /** The eye's own numbers and colours: set them any time. */
  readonly pupil = { value: 0.3 };
  readonly flush = { value: 0 };
  readonly iris: { value: THREE.Color };
  readonly heart: { value: THREE.Color };
  private readonly ball: THREE.Mesh;
  private readonly upperLid: THREE.Mesh;
  private readonly lowerLid: THREE.Mesh;

  constructor(parent: THREE.Object3D, look: EyeLook, mood: Mood) {
    this.iris = { value: new THREE.Color(look.iris) };
    this.heart = { value: new THREE.Color(look.heart) };
    this.ball = addFlesh(
      this.head,
      new THREE.SphereGeometry(look.radius, 64, 44),
      { color: look.white, surface: 'glaze', scale: 0.2, glow: '#ffb49a' },
      mood,
      {
        ...EYEBALL,
        uniforms: {
          uPupil: this.pupil,
          uFlush: this.flush,
          uIris: this.iris,
          uHeart: this.heart,
          uWindUp: mood.uWindUp,
          uRadius: { value: look.radius },
          uWarn: { value: new THREE.Color(ROLE_COLOR.warn) },
        },
      },
    );
    const lidShape = eyelid(look);
    const lidSkin = flesh({ color: '#ffffff', mixed: true, scale: look.scale, glow: look.glow }, mood);
    this.upperLid = addSolid(this.head, lidShape, lidSkin);
    this.lowerLid = addSolid(this.head, lidShape, lidSkin);
    this.root.add(this.head);
    parent.add(this.root);
  }

  pose({ gaze, side, lids, seam, squint = 0 }: EyePose): void {
    this.ball.rotation.set(-gaze, 0, side, 'ZXY');
    const parted = lids * 1.16;
    this.upperLid.rotation.x = -(seam - Math.PI / 2 - parted * (1 - squint * 0.3));
    this.lowerLid.rotation.x = -(seam + Math.PI / 2 + parted * (0.72 - squint * 0.35));
  }
}

/** Half a sphere of thick hide, folded near its edge, with a rolled wet rim. Its dome points up. */
function eyelid({ radius, lid, fold, rim, surface }: EyeLook): THREE.BufferGeometry {
  const outside = halfSphere(radius * 1.1, 56, 26);
  sculpt(outside, (point) => {
    const up = point.y / (radius * 1.1);
    const waves = Math.sin(up * 24 + 0.6 * Math.sin(point.x * 0.08));
    const folds = 0.032 * waves * Math.exp(-(((up - 0.22) / 0.22) ** 2));
    const swell = 1 + folds + 0.05 * Math.exp(-((up / 0.12) ** 2));
    point.x *= swell;
    point.z *= swell;
  });
  return fuse([
    { geometry: outside, color: lid, surface },
    { geometry: turnedInsideOut(halfSphere(radius * 1.02, 40, 14)), color: fold, surface: 'glaze' },
    {
      geometry: new THREE.TorusGeometry(radius * 1.085, radius * 0.075, 12, 64).rotateX(Math.PI / 2),
      color: rim,
      surface: 'glaze',
    },
  ]);
}

const halfSphere = (radius: number, around: number, up: number): THREE.BufferGeometry =>
  new THREE.SphereGeometry(radius, around, up, 0, Math.PI * 2, 0, Math.PI / 2);

function turnedInsideOut(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const index = geometry.index!;
  for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, first);
  }
  const normal = geometry.attributes.normal!;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  return geometry;
}
