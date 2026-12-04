// A tiny WebAudio synth: every sound in the game is an oscillator or a band of filtered
// noise, made at the moment it is heard — there are no audio files and nothing to load.
// The context opens on the first user gesture, as browsers require; until then every
// call is a polite no-op.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.thrustGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const master = this.ctx.createGain();
    master.gain.value = 0.5;
    master.connect(this.ctx.destination);
    this.master = master;
    // The drive: a loop of noise through a low filter, its gain steered by thrust.
    const len = this.ctx.sampleRate * 1.2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    this.thrustGain = this.ctx.createGain();
    this.thrustGain.gain.value = 0;
    noise.connect(filter).connect(this.thrustGain).connect(master);
    noise.start();
  }

  setThrust(level) {
    if (!this.ctx || !this.thrustGain) return;
    this.thrustGain.gain.setTargetAtTime(level * 0.11, this.ctx.currentTime, 0.08);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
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
    [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.13, i * 0.11));
  }

  dock() {
    this.tone(300, 0.09, 'square', 0.07);
    this.tone(450, 0.12, 'square', 0.06, 0.08);
  }

  hit() {
    this.tone(120, 0.25, 'sawtooth', 0.16, 0, 45);
  }

  sting(won) {
    if (won) [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.13, i * 0.13));
    else [330, 262, 196, 131].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.12, i * 0.15));
  }
}
