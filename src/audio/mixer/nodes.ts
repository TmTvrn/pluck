export function makeGain(context: BaseAudioContext, value: number, destination: AudioNode): GainNode {
  const gain = context.createGain();
  gain.gain.value = value;
  gain.connect(destination);
  return gain;
}

export function makeFilter(
  context: BaseAudioContext,
  type: BiquadFilterType,
  hz: number,
  resonance: number,
): BiquadFilterNode {
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = hz;
  filter.Q.value = resonance;
  return filter;
}

export function makeBuffer(context: BaseAudioContext, ...channels: Float32Array[]): AudioBuffer {
  const buffer = context.createBuffer(channels.length, channels[0]!.length, context.sampleRate);
  channels.forEach((samples, i) => buffer.getChannelData(i).set(samples));
  return buffer;
}

/** Eases a setting toward `target`, covering about two thirds of the way in `seconds`. */
export function glide(param: AudioParam, target: number, at: number, seconds: number): void {
  param.setTargetAtTime(target, at, seconds);
}
