// The white floor the Still sits on, over every other land.
import * as THREE from 'three';
import { smoothstep } from '../../../../math/index.ts';
import { lathe } from '../../geometry/index.ts';
import type { FleshBend, Mood, Skin } from '../body/index.ts';
import { addFlesh } from '../body/index.ts';

/** Seconds after it lets go. By then the last tile has gone. */
const ALL_GONE = 2.4;

const TILES: FleshBend = {
  name: 'plinth',
  // Keeps the same flakes as the land under it.
  grain: 'position + vec3(170., 0., 250.)',
  vertex: 'void bend(inout vec3 point, inout vec3 normal) {}',
  fragment: 'uniform float uGone; uniform float uHush;',
  paint:
    'if (uGone > 0. && length(vObj.xz - vec2(170., 250.)) + lumpAt(vObj * .042).y * 70. < uGone) discard;',
  paintOver: /* glsl */ `
diffuseColor.rgb = mix(diffuseColor.rgb, pow(diffuseColor.rgb, vec3(1.5)) * vec3(.2, .17, .25), uHush);
totalEmissiveRadiance *= 1. - .75 * uHush;`,
};

export class Plinth {
  private readonly mesh: THREE.Mesh;
  private readonly loose = { value: 0 };
  /** How far from the middle its tiles have gone. */
  private readonly gone = { value: 0 };
  /** How dark the silence makes it. */
  private readonly hush = { value: 1 };

  constructor(parent: THREE.Object3D, skin: Skin, mood: Mood) {
    const steps = [
      [336, 0],
      [326, 5.4],
      [275, 5.4],
      [272, 3],
      [219, 3],
      [216, 5.4],
      [160, 5.4],
      [157, 3],
      [115, 3],
      [112, 5],
      [104, 5],
      [101, 2.5],
      [0, 2.5],
    ];
    this.mesh = addFlesh(
      parent,
      lathe(steps, 0, 96),
      { color: skin.alt, surface: 'plaster', scale: 0.32, glow: skin.glow },
      // It flakes at its own pace, and no blow lights it.
      { ...mood, uLoose: this.loose, uFlash: { value: 0 } },
      { ...TILES, uniforms: { uGone: this.gone, uHush: this.hush } },
    );
    this.mesh.castShadow = false;
  }

  /** Freed, it goes tile by tile, as the real lands pour in. */
  pose(freeFor: number, loose: number): void {
    this.loose.value = loose;
    this.gone.value = 420 * smoothstep((freeFor - 0.5) / 1.9);
    this.hush.value = 1 - smoothstep(freeFor / 0.6);
    this.mesh.visible = freeFor < ALL_GONE;
  }
}
