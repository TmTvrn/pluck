// The rivals who have moved in, spinning about in the grass.
import type * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import { heightAt } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { RivalBody } from '../../../engine/view/index.ts';
import type { Home } from '../home.ts';

export class Lodgers implements Part {
  private readonly bodies: RivalBody[];
  private readonly home: () => Home;

  constructor(scene: THREE.Scene, home: () => Home) {
    this.home = home;
    this.bodies = home().lodgers.map(({ who }) => new RivalBody(scene, who, true));
  }

  update({ time, calm }: Frame): void {
    this.home().lodgers.forEach((it, i) => {
      const { body } = this.bodies[i]!;
      const glee = it.force * clamp(1 - it.since / 1.6, 0, 1);
      this.bodies[i]!.sit(it.x, it.y, heightAt(it.x, it.y) + 1, it.angle, time, glee);
      body.scale.setScalar(0.92 + 0.1 * glee * Math.sin(it.since * 30));
      const lean = calm ? 0.0002 : 0.0005;
      const dizzy = 0.3 * glee * Math.sin(it.since * 13);
      body.rotation.set(clamp(it.vy * lean, -0.4, 0.4) + dizzy, 0, clamp(-it.vx * lean, -0.4, 0.4));
    });
  }
}
