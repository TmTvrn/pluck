// Impact, and every warning. Effects here are things: crystal that tumbles and catches the light, rubber that bounces,
// dust that is dragged by whatever drags you, steel that sparks, and waves that run through the ground itself.
//   pieces     what effects are made of
//   reactions  what each event in the game sets off
//   warnings   what is about to hurt you, shown before it does
import type * as THREE from 'three';
import type { GameEvent, World } from '../../model/index.ts';
import { NearMissWatch } from '../../sim/top/index.ts';
import { clearRipples, updateRipples } from '../ground/index.ts';
import type { Frame, ViewPart } from '../stage/index.ts';
import { ReactionContext, celebrateNearMiss, noticeVolley, react, updateFreeing } from './reactions/index.ts';
import { Warnings } from './warnings/index.ts';

/** In seconds. After a hitch, effects run on slowly rather than jump. */
const LONGEST_FRAME = 0.05;
/** Pieces keep creeping through a held frame, so a stop reads as weight and not as a dropped frame. */
const SLOWEST_RATE = 0.08;

export class Effects implements ViewPart {
  /** Read by the stage every frame, in ground units; `punch` is a share of the camera's distance. */
  readonly shake: { readonly x: number; readonly y: number; readonly punch: number };
  private readonly context: ReactionContext;
  private readonly warnings: Warnings;
  private readonly nearMisses = new NearMissWatch();

  constructor(scene: THREE.Scene) {
    this.context = new ReactionContext(scene);
    this.warnings = new Warnings(scene);
    this.shake = this.context.feel.shake;
  }

  reset(world: World): void {
    this.context.reset(world);
    this.nearMisses.reset();
    clearRipples();
  }

  /** How fast the game may run this frame: 1 is full speed, 0 a held frame. Called with real time before the game moves. */
  pace(dt: number, isCalm: boolean): number {
    return this.context.feel.pace(dt, isCalm);
  }

  update(frame: Frame, events: readonly GameEvent[]): void {
    const { context } = this;
    context.look(frame.world);
    context.debris.isCalm = frame.calm;
    for (const event of events) react(event, context);
    noticeVolley(events, context);
    if (this.nearMisses.check(frame.world)) celebrateNearMiss(context);
    this.movePieces(frame, Math.min(LONGEST_FRAME, frame.dt) * Math.max(SLOWEST_RATE, context.feel.rate));
    this.warnings.update(frame);
    context.feel.update(frame.dt, frame.calm);
  }

  private movePieces(frame: Frame, dt: number): void {
    const { context } = this;
    const { debris, rings, lamps, dustStream } = context;
    context.volleyLeft = Math.max(0, context.volleyLeft - dt);
    updateRipples(dt);
    updateFreeing(frame, dt, context);
    dustStream.update(frame, dt);
    debris.update(frame, dt, dustStream.hasPullInSight(frame) ? dustStream.pullAt : undefined);
    rings.update(dt);
    lamps.update(frame, dt);
  }
}
