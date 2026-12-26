// Some thieves of the first land do a thing of their own, and wear something that tells you so.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import type { Foe } from '../../../engine/model/index.ts';
import type { Crests, Figure, Outline } from '../../../engine/view/index.ts';
import { awake, sproutEars, turned } from '../../../engine/view/index.ts';

// Who they are: keep in step with the rows of thieves in the sim of the land.
/** Runs from you with something worth having, only once it has seen you. */
const COURIER = -109;
const PULLER = -110;
const GUARD = -116;
const SKATER = -123;
const CALLER = -125;

export const crests: Crests = {
  dress(figure: Figure, { id }: Foe): void {
    if (id === COURIER) sproutEars(figure.group);
    if (id === PULLER) {
      // A rolled trumpet lip, open all the way to the hot pellet in the throat.
      const profile: Outline = [
        [14, 0],
        [15, 10],
        [21, 18],
        [29, 21],
        [31, 24],
        [29, 27],
        [22, 25],
        [15, 20],
        [10, 11],
        [10, 0],
      ];
      const bell = new THREE.Mesh(turned(profile, 24), awake('#df174c'));
      bell.position.set(26, 30, 0);
      bell.rotation.z = -Math.PI / 2;
      figure.crest = bell;
    } else if (id === GUARD) {
      // One heavy cell of the honeycomb wraps the lower belly, leaving the face clear.
      const rim: Outline = [
        [27, 0],
        [40, 1],
        [49, 10],
        [49, 17],
        [45, 20],
        [35, 18],
        [27, 13],
        [27, 0],
      ];
      const shield = new THREE.Mesh(turned(rim, 6), awake('#ed9709'));
      shield.position.y = 3;
      figure.crest = shield;
    } else if (id === SKATER || id === CALLER) {
      // Each half of the ambush wears a mirrored fiddlehead.
      const path = new THREE.CatmullRomCurve3(
        [
          [0, 0],
          [16, 17],
          [16, 35],
          [2, 44],
          [-14, 37],
          [-13, 23],
          [-3, 20],
          [1, 27],
        ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
      );
      const curl = new THREE.Mesh(new THREE.TubeGeometry(path, 32, 8, 7), awake('#18865b'));
      curl.position.set(id === SKATER ? 0 : -14, 40, -9);
      figure.crest = curl;
    }
    if (figure.crest) figure.group.add(figure.crest);
  },

  /** `wind` goes from 0 to 1 while it winds up. */
  pose({ crest, group }: Figure, { id, mood, since }: Foe, wind: number, time: number): void {
    if (!crest) return;
    if (id === PULLER) {
      const inhale = mood === 'warning' ? Math.sin(Math.PI * clamp(since / 0.65, 0, 1)) : 0;
      crest.scale.set(1 + 0.28 * inhale, 1 - 0.25 * inhale, 1 + 0.28 * inhale);
    } else if (id === GUARD) {
      crest.position.y = 3 + wind * 10;
      crest.rotation.y = -group.rotation.y;
    } else {
      // Keep the curl readable from the camera as the caller aims.
      const side = id === SKATER ? -1 : 1;
      crest.rotation.set(0, -group.rotation.y, side * (0.12 * Math.sin(time * 6) - 0.36 * wind), 'YXZ');
      crest.scale.x = side;
    }
  },
};
