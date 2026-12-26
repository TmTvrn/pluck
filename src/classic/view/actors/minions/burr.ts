import * as THREE from 'three';
import { TAU } from '../../../../math/index.ts';
import { splinter } from '../../crystals/index.ts';
import { cluster, painted } from '../../geometry/index.ts';
import type { MinionLook } from './minion-kind.ts';

const SPIKES = 9;

/** A soft saddle on a cruel wheel. It spins, faster the faster it goes. */
export const BURR: MinionLook = {
  skin: { surface: 'ribbed', scale: 0.8 },
  body: () =>
    cluster([
      painted(new THREE.TorusGeometry(12, 6.4, 14, 32).rotateX(Math.PI / 2), '#a75a4e'),
      painted(new THREE.SphereGeometry(10.5, 24, 14).scale(1, 0.72, 1), '#ff4a2a', 1),
      painted(new THREE.TorusGeometry(8.4, 2.4, 8, 28).rotateX(Math.PI / 2).translate(0, 5, 0), '#4b1b2c'),
    ]),
  thorns: () =>
    cluster(
      Array.from({ length: SPIKES }, (_, i) => {
        const angle = (i / SPIKES) * TAU;
        return splinter({
          direction: [Math.cos(angle), 0.06 * ((i % 3) - 1), Math.sin(angle)],
          length: i % 2 ? 13 : 17,
          width: 4.6,
          twist: i,
          root: 13,
        });
      }),
    ),
  pose: (stance, { life, dt, speed, isWarning }) => {
    life.turned += dt * (2 + speed * 0.03);
    stance.y = 15;
    stance.yaw = -life.turned;
    stance.pitch = Math.min(0.32, speed / 900);
    stance.scaleY = isWarning ? 1.25 : 1;
  },
};
