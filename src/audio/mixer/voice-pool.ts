// Never too many sounds at once. Small ones give way; larger ones fade a smaller one out first.

/** How much a sound matters when there is no room for all of them. A vital one must be heard. */
export type Rank = 'small' | 'normal' | 'large' | 'vital';

const ORDER: Record<Rank, number> = { small: 0, normal: 1, large: 2, vital: 3 };
const MAX_VOICES = 22;
/** Voices that small sounds may never take. */
const KEPT_FOR_OTHERS = 6;
/** Sounds starting further ahead than this, in seconds, do not count as playing yet. */
const LOOKAHEAD = 0.1;

interface Voice {
  source: AudioScheduledSourceNode;
  gain: GainNode;
  order: number;
  start: number;
  end: number;
  isFading: boolean;
}

export class VoicePool {
  private readonly voices = new Set<Voice>();
  private readonly context: BaseAudioContext;

  constructor(context: BaseAudioContext) {
    this.context = context;
  }

  /** True if a sound of this rank may start at `at`. May silence a lesser one to make it so. */
  makeRoom(rank: Rank, at: number): boolean {
    const order = ORDER[rank];
    let playing = 0;
    let weakest: Voice | undefined;
    for (const voice of this.voices) {
      if (voice.isFading || voice.end <= at || voice.start > at + LOOKAHEAD) continue;
      playing++;
      if (voice.order < order && (!weakest || isWeaker(voice, weakest))) weakest = voice;
    }
    if (playing < MAX_VOICES - (rank === 'small' ? KEPT_FOR_OTHERS : 0)) return true;
    if (!weakest) return false;
    this.fadeOut(weakest);
    return true;
  }

  /** Counts a sound as playing until it ends, then takes its nodes apart. */
  add(
    source: AudioScheduledSourceNode,
    gain: GainNode,
    nodes: readonly AudioNode[],
    rank: Rank,
    start: number,
    seconds: number,
  ): void {
    const voice: Voice = {
      source,
      gain,
      order: ORDER[rank],
      start,
      end: start + seconds,
      isFading: false,
    };
    this.voices.add(voice);
    source.onended = () => {
      for (const node of nodes) node.disconnect();
      this.voices.delete(voice);
    };
    source.stop(start + seconds * 1.1 + 0.02);
  }

  private fadeOut(voice: Voice): void {
    const now = Math.max(this.context.currentTime, voice.start);
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(0, now, 0.006);
    voice.isFading = true;
    try {
      voice.source.stop(now + 0.05);
    } catch {
      // Already stopping.
    }
  }
}

/** The lesser of two sounds, or of two equals the one that ends sooner. */
const isWeaker = (a: Voice, b: Voice): boolean => a.order < b.order || (a.order === b.order && a.end < b.end);
