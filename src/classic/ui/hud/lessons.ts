/** What a player learns by doing it. */
export type Lesson =
  'move' | 'catch' | 'throw' | 'wear' | 'lane-change' | 'let-go' | 'surge' | 'flip' | 'shut' | 'open';

/** Remembers what the player has done, how often, and how long ago it was first done. */
export class Lessons {
  private readonly learned = new Map<Lesson, { times: number; at: number }>();
  private now = 0;

  reset(): void {
    this.learned.clear();
  }

  passTime(dt: number): void {
    this.now += dt;
  }

  learn(lesson: Lesson): void {
    const memory = this.learned.get(lesson);
    if (memory) memory.times++;
    else this.learned.set(lesson, { times: 1, at: this.now });
  }

  knows(lesson: Lesson): boolean {
    return this.learned.has(lesson);
  }

  timesDone(lesson: Lesson): number {
    return this.learned.get(lesson)?.times ?? 0;
  }

  /** Seconds since it was first done, or 0. */
  secondsSince(lesson: Lesson): number {
    return this.now - (this.learned.get(lesson)?.at ?? this.now);
  }
}
