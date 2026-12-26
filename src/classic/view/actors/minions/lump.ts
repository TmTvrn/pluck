import * as THREE from 'three';
import { angleOf } from '../../../../math/index.ts';
import { splinter } from '../../crystals/index.ts';
import { cluster, painted, sculpt } from '../../geometry/index.ts';
import type { MinionLook } from './minion-kind.ts';

/** A lump of dough that has been sat on, and minds. It hops after you. */
export const LUMP: MinionLook = {
  skin: { surface: 'hide', scale: 0.55 },
  body: () =>
    cluster([
      painted(dough(), '#8d6f9a'),
      painted(
        new THREE.SphereGeometry(9, 18, 12).scale(0.92, 0.34, 0.5).translate(0, 4.2, -14.5),
        '#ff4a2a',
        1,
      ),
      ...[-1, 1].map((side) =>
        painted(
          new THREE.SphereGeometry(6.5, 14, 10).scale(1, 0.72, 1.1).translate(side * 14, -11, -8),
          '#5b3f6b',
        ),
      ),
    ]),
  thorns: () =>
    cluster([
      splinter({ direction: [0.3, 1, 0.3], length: 13, width: 4.4, twist: 1, root: 14 }),
      splinter({ direction: [-0.55, 0.8, 0.2], length: 11, width: 4, twist: 2, root: 15 }),
      splinter({ direction: [0.75, 0.55, 0.5], length: 12, width: 4, twist: 0.4, root: 16 }),
      splinter({ direction: [-0.2, 0.75, 0.75], length: 14, width: 4, twist: 0.9, root: 15 }),
      splinter({ direction: [-0.85, 0.35, 0.5], length: 10, width: 3.6, twist: 2.9, root: 17 }),
    ]),
  pose: (stance, { minion, life, time, dt, speed, isWarning }) => {
    const isHunting = minion.mode === 'hunting';
    const hop = isHunting ? Math.abs(Math.sin(time * 6.5)) : 0;
    const wanted = isHunting ? hop * 0.36 - 0.13 : isWarning ? -0.26 : 0.05 * Math.sin(time * 1.8);
    const stretch = life.squash.pullTo(wanted, dt);
    stance.y = 14 + hop * 17;
    stance.scaleY = 1 + stretch;
    stance.scaleX = stance.scaleZ = 1 - stretch * 0.55;
    if (speed > 30) stance.yaw = angleOf(minion.vx, minion.vy);
  },
};

/** Lumpy, heavy at the bottom, and with a mouth pressed into its front. */
function dough(): THREE.BufferGeometry {
  const from = new THREE.Vector3();
  return sculpt(new THREE.SphereGeometry(21, 36, 26), (point) => {
    const { x, y, z } = from.copy(point).normalize();
    point.y *= 0.78;
    point.multiplyScalar(1 + 0.1 * Math.sin(x * 5 + 1) * Math.cos(z * 4 + 2) + 0.05 * Math.sin(y * 9));
    if (point.y < 0) point.multiplyScalar(1 + 0.14 * -y);
    const mouth = Math.exp(-((x / 0.42) ** 2) - ((y - 0.22) / 0.13) ** 2);
    if (z < 0) point.z += mouth * 7;
  });
}
