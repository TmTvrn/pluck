// The table furniture, built like real toys and squashed when struck. What each kind looks like is in toys/.
import type * as THREE from 'three';
import type { GameEvent, Lamp, Part, World } from '../../model/index.ts';
import { WELL_DISH } from '../../sim/layout/index.ts';
import { flipperInReach } from '../../sim/table/index.ts';
import { LAND_IDS } from '../ground/index.ts';
import type { Frame, ViewPart } from '../stage/index.ts';
import { isWithin, makeFootprint, measureFootprint } from '../stage/index.ts';
import { buildGuideRails } from './guide-rails.ts';
import type { DrawToy, Toy, ToyKind, ToyMoment } from './toys/index.ts';
import { LandDyes, Workshop, colorLandOf, makeToys } from './toys/index.ts';

/** Room round the screen, and round each toy, for its height and shadow. */
const MARGIN = 40;

/** A toy, and how its kind is drawn. */
interface TableToy extends Toy {
  draw: DrawToy;
  /** Until it has first been in view it takes no notice of anything. */
  wasSeen: boolean;
}

export class TableView implements ViewPart {
  private readonly workshop: Workshop;
  private readonly drawToy: Record<ToyKind, DrawToy>;
  private readonly drawLamp: ReturnType<typeof makeToys>['drawLamp'];
  private readonly dyes = new LandDyes();
  private readonly footprint = makeFootprint();
  private toys = new Map<string, TableToy>();
  private lamps: { lamp: Lamp; land: number }[] = [];
  private hasGuideRails = false;

  constructor(private readonly scene: THREE.Scene) {
    this.workshop = new Workshop(scene);
    const { drawToy, drawLamp } = makeToys(this.workshop);
    this.drawToy = drawToy;
    this.drawLamp = drawLamp;
  }

  reset(world: World): void {
    this.toys.clear();
    world.parts.forEach((part, i) => {
      if (part.kind !== 'wall') this.toys.set(part.id, makeToy(part, i + 1, this.drawToy[part.kind]));
    });
    this.lamps = world.lamps.map((lamp) => ({ lamp, land: LAND_IDS.indexOf(lamp.land) }));
    if (!this.hasGuideRails) buildGuideRails(world, this.scene);
    this.hasGuideRails = true;
  }

  update(frame: Frame, events: readonly GameEvent[]): void {
    const { world, camera, quality } = frame;
    measureFootprint(frame, this.footprint, MARGIN);
    for (const event of events) if (event.type === 'part') this.strike(event);
    this.dyes.update(world.lands);
    this.workshop.begin(camera.distance, quality);
    this.putToys(frame);
    this.putLamps();
    this.workshop.end(camera.distance);
  }

  private strike({ id, nx, ny }: Extract<GameEvent, { type: 'part' }>): void {
    const toy = this.toys.get(id);
    if (!toy?.wasSeen) return;
    const { part, motion } = toy;
    motion.sinceHit = 0;
    motion.hitSide = Math.sign(nx * -(part.y2 - part.y) + ny * (part.x2 - part.x)) || 1;
  }

  private putToys({ world, time, dt, calm }: Frame): void {
    const readyFlipper = flipperInReach(world);
    // One object serves every toy: only its last three fields change from toy to toy.
    const colors = this.dyes.ofLand(0);
    const moment: ToyMoment = { time, dt, calm, readyFlipper, alive: 0, colors, dye: colors.main };
    for (const toy of this.toys.values()) {
      const { part, motion } = toy;
      if (!isWithin(this.footprint, part.x, part.y, toy.reach)) continue;
      if (!toy.wasSeen) {
        toy.wasSeen = true;
        motion.easedState = part.state;
      }
      motion.sinceHit += dt;
      moment.alive = this.dyes.alive[toy.land]!;
      moment.colors = this.dyes.ofToy(toy);
      moment.dye = toy.number % 3 === 0 ? moment.colors.second : moment.colors.main;
      toy.draw(toy, moment);
    }
  }

  private putLamps(): void {
    for (const { lamp, land } of this.lamps)
      if (isWithin(this.footprint, lamp.x, lamp.y)) this.drawLamp(lamp, this.dyes.ofLand(land));
  }
}

function makeToy(part: Part, number: number, draw: DrawToy): TableToy {
  const radius = part.kind === 'well' ? part.r * WELL_DISH : part.r;
  return {
    part,
    number,
    land: LAND_IDS.indexOf(part.land),
    colorLand: colorLandOf(part),
    reach: MARGIN + Math.max(radius, Math.abs(part.x2 - part.x), Math.abs(part.y2 - part.y)),
    motion: { sinceHit: 9, hitSide: 1, spin: 0, easedState: part.state },
    draw,
    wasSeen: false,
  };
}
