// The large words over the picture: where you are going, whom you meet, whose gate this is at home, and the words of the end.
import type { World } from '../engine/model/index.ts';
import { CREDITS } from './story/index.ts';

export class Signs {
  /** The name of a creature stands there, which has nothing to do with arriving. */
  private isMeeting = false;
  private readonly arrival: HTMLElement;
  private readonly gate: HTMLElement;
  private readonly credits: HTMLElement;
  private gateOf = '';
  private saying = '';

  constructor(root: HTMLElement) {
    const box = (name: string, isRead = true): HTMLElement => {
      const made = document.createElement('div');
      made.className = name;
      if (isRead) made.setAttribute('role', 'status');
      root.append(made);
      return made;
    };
    this.arrival = box('arrival');
    this.gate = box('sign');
    this.credits = box('credits', false);
  }

  /** The name of the land, large, while you fly over it. */
  arrive(small: string, big: string): void {
    this.arrival.classList.remove('meets');
    this.arrival.innerHTML = `<i>${small}</i><b>${big}</b>`;
  }

  /** The name of a creature while you meet it, until `met`. */
  meet(small: string, big: string): void {
    this.arrive(small, big);
    this.arrival.classList.add('meets');
    this.isMeeting = true;
  }

  met(): void {
    this.isMeeting = false;
  }

  clear(): void {
    this.arrival.innerHTML = '';
  }

  update({ phase, phaseTime, thrown }: World): void {
    const { arrival, isMeeting } = this;
    const isPlaying = phase === 'play';
    const isFlying = isPlaying && thrown >= 0.15 && thrown < 2.45;
    arrival.classList.toggle('on', isMeeting || (isFlying && !!arrival.firstChild));
    if (!isMeeting && isPlaying && thrown < 0 && arrival.firstChild && phaseTime > 1) this.clear();
  }

  /** You stand before the gate of this land, or before none. */
  showGate(land: string, words: () => string): void {
    if (land === this.gateOf) return;
    this.gateOf = land;
    if (land) this.gate.innerHTML = words();
    this.gate.classList.toggle('on', !!land);
  }

  /** So many seconds into the dance. */
  showCredits(t: number | undefined): void {
    const now = t === undefined ? undefined : CREDITS.find(([from, to]) => t > from && t < to);
    const [, , small = '', big = ''] = now ?? [];
    if (big === this.saying) return;
    this.saying = big;
    if (now) this.credits.innerHTML = `<i>${small}</i><b>${big}</b>`;
    this.credits.classList.toggle('on', !!now);
  }
}
