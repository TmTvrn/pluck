// A few recordings of every struck object, so that nothing is heard twice in a row.
import type { HoldKind } from '../../model/index.ts';
import type { StruckObject } from '../synthesis/index.ts';
import { STRUCK_OBJECTS, word } from '../synthesis/index.ts';
import { makeBuffer } from './nodes.ts';

const MOST_TAKES = 4;
const TAKES_MADE_AHEAD = 3;
/** Chance that a strike records a new take while there is room for one. */
const FRESH_CHANCE = 0.3;

export class Takes {
  private readonly context: BaseAudioContext;
  private readonly objects = new Map<StruckObject, { buffers: AudioBuffer[]; last: number }>();
  private readonly words = new Map<string, AudioBuffer>();
  private readonly toPrepare = (Object.keys(STRUCK_OBJECTS) as StruckObject[]).flatMap((name) =>
    Array<StruckObject>(TAKES_MADE_AHEAD).fill(name),
  );

  constructor(context: BaseAudioContext) {
    this.context = context;
  }

  /** Any take but the last one played, made the first time it is needed. */
  pick(name: StruckObject): AudioBuffer {
    const shelf = this.shelfOf(name);
    const { buffers } = shelf;
    if (buffers.length < MOST_TAKES && (buffers.length === 0 || Math.random() < FRESH_CHANCE)) {
      buffers.push(this.record(name));
      shelf.last = buffers.length - 1;
    } else {
      let next = Math.floor(Math.random() * buffers.length);
      if (buffers.length > 1 && next === shelf.last) next = (next + 1) % buffers.length;
      shelf.last = next;
    }
    return buffers[shelf.last]!;
  }

  /** Records one take ahead of time. Called once a frame, so the first strike of anything never stutters. */
  prepareNext(): void {
    const name = this.toPrepare.pop();
    if (!name) return;
    const { buffers } = this.shelfOf(name);
    if (buffers.length < MOST_TAKES) buffers.push(this.record(name));
  }

  /** A word in the voice of one kind of Hold. Always said the same way. */
  word(kind: HoldKind, text: string): AudioBuffer {
    const key = `${kind}:${text}`;
    let buffer = this.words.get(key);
    if (!buffer) {
      buffer = makeBuffer(this.context, word(this.context.sampleRate, Math.random, text, kind));
      this.words.set(key, buffer);
    }
    return buffer;
  }

  private shelfOf(name: StruckObject): { buffers: AudioBuffer[]; last: number } {
    let shelf = this.objects.get(name);
    if (!shelf) this.objects.set(name, (shelf = { buffers: [], last: -1 }));
    return shelf;
  }

  private record(name: StruckObject): AudioBuffer {
    return makeBuffer(this.context, STRUCK_OBJECTS[name](this.context.sampleRate, Math.random));
  }
}
