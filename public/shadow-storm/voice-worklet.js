// Send mono PCM to the recognizer; the audio output remains silent.
class ShadowStormMicrophone extends AudioWorkletProcessor {
  constructor() { super(); this.samples = new Float32Array(4096); this.offset = 0; }
  process(inputs, outputs) {
    for (const output of outputs) for (const channel of output) channel.fill(0);
    const channel = inputs[0]?.[0];
    if (channel) for (let i = 0; i < channel.length; i++) {
      this.samples[this.offset++] = channel[i];
      if (this.offset === this.samples.length) {
        this.port.postMessage(this.samples, [this.samples.buffer]);
        this.samples = new Float32Array(4096); this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('shadow-storm-microphone', ShadowStormMicrophone);
