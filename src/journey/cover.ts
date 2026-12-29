// Never a frozen white page: while a land is made, the last picture stays and drifts away behind a spinning top. Making a
// land keeps the machine busy, so everything that moves here is moved by the browser on its own.

/** Long enough to be a gesture and not a flicker. */
const LEAST = 650;
/** A little longer than the fading in white.html. */
const FADES = 600;

export class Cover {
  private readonly box: HTMLElement;
  private readonly words: HTMLElement;
  private since = 0;
  private turn = 0;

  constructor() {
    this.box = document.querySelector<HTMLElement>('#cover')!;
    this.words = this.box.querySelector('p')!;
  }

  get isOn(): boolean {
    return this.box.classList.contains('on');
  }

  /** Puts it up. Resolves once it can be seen, so that the heavy work may begin. */
  async raise(picture: string, words: { small?: string; big: string }): Promise<void> {
    this.turn++;
    this.words.innerHTML = `<i>${words.small ?? ''}</i><b>${words.big}</b>`;
    const held = this.box.querySelector<HTMLElement>('div')!;
    held.style.backgroundImage = picture ? `url(${picture})` : '';
    this.box.className = picture ? 'on held' : 'on';
    this.since = performance.now();
    await painted();
    await wait(60);
  }

  async lift(): Promise<void> {
    const { turn } = this;
    await wait(LEAST - (performance.now() - this.since));
    await painted();
    if (turn !== this.turn) return;
    this.box.classList.add('off');
    this.box.classList.remove('on');
    // Once it has faded it goes altogether: until then its top spins on unseen, and its picture is as large as the screen.
    await wait(FADES);
    if (turn !== this.turn) return;
    this.box.className = 'gone';
    this.box.querySelector<HTMLElement>('div')!.style.backgroundImage = '';
  }
}

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, Math.max(0, ms)));
/** Two frames on, the first is on the screen. A hidden tab draws none, so there is a limit. */
const painted = (): Promise<void> =>
  Promise.race([
    new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
    wait(250),
  ]);
