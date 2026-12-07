/** Small, locally synthesized battle sounds. No downloads or background autoplay. */
export class GameAudio {
  constructor() {
    this.enabled = false;
    this.context = null;
    this.master = null;
    this._noiseBuffer = null;
  }

  unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return false;
    try {
      if (!this.context) {
        this.context = new Audio();
        this.master = this.context.createGain();
        this.master.gain.value = this.enabled ? 0.2 : 0;
        this.master.connect(this.context.destination);
      }
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
      return true;
    } catch { return false; }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.unlock()) this.enabled = false;
    if (this.master) this.master.gain.setTargetAtTime(this.enabled ? 0.2 : 0, this.context.currentTime, 0.025);
    if (this.enabled) this.play('order');
    return this.enabled;
  }

  _tone(frequency, endFrequency, duration, type = 'sine', volume = 0.25, offset = 0) {
    const ctx = this.context;
    const start = ctx.currentTime + offset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(15, endFrequency), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.015);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }

  _noise(duration, frequency, endFrequency, volume = 0.3) {
    const ctx = this.context;
    if (!this._noiseBuffer) {
      this._noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = this._noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const start = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this._noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.65;
    filter.frequency.setValueAtTime(frequency, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(endFrequency, 20), start + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(start);
    source.stop(start + duration);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
  }

  play(type) {
    if (!this.enabled || !this.unlock() || this.context.state !== 'running') return;
    switch (type) {
      case 'clones':
      case 'summon':
        this._noise(0.55, 180, 2400, 0.6);
        this._tone(100, 42, 0.5, 'triangle', 0.45);
        this._tone(480, 1300, 0.4, 'sine', 0.2, 0.09);
        break;
      case 'rasengan':
        this._noise(0.65, 850, 2400, 0.5);
        this._tone(110, 700, 0.38, 'sine', 0.45);
        this._tone(760, 140, 0.4, 'triangle', 0.25, 0.22);
        break;
      case 'shuriken':
        this._noise(0.16, 5200, 1200, 0.5);
        this._tone(1600, 500, 0.13, 'triangle', 0.18);
        break;
      case 'substitution':
        this._noise(0.25, 450, 2800, 0.5);
        this._tone(170, 65, 0.18, 'triangle', 0.4);
        break;
      case 'henge':
        this._noise(0.32, 1900, 350, 0.35);
        this._tone(360, 960, 0.28, 'sine', 0.2);
        break;
      case 'fireball':
        this._noise(0.7, 1800, 100, 0.65);
        this._tone(110, 35, 0.6, 'sawtooth', 0.2);
        break;
      case 'hit':
        this._noise(0.09, 1800, 160, 0.28);
        this._tone(120, 45, 0.1, 'triangle', 0.3);
        break;
      case 'enemy':
        this._tone(190, 70, 0.2, 'sawtooth', 0.17);
        break;
      case 'scroll':
        [587.33, 739.99, 880].forEach((frequency, i) => this._tone(frequency, frequency, 0.4, 'sine', 0.22, i * 0.1));
        break;
      case 'win':
        [261.63, 329.63, 392, 523.25, 659.25].forEach((frequency, i) => this._tone(frequency, frequency, 0.65, 'triangle', 0.23, i * 0.13));
        break;
      case 'order':
        this._tone(660, 680, 0.1, 'sine', 0.18);
        this._tone(880, 920, 0.13, 'sine', 0.16, 0.07);
        break;
    }
  }
}
