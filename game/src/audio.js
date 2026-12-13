// Synthesised sound: no audio assets, every effect is a few oscillators.
// A soft pentatonic pluck under the battle, thuds for hits, a chime for
// healing, and a low drum when the Shadow Host moves.
'use strict';

NUSA.Audio = {
  ctx: null,
  enabled: true,
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  },
  tone(freq, dur, type, gain, slideTo) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  },
  noise(dur, gain, lowpass) {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass || 900;
    const g = ctx.createGain(); g.gain.value = gain || 0.15;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t);
  },
  select() { this.tone(660, 0.09, 'triangle', 0.07); },
  move() { this.noise(0.12, 0.05, 500); },
  swing() { this.noise(0.14, 0.1, 2400); },
  hit() { this.tone(160, 0.18, 'square', 0.1, 70); this.noise(0.16, 0.14, 700); },
  miss() { this.tone(520, 0.16, 'sine', 0.06, 240); },
  bow() { this.tone(880, 0.2, 'triangle', 0.07, 320); },
  fire() { this.noise(0.45, 0.2, 1100); this.tone(110, 0.4, 'sawtooth', 0.07, 55); },
  heal() { [523, 659, 784].forEach((f, i) =>
    setTimeout(() => this.tone(f, 0.28, 'sine', 0.08), i * 90)); },
  death() { this.tone(220, 0.55, 'triangle', 0.12, 55); },
  drum() { this.tone(74, 0.4, 'sine', 0.22, 48); },
  fanfare() { [392, 523, 659, 784].forEach((f, i) =>
    setTimeout(() => this.tone(f, 0.4, 'triangle', 0.1), i * 130)); },
  defeat() { [330, 262, 196].forEach((f, i) =>
    setTimeout(() => this.tone(f, 0.5, 'triangle', 0.1), i * 200)); },
};
