// Rubber, glass, steel and air. No tunes, no tempo, no beeps.
// Nearly every sound is a small object struck once, and never twice at quite the same size.
import type { GameEvent, World } from '../model/index.ts';
import { Soundscape } from './soundscape.ts';

/** Real milliseconds to let the volume sink before the browser stops the sound. */
const SUSPEND_DELAY = 90;

/** The front door of the sound: when it may play at all. What is heard is up to the Soundscape. */
export class Sound {
  muted = false;
  private context: AudioContext | undefined;
  private soundscape: Soundscape | undefined;
  private isSuspended = false;

  /** From a key press or touch: browsers allow sound only after one. */
  unlock(): void {
    try {
      if (!this.context) {
        const context = new AudioContext({ latencyHint: 'interactive' });
        this.context = context;
        this.attach(context);
      }
      if (!this.isSuspended && this.context.state === 'suspended') void this.context.resume();
    } catch {
      this.context = this.soundscape = undefined;
    }
  }

  /** Builds the sound on any context, so that it can also be rendered offline and measured. */
  attach(context: BaseAudioContext): void {
    this.soundscape = new Soundscape(context, this.muted);
  }

  suspend(): void {
    this.isSuspended = true;
    const { context } = this;
    if (!context) return;
    this.soundscape?.setMuted(true, 0.02);
    setTimeout(() => {
      if (this.isSuspended) void context.suspend();
    }, SUSPEND_DELAY);
  }

  resume(): void {
    this.isSuspended = false;
    if (!this.context) return;
    void this.context.resume();
    this.soundscape?.setMuted(this.muted, 0.08);
  }

  /** Turns the sound off or on again. Returns true if it is now off. */
  toggle(): boolean {
    this.muted = !this.muted;
    this.soundscape?.setMuted(this.muted, 0.02);
    return this.muted;
  }

  update(world: World, events: readonly GameEvent[], dt: number): void {
    if (!this.soundscape || this.isSuspended) return;
    if (this.context) this.soundscape.prepareNext();
    this.soundscape.update(world, events, dt, this.muted);
  }
}
