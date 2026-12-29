// Some thieves of the first land have a voice of their own: one in each of its three countries, and the courier who runs off
// through the orchard with its colour.
import type { World } from '../model/index.ts';
import type { VoiceKind } from './voices/render.ts';

/** What they say when they warn you, and how loudly. */
const CALLS: Record<string, readonly [VoiceKind, number]> = {
  puller: ['poppyPull', 0.62],
  guard: ['honeyGuard', 0.66],
  skater: ['fernCall', 0.58],
  caller: ['fernCall', 0.58],
};
/** Seconds between two trills while you are after it. */
const TRILLS = 1.25;

export class FirstThieves {
  private readonly moods = new Map<number, string>();
  private isCourierThere = false;
  private isFleeing = false;
  private trilledAt = -1;

  update({ foes, top, time }: World, say: (voice: VoiceKind, level: number) => void): void {
    for (const { id, role = '', life, mood } of foes) {
      const call = CALLS[role];
      if (call && life > 0 && mood === 'warning' && this.moods.get(id) !== 'warning') say(...call);
      this.moods.set(id, life > 0 ? mood : 'dead');
    }
    const courier = foes.find(({ role, life }) => role === 'courier' && life > 0);
    if (!courier) {
      if (this.isCourierThere) say('courierBurst', 0.78);
      this.isCourierThere = this.isFleeing = false;
      return;
    }
    this.isCourierThere = true;
    const isFleeing = courier.angle < 0 && courier.mood === 'idle';
    const isNear = Math.hypot(top.x - courier.x, top.y - courier.y) < 620;
    if (isFleeing && (!this.isFleeing || (isNear && time - this.trilledAt > TRILLS))) {
      say('courierFlee', 0.56);
      this.trilledAt = time;
    }
    this.isFleeing = isFleeing;
  }
}
