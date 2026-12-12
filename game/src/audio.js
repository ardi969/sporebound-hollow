// Synthesized sound only: no audio files, everything is WebAudio oscillators
// shaped into moth-wing flutters, spore chimes and a low hollow drone.

export class HollowAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.droneNodes = null;
  }

  wake() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startDrone();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, seconds, { type = "sine", gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0008, t0 + seconds);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  startDrone() {
    if (!this.ctx || this.droneNodes) return;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.035;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    const a = this.ctx.createOscillator();
    const b = this.ctx.createOscillator();
    a.type = "triangle"; a.frequency.value = 110;
    b.type = "sine"; b.frequency.value = 164.8;
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain).connect(filter.frequency);
    a.connect(filter); b.connect(filter);
    filter.connect(gain).connect(this.master);
    a.start(); b.start(); lfo.start();
    this.droneNodes = { a, b, lfo, gain };
  }

  step() { this.tone(190 + Math.random() * 60, 0.07, { type: "triangle", gain: 0.035 }); }
  bump() { this.tone(96, 0.12, { type: "square", gain: 0.05, slideTo: 64 }); }
  spore(combo = 0) {
    const base = 660 * Math.pow(2, Math.min(combo, 12) / 12);
    this.tone(base, 0.22, { gain: 0.12 });
    this.tone(base * 1.5, 0.3, { gain: 0.07, delay: 0.045 });
  }
  chalk() { this.tone(1400, 0.06, { type: "sawtooth", gain: 0.025, slideTo: 900 }); }
  key() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, { gain: 0.13, delay: i * 0.085 })); }
  door() {
    this.tone(140, 0.7, { type: "sawtooth", gain: 0.07, slideTo: 320 });
    [392, 523, 659].forEach((f, i) => this.tone(f, 0.4, { gain: 0.1, delay: 0.18 + i * 0.09 }));
  }
  locked() { this.tone(220, 0.16, { type: "square", gain: 0.07 }); this.tone(185, 0.2, { type: "square", gain: 0.07, delay: 0.13 }); }
  hurt() { this.tone(420, 0.4, { type: "sawtooth", gain: 0.14, slideTo: 110 }); }
  feat() { [784, 988, 1175].forEach((f, i) => this.tone(f, 0.3, { gain: 0.09, delay: i * 0.07 })); }
  win() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
      this.tone(f, 0.55, { gain: 0.13, delay: i * 0.13 }));
  }
  click() { this.tone(880, 0.08, { gain: 0.06 }); }
}
