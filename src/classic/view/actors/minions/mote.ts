import * as THREE from 'three';
import { TAU } from '../../../../math/index.ts';
import { splinter } from '../../crystals/index.ts';
import { cluster, painted, sculpt } from '../../geometry/index.ts';
import type { MinionLook } from './minion-kind.ts';

const RADIUS = 13;
const FUR = '#b06a86';
const LIP = '#5a2742';
const EMBER = '#ff4a2a';

/** A pompom with a cleft: half bud, half pocket. It bobs, and banks as it flies. */
export const MOTE: MinionLook = {
  skin: { surface: 'flock', scale: 0.55 },
  body: () => {
    const pompom = sculpt(new THREE.SphereGeometry(RADIUS, 28, 20), (point) => {
      const angle = Math.atan2(point.x, point.y);
      const forward = Math.max(0, -point.z / RADIUS);
      point.multiplyScalar(1 + 0.07 * Math.sin(angle * 6) * (1 - forward));
      point.z += forward ** 5 * 7;
    });
    const foot = new THREE.SphereGeometry(4.6, 12, 10).scale(1, 0.8, 1.5).translate(0, -8, 8);
    return cluster([
      painted(pompom, FUR),
      painted(new THREE.TorusGeometry(6.4, 2.3, 10, 24).translate(0, 0, -10.2), LIP),
      painted(new THREE.SphereGeometry(5, 14, 10).scale(1, 1, 0.6).translate(0, 0, -8.6), EMBER, 1),
      ...[0, 1, 2].map((i) => painted(foot.clone().rotateZ((i / 3) * TAU + 0.5), LIP)),
    ]);
  },
  thorns: () =>
    cluster([
      splinter({ direction: [0, 0.1, -1], length: 17, width: 3.4, twist: 0.4, root: 8 }),
      splinter({ direction: [0.5, 0.5, 0.9], length: 12, width: 3, twist: 1, root: 9 }),
      splinter({ direction: [-0.55, 0.45, 0.9], length: 13, width: 3, twist: 2, root: 9 }),
      splinter({ direction: [0, 0.9, 0.4], length: 10, width: 3, twist: 2.2, root: 10 }),
    ]),
  pose: (stance, { minion, time, speed, awake, isWarning }) => {
    const isDocked = minion.mode === 'docked';
    const size = isDocked ? 0.84 + 0.04 * Math.sin(time * 2.2) : isWarning ? 1.18 : 1;
    stance.y = isDocked ? 30 + Math.sin(time * 2) * 1.2 : 26 + Math.sin(time * 5) * 3;
    stance.pitch = -Math.min(0.5, speed / 420);
    stance.roll = Math.sin(time * 6) * 0.2 * awake;
    stance.scaleX = stance.scaleY = size;
    stance.scaleZ = size * (1 + Math.min(0.3, speed / 700));
  },
};
