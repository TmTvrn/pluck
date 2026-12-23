// You: polished steel, ivory rubber, a little mint, and a jewel that shows how alive you are.
import * as THREE from 'three';
import type { GameEvent, World } from '../../../model/index.ts';
import { Hoops } from '../../crystals/index.ts';
import type { Frame } from '../../stage/index.ts';
import { Balance } from './balance.ts';
import { Body } from './body.ts';
import { CarriedCrystals } from './carried-crystals.ts';
import { FieldPetals } from './field-petals.ts';
import type { Moment } from './moment.ts';
import { SurgeTrail } from './surge-trail.ts';
import { WornCrystals } from './worn-crystals.ts';

/**
 * A jump in the world's clock longer than this is not play: a new world, or one that was wound back. Seconds.
 */
const LONGEST_GAP = 0.25;
const LONGEST_FRAME = 0.05;
/** Long enough for everything soft to arrive. Seconds. */
const CATCH_UP = 2;

export class TopView {
  private readonly rings: Hoops;
  private readonly balance = new Balance();
  private readonly body: Body;
  private readonly petals: FieldPetals;
  private readonly carried: CarriedCrystals;
  private readonly worn: WornCrystals;
  private readonly trail = new SurgeTrail();
  private catchPop = 0;
  /** By the world's clock. */
  private lastTime = 0;
  private isNew = true;

  constructor(scene: THREE.Scene) {
    this.rings = new Hoops(scene, 24, { surface: 'rubber', castsShadow: false, segments: 40 });
    this.body = new Body(scene);
    this.petals = new FieldPetals(scene);
    this.carried = new CarriedCrystals(scene);
    this.worn = new WornCrystals(scene);
  }

  reset(world: World): void {
    this.balance.reset(world.top);
    this.trail.clear();
    this.worn.clear();
    this.lastTime = world.time;
    this.isNew = true;
  }

  update(frame: Frame, events: readonly GameEvent[]): void {
    for (const event of events) this.react(event, frame);
    const moment = this.momentOf(frame);
    this.balance.update(moment);
    this.body.pose(moment, this.balance);
    this.petals.pose(moment, this.balance.lean);
    this.carried.pose(moment);
    this.worn.pose(moment);
    this.trail.update(moment);
    this.rings.begin();
    this.trail.draw(this.rings);
    this.carried.drawHotRings(moment, this.rings);
    this.rings.end();
  }

  private react(event: GameEvent, frame: Frame): void {
    this.balance.react(event, frame.world.top);
    this.worn.react(event, frame.time);
    if (event.type === 'hit') this.body.struckAt = frame.time;
    if (event.type === 'catch') this.catchPop = 1;
    if (event.type === 'throw') this.carried.moveUp();
    if (event.type === 'reset') this.trail.clear();
  }

  private momentOf(frame: Frame): Moment {
    const { world } = frame;
    const gap = world.time - this.lastTime;
    const dt = gap > LONGEST_GAP || this.isNew ? CATCH_UP : Math.min(LONGEST_FRAME, frame.dt);
    this.lastTime = world.time;
    this.isNew = false;
    this.catchPop = Math.max(0, this.catchPop - dt * 4);
    const isDown = world.top.mode === 'down' || world.phase === 'down';
    return { frame, top: world.top, dt, isDown, height: 0, catchPop: this.catchPop };
  }
}
