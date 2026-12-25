// Words and minimal world-toned cues: title, teach-by-doing key hints, porcelain colour drop, ending, and edge danger.
import type { World } from '../model/index.ts';
import { computeDanger } from './danger.ts';

type HintKey = 'move' | 'shoot' | 'hold' | 'dash';

export class Words {
  private readonly title: HTMLElement;
  private readonly hints: HTMLElement;
  private readonly drop: HTMLElement;
  private readonly ending: HTMLElement;
  private readonly danger: HTMLElement;
  private readonly hintEls: Record<HintKey, HTMLElement>;
  private readonly used = new Set<HintKey>();
  private last = '';

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <div class="danger" aria-hidden="true"></div>
      <div class="title"><h1>Pluck</h1><p><b>Arrows</b> move <b>C</b> shoot <b>X</b> catch &amp; throw <b>Z</b> dash</p></div>
      <div class="hints" aria-hidden="true">
        <span data-hint="move"><b>Arrows</b> move</span>
        <span data-hint="shoot"><b>C</b> shoot</span>
        <span data-hint="hold"><b>X</b> catch &amp; throw</span>
        <span data-hint="dash"><b>Z</b> dash</span>
      </div>
      <div class="drop" aria-label="Land colour"></div>
      <div class="ending"><h2>Awake</h2></div>`;
    this.danger = root.querySelector<HTMLElement>('.danger')!;
    this.title = root.querySelector<HTMLElement>('.title')!;
    this.hints = root.querySelector<HTMLElement>('.hints')!;
    this.drop = root.querySelector<HTMLElement>('.drop')!;
    this.ending = root.querySelector<HTMLElement>('.ending')!;
    this.hintEls = {
      move: root.querySelector<HTMLElement>('[data-hint="move"]')!,
      shoot: root.querySelector<HTMLElement>('[data-hint="shoot"]')!,
      hold: root.querySelector<HTMLElement>('[data-hint="hold"]')!,
      dash: root.querySelector<HTMLElement>('[data-hint="dash"]')!,
    };
  }

  update(world: World): void {
    const { phase, paint, top } = world;
    if (phase === 'play') {
      if (Math.hypot(top.vx, top.vy) > 120) this.markUsed('move');
      if (top.shootRest > 0) this.markUsed('shoot');
      if (top.isOpen) this.markUsed('hold');
      if (top.dashing > 0) this.markUsed('dash');
    }

    const edge = computeDanger(world);
    const dangerKey = `${edge.color}:${edge.left.toFixed(2)}:${edge.right.toFixed(2)}:${edge.top.toFixed(2)}:${edge.bottom.toFixed(2)}`;
    const now = `${phase} ${Math.floor(paint.share * 100)} ${this.used.size} ${dangerKey}`;
    if (now === this.last) return;
    this.last = now;

    this.title.classList.toggle('on', phase === 'title');
    this.hints.classList.toggle('on', phase === 'play' && this.used.size < 4);
    this.drop.classList.toggle('on', phase === 'play');
    this.ending.classList.toggle('on', phase === 'won');
    this.drop.style.setProperty('--share', String(Math.round(paint.share * 360)));

    const hasDanger = Math.max(edge.left, edge.right, edge.top, edge.bottom) > 0.05;
    this.danger.classList.toggle('on', hasDanger);
    this.danger.style.setProperty('--danger-color', edge.color);
    this.danger.style.setProperty('--d-left', edge.left.toFixed(3));
    this.danger.style.setProperty('--d-right', edge.right.toFixed(3));
    this.danger.style.setProperty('--d-top', edge.top.toFixed(3));
    this.danger.style.setProperty('--d-bottom', edge.bottom.toFixed(3));
  }

  private markUsed(key: HintKey): void {
    if (this.used.has(key)) return;
    this.used.add(key);
    this.hintEls[key].classList.add('done');
  }
}
