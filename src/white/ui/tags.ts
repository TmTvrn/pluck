// The name and one short line of each charm on offer, floating just below it. The one you take jumps; the other fades.
import type { Gift, World } from '../model/index.ts';
import { charmOf } from '../sim/index.ts';
import type { Place } from './purse.ts';

const NEAR = 900;
/** Below the stand, and half the least space between the two. */
const BELOW = 62;

export class Tags {
  private readonly root: HTMLElement;
  private readonly live = new Map<Gift, HTMLElement>();

  constructor(root: HTMLElement) {
    this.root = root;
  }

  update(world: World, place: Place): void {
    const { gifts, top, phase } = world;
    for (const [gift, tag] of this.live)
      if (!gifts.includes(gift)) {
        tag.remove();
        this.live.delete(gift);
      }
    const isPlaying = phase === 'play' && world.thrown < 0 && top.down < 0;
    for (const gift of gifts) {
      const isGone = gift.sunk > 0.12 || gift.taken > 1.5;
      const isOn =
        isPlaying && !isGone && gift.age > 0.4 && Math.hypot(top.x - gift.x, top.y - gift.y) < NEAR;
      let tag = this.live.get(gift);
      if (!tag) {
        if (!isOn) continue;
        tag = this.make(gift);
      }
      tag.classList.toggle('on', isOn);
      tag.classList.toggle('taken', gift.taken >= 0);
      if (!isOn) continue;
      const at = place(gift.x, gift.y + BELOW);
      // Two side by side never lie on top of each other, however narrow the screen.
      const other = gifts.find((each) => each !== gift && each.which === gift.which);
      const half = tag.offsetWidth / 2;
      const space = innerWidth / 2;
      const isAlone = !other || other.sunk >= 0;
      const isLeft = !!other && gift.x < other.x;
      const middle = other ? (at.x + place(other.x, other.y + BELOW).x) / 2 : space;
      const least = half + 6;
      // A little to the outside, so that you and the spring stay in view between them.
      let x = other ? at.x + (isLeft ? -0.45 : 0.45) * half : at.x;
      if (!isAlone && other) x = isLeft ? Math.min(x, middle - least) : Math.max(x, middle + least);
      x = Math.min(innerWidth - least, Math.max(least, x));
      const y = Math.min(innerHeight - tag.offsetHeight - 70, Math.max(70, at.y));
      tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0)`;
    }
  }

  private make(gift: Gift): HTMLElement {
    const { name = '', line = '', colour = '#3a2350' } = charmOf(gift.charm) ?? {};
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.setAttribute('role', 'status');
    tag.style.setProperty('--fill', colour);
    tag.innerHTML = `<p><b>${name}</b><span>${line}</span></p>`;
    this.root.append(tag);
    this.live.set(gift, tag);
    return tag;
  }
}
