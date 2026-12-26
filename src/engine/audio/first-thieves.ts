// Some thieves of the first land have a voice of their own: one in each of its three countries, and the courier who runs off
// through the orchard with its colour.
import type { World } from '../model/index.ts';
import type { VoiceKind } from './voices/render.ts';

const COURIER = -109;
/** What they say when they warn you, and how loudly. */
const CALLS: Record<number, readonly [VoiceKind, number]> = {
  [-110]: ['poppyPull', 0.62],
  [-116]: ['honeyGuard', 0.66],
  [-123]: ['fernCall', 0.58],
  [-125]: ['fernCall', 0.58],
};
/** Seconds between two trills while you are after it. */
const TRILLS = 1.25;

export class FirstThieves {
  private readonly moods = new Map<number, string>();
  private isCourierThere = false;
  private isFleeing = false;
  private trilledAt = -1;

  update({ foes, top, time }: World, say: (voice: VoiceKind, level: number) => void): void {
    for (const { id, life, mood } of foes) {
      const call = CALLS[id];
      if (call && life > 0 && mood === 'warning' && this.moods.get(id) !== 'warning') say(...call);
      this.moods.set(id, life > 0 ? mood : 'dead');
    }
    const courier = foes.find(({ id, life }) => id === COURIER && life > 0);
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
