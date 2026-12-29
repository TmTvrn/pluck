// Every sound is worked out sample by sample, more than a second of work in all. The bakery does it a little at a time,
// from the title on, so that nothing has to be made in the middle of a fight.

/** A sound on its way: it may be left off at any `yield` and taken up again later. */
export type Making = Generator<void, Float32Array<ArrayBuffer>>;

/** Samples between two looks at the clock: a fraction of a millisecond. */
export const SLICE = 256;

/** The whole of it, now. */
export function finish(making: Making): Float32Array<ArrayBuffer> {
  for (;;) {
    const { done, value } = making.next();
    if (done) return value;
  }
}

export class Bakery {
  private readonly recipes: ReadonlyMap<string, () => Making>;
  /** Still to be made, the first of them perhaps begun. */
  private readonly waiting: string[];
  private making?: Making | undefined;
  private readonly made = new Map<string, Float32Array<ArrayBuffer>>();

  /** In the order in which they will be wanted. */
  constructor(recipes: ReadonlyMap<string, () => Making>) {
    this.recipes = recipes;
    this.waiting = [...recipes.keys()];
  }

  /** Goes on for so many milliseconds, or until all is made. */
  bake(ms: number): void {
    if (!this.waiting.length) return;
    const until = performance.now() + ms;
    do {
      const name = this.waiting[0]!;
      this.making ??= this.recipes.get(name)!();
      const { done, value } = this.making.next();
      if (!done) continue;
      this.made.set(name, value);
      this.waiting.shift();
      this.making = undefined;
    } while (this.waiting.length && performance.now() < until);
  }

  isMade(name: string): boolean {
    return this.made.has(name);
  }

  /** Hands it over. What nobody has made yet is made on the spot. */
  take(name: string): Float32Array<ArrayBuffer> {
    const ready = this.made.get(name);
    this.made.delete(name);
    if (ready) return ready;
    const at = this.waiting.indexOf(name);
    if (at >= 0) this.waiting.splice(at, 1);
    const begun = at === 0 ? this.making : undefined;
    if (begun) this.making = undefined;
    return finish(begun ?? this.recipes.get(name)!());
  }
}
