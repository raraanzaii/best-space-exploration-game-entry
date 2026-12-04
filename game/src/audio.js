// A tiny WebAudio synth: every sound in the game is an oscillator or a band of filtered
// noise, made at the moment it is heard — there are no audio files and nothing to load.
// The context opens on the first user gesture, as browsers require; until then every
// call is a polite no-op.

export class Sfx {
  constructor() {
    this.context = null;
    this.driveGain = null;
    this.master = null;
  }

  /** Open the context (first gesture) or wake it (later gestures). Safe to call often. */
  ensure() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    this.context = ctx;
    const master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    this.master = master;
    this.startDriveNoise(ctx, master);
  }

  // The drive is a loop of noise through a low filter, its gain steered by thrust.
  startDriveNoise(ctx, master) {
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) samples[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    this.driveGain = gain;
  }

  setThrust(level) {
    if (!this.context || !this.driveGain) return;
    this.driveGain.gain.setTargetAtTime(level * 0.11, this.context.currentTime, 0.08);
  }

  /** One enveloped tone; `slideTo` bends the pitch across the tone's life when given. */
  tone(frequency, duration, type = 'sine', gain = 0.16, delay = 0, slideTo = null) {
    if (!this.context) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(gain, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  scanDone() {
    this.tone(660, 0.16, 'sine', 0.14);
    this.tone(990, 0.22, 'sine', 0.12, 0.07);
  }

  harvest() {
    this.tone(520, 0.1, 'triangle', 0.15);
    this.tone(780, 0.14, 'triangle', 0.13, 0.06);
  }

  beacon() {
    [392, 523, 659, 784].forEach((note, i) => this.tone(note, 0.5, 'sine', 0.13, i * 0.11));
  }

  dock() {
    this.tone(300, 0.09, 'square', 0.07);
    this.tone(450, 0.12, 'square', 0.06, 0.08);
  }

  hit() {
    this.tone(120, 0.25, 'sawtooth', 0.16, 0, 45);
  }

  sting(won) {
    const notes = won ? [523, 659, 784, 1046] : [330, 262, 196, 131];
    const step = won ? 0.13 : 0.15;
    notes.forEach((note, i) => this.tone(note, 0.6, 'triangle', won ? 0.13 : 0.12, i * step));
  }
}
