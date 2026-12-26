// What bursts and splashes: shards of glaze, rings of paint on the floor, and the great beam.
import type * as THREE from 'three';
import type { Frame, Part } from '../part.ts';
import { Beam } from './beam.ts';
import { Crowns } from './crowns.ts';
import { react } from './reactions.ts';
import { Shards } from './shards.ts';

export class Effects implements Part {
  private readonly crowns: Crowns;
  private readonly shards: Shards;
  private readonly beam: Beam;

  constructor(scene: THREE.Scene) {
    this.crowns = new Crowns(scene);
    this.shards = new Shards(scene, this.crowns);
    this.beam = new Beam(scene);
  }

  update(frame: Frame): void {
    const { shards, crowns, beam } = this;
    const { world, events, dt, calm } = frame;
    const around = { ringWay: world.boss.way, top: world.top, calm };
    for (const event of events) react(event, shards, crowns, around);
    shards.update(dt, world);
    crowns.update(dt);
    beam.update(frame);
  }
}
