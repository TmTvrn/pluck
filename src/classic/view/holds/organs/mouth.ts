// Foam lips, a throat with no bottom, and a tongue.
import * as THREE from 'three';
import { ROLE_COLOR } from '../../../theme/index.ts';
import { moveVertices, ringStrip, sheet } from '../../geometry/index.ts';
import type { Mood, Skin } from '../body/index.ts';
import { addFlesh } from '../body/index.ts';
import { LIPS, THROAT_FRAGMENT, THROAT_VERTEX, TONGUE } from './mouth.glsl.ts';

export interface MouthPose {
  /** Where it points: a simulation angle. */
  yaw: number;
  /** 0 pursed, 1 gaping. */
  gape: number;
  /** Breathed in (1) or blown out (-1). */
  air: number;
  /** How far the tongue lolls. */
  tongueOut: number;
  /** How far its tip curls up. */
  lick: number;
  /** How far it swings to one side. */
  wag: number;
  /** Something going down, 0..1. */
  gulp?: number;
}

export class Mouth {
  readonly root = new THREE.Group();
  private readonly shape = {
    uGape: { value: 0 },
    uAir: { value: 0 },
    uOut: { value: 0 },
    uLick: { value: 0 },
    uWag: { value: 0 },
    uGulp: { value: 0 },
  };
  private readonly tongue: THREE.Mesh;

  constructor(parent: THREE.Object3D, radius: number, lipColor: THREE.Color, skin: Skin, mood: Mood) {
    parent.add(this.root);
    const uniforms = {
      ...this.shape,
      uSize: { value: radius },
      uLip: { value: lipColor },
      uClock: mood.uClock,
    };
    const { main, surface, scale, glow, raw } = skin;
    addFlesh(this.root, ringStrip(96, 26, 0), { color: main, surface, scale, glow }, mood, {
      ...LIPS,
      uniforms,
    });
    this.root.add(throat(raw, { ...uniforms, ...mood }));
    this.tongue = addFlesh(
      this.root,
      tongueShape(radius),
      { color: raw, surface: 'pores', scale: 0.75, glow: '#ffb0b8' },
      mood,
      { ...TONGUE, uniforms },
    );
  }

  pose({ yaw, gape, air, tongueOut, lick, wag, gulp = 0 }: MouthPose): void {
    const { shape, tongue } = this;
    shape.uGape.value = gape;
    shape.uAir.value = air;
    shape.uOut.value = tongueOut;
    shape.uLick.value = lick;
    shape.uWag.value = wag;
    shape.uGulp.value = gulp;
    tongue.rotation.y = -yaw;
    tongue.visible = gape > 0.12 && tongueOut > 0.02;
  }
}

const throat = (wall: THREE.Color, uniforms: Record<string, THREE.IUniform>): THREE.Mesh =>
  new THREE.Mesh(
    new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uWall: { value: wall }, uWarn: { value: new THREE.Color(ROLE_COLOR.warn) } },
      vertexShader: THROAT_VERTEX,
      fragmentShader: THROAT_FRAGMENT,
    }),
  );

function tongueShape(radius: number): THREE.BufferGeometry {
  const length = radius * 1.5;
  return moveVertices(sheet(radius * 0.62, radius * 0.2, length, radius * 0.09, 10, 22), (point) => {
    point.z = point.z / length + 0.5;
  });
}
