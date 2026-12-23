import type { GameEvent, World } from '../model/index.ts';
import { NearMissWatch } from '../sim/top/index.ts';
import { HoldPressure, LandBreath, Moment, TopHum, TopTravel } from './layers/index.ts';
import { Instruments, Mixer } from './mixer/index.ts';
import { Scene, playNearMiss, react } from './reactions/index.ts';

/** Seconds between deciding on a sound and hearing it: just enough to tell the audio thread in time. */
const LEAD = 0.004;

/** Everything that can be heard, built on one audio context. */
export class Soundscape {
  private readonly mixer: Mixer;
  private readonly instruments: Instruments;
  private readonly moment = new Moment();
  private readonly nearMisses = new NearMissWatch();
  private readonly land: LandBreath;
  private readonly topHum: TopHum;
  private readonly topTravel: TopTravel;
  private readonly holdPressure: HoldPressure;
  private readonly scene: Scene;

  constructor(context: BaseAudioContext, isMuted: boolean) {
    this.mixer = new Mixer(context, isMuted);
    this.instruments = new Instruments(this.mixer);
    this.land = new LandBreath(this.mixer, this.instruments);
    this.topTravel = new TopTravel(this.mixer);
    this.topHum = new TopHum(this.mixer);
    this.holdPressure = new HoldPressure(this.mixer, this.instruments);
    this.scene = new Scene(this.instruments, this.mixer, this.moment, this.land);
  }

  setMuted(isMuted: boolean, glideTime: number): void {
    this.mixer.setMuted(isMuted, glideTime);
  }

  /** Gets every sound ready ahead of time, for when it is to be heard live. */
  prepare(): void {
    this.instruments.takes.prepare();
  }

  update(world: World, events: readonly GameEvent[], dt: number, isMuted: boolean): void {
    const now = this.mixer.context.currentTime + LEAD;
    this.instruments.now = now;
    this.moment.begin(world, dt, now, isMuted);
    const isNearMiss = this.nearMisses.check(world);
    if (!isMuted) {
      if (isNearMiss) playNearMiss(this.scene);
      for (const event of events) react(event, this.scene);
    }
    if (dt > 0) this.updateLayers();
  }

  private updateLayers(): void {
    const { moment } = this;
    this.scene.freeing.update(this.scene);
    moment.passTime();
    this.mixer.setPace(moment.pace, moment.now);
    this.topHum.update(moment);
    this.topTravel.update(moment);
    this.holdPressure.update(moment);
    if (!moment.isMuted) this.land.update(moment);
  }
}
