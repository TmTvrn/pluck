// Records struck objects on a thread of its own: some take ten milliseconds or more, too long for a frame of the game.
import type { StruckObject } from './struck-objects.ts';
import { STRUCK_OBJECTS } from './struck-objects.ts';

export interface RecordingOrder {
  sampleRate: number;
  takes: number;
}

export interface Recording {
  name: StruckObject;
  samples: Float32Array;
}

// The page's types describe a window here, not a worker.
const page = self as unknown as {
  onmessage: (message: MessageEvent<RecordingOrder>) => void;
  postMessage: (recording: Recording, transfer: Transferable[]) => void;
  close: () => void;
};

/** One take of everything first, then the second of everything, so that no object waits long for its first. */
page.onmessage = ({ data: { sampleRate, takes } }) => {
  const names = Object.keys(STRUCK_OBJECTS) as StruckObject[];
  for (let take = 0; take < takes; take++)
    for (const name of names) {
      const samples = STRUCK_OBJECTS[name](sampleRate, Math.random);
      page.postMessage({ name, samples }, [samples.buffer]);
    }
  page.close();
};
