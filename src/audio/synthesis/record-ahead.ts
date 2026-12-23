import type { Recording, RecordingOrder } from './recording-worker.ts';

/**
 * Records `takes` of every struck object in the background, handing over each as soon as it is done.
 * Where a browser cannot run the worker nothing arrives, and each object is recorded when it is first struck instead.
 */
export function recordAhead(
  sampleRate: number,
  takes: number,
  receive: (recording: Recording) => void,
): void {
  try {
    const worker = new Worker(new URL('./recording-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<Recording>) => receive(data);
    worker.postMessage({ sampleRate, takes } satisfies RecordingOrder);
  } catch {
    // Workers are blocked here.
  }
}
