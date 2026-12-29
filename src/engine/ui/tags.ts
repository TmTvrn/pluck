// The name and one short line of each charm on offer, floating just below it. The one you take jumps; the other fades.
import type { Gift, World } from '../model/index.ts';
import { charmOf } from '../sim/index.ts';
import type { Place } from './purse.ts';
import { SCREEN, sharp } from './screen.ts';

const NEAR = 900;
/** Below the stand, and half the least space between the two. */
const BELOW = 62;

interface Tag {
  box: HTMLElement;
  /** Its size in pixels, looked up only when it changes. */
  width: number;
  height: number;
}

export class Tags {
  private readonly root: HTMLElement;
  private readonly live = new Map<Gift, Tag>();

  /** Bigger words, a smaller window: it tells once everything is laid out anyway. */
  private readonly sizes = new ResizeObserver(() => {
    for (const tag of this.live.values()) measure(tag);
  });

  constructor(root: HTMLElement) {
    this.root = root;
  }

  update(world: World, place: Place): void {
    const { gifts, top, phase } = world;
    for (const [gift, tag] of this.live)
      if (!gifts.includes(gift)) {
        this.sizes.unobserve(tag.box);
        tag.box.remove();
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
      tag.box.classList.toggle('on', isOn);
      tag.box.classList.toggle('taken', gift.taken >= 0);
      if (!isOn) continue;
      const at = place(gift.x, gift.y + BELOW);
      // Two side by side never lie on top of each other, however narrow the screen.
      const other = gifts.find((each) => each !== gift && each.which === gift.which);
      const half = tag.width / 2;
      const space = SCREEN.width / 2;
      const isAlone = !other || other.sunk >= 0;
      const isLeft = !!other && gift.x < other.x;
      const middle = other ? (at.x + place(other.x, other.y + BELOW).x) / 2 : space;
      const least = half + 6;
      // A little to the outside, so that you and the spring stay in view between them.
      let x = other ? at.x + (isLeft ? -0.45 : 0.45) * half : at.x;
      if (!isAlone && other) x = isLeft ? Math.min(x, middle - least) : Math.max(x, middle + least);
      x = Math.min(SCREEN.width - least, Math.max(least, x));
      const y = Math.min(SCREEN.height - tag.height - 70, Math.max(70, at.y));
      tag.box.style.transform = `translate(${sharp(x)}, ${sharp(y)}) translate(-50%, 0)`;
    }
  }

  private make(gift: Gift): Tag {
    const { name = '', line = '', colour = '#3a2350' } = charmOf(gift.charm) ?? {};
    const box = document.createElement('div');
    box.className = 'tag';
    box.setAttribute('role', 'status');
    box.style.setProperty('--fill', colour);
    box.innerHTML = `<p><b>${name}</b><span>${line}</span></p>`;
    this.root.append(box);
    const tag = { box, width: 0, height: 0 };
    measure(tag);
    this.sizes.observe(box);
    this.live.set(gift, tag);
    return tag;
  }
}

function measure(tag: Tag): void {
  tag.width = tag.box.offsetWidth;
  tag.height = tag.box.offsetHeight;
}
