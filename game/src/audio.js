// Lantern Labyrinth — all sound is synthesised with WebAudio oscillators.
// No audio files, no network. The context is created lazily on the first
// user gesture, as browsers require.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambientNodes = null;
  }

  /** Create / resume the context. Safe to call on every gesture. */
  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  /** One enveloped oscillator note. */
  tone(freq, { type = 'sine', seconds = 0.18, gain = 0.22, delay = 0, slideTo = null } = {}) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  /** Filtered noise burst, for thuds and whooshes. */
  noise({ seconds = 0.25, gain = 0.2, delay = 0, cutoff = 900 } = {}) {
    if (!this.ctx || this.muted) return;
    const start = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    source.connect(filter).connect(amp).connect(this.master);
    source.start(start);
  }

  click() {
    this.tone(660, { type: 'triangle', seconds: 0.07, gain: 0.12 });
  }

  gem(chain = 1) {
    const step = Math.min(chain - 1, 7);
    const base = 880 * Math.pow(2, step / 12);
    this.tone(base, { type: 'sine', seconds: 0.16, gain: 0.18 });
    this.tone(base * 1.5, { type: 'sine', seconds: 0.22, gain: 0.12, delay: 0.05 });
  }

  key() {
    [523.25, 659.25, 783.99].forEach((freq, i) =>
      this.tone(freq, { type: 'triangle', seconds: 0.24, gain: 0.2, delay: i * 0.09 }));
    this.noise({ seconds: 0.08, gain: 0.05, cutoff: 4000 });
  }

  oil() {
    this.tone(392, { type: 'sine', seconds: 0.3, gain: 0.16, slideTo: 587 });
  }

  heart() {
    this.tone(659.25, { type: 'sine', seconds: 0.2, gain: 0.18 });
    this.tone(987.77, { type: 'sine', seconds: 0.32, gain: 0.16, delay: 0.1 });
  }

  hurt() {
    this.tone(196, { type: 'sawtooth', seconds: 0.32, gain: 0.2, slideTo: 98 });
    this.noise({ seconds: 0.3, gain: 0.22, cutoff: 600 });
  }

  chase() {
    this.tone(1174.66, { type: 'square', seconds: 0.09, gain: 0.06 });
    this.tone(1174.66, { type: 'square', seconds: 0.09, gain: 0.06, delay: 0.13 });
  }

  graze() {
    this.noise({ seconds: 0.18, gain: 0.1, cutoff: 2600 });
    this.tone(1318.5, { type: 'sine', seconds: 0.14, gain: 0.1 });
  }

  denied() {
    this.tone(220, { type: 'square', seconds: 0.14, gain: 0.1 });
    this.tone(185, { type: 'square', seconds: 0.2, gain: 0.1, delay: 0.12 });
    this.noise({ seconds: 0.1, gain: 0.08, cutoff: 1200, delay: 0.02 });
  }

  unlock() {
    [392, 523.25, 659.25, 1046.5].forEach((freq, i) =>
      this.tone(freq, { type: 'triangle', seconds: 0.4, gain: 0.18, delay: i * 0.11 }));
  }

  clear() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) =>
      this.tone(freq, { type: 'triangle', seconds: 0.5, gain: 0.2, delay: i * 0.12 }));
    this.noise({ seconds: 0.6, gain: 0.05, cutoff: 5000, delay: 0.2 });
  }

  over() {
    [392, 329.63, 261.63, 196].forEach((freq, i) =>
      this.tone(freq, { type: 'sine', seconds: 0.55, gain: 0.2, delay: i * 0.22 }));
  }

  timeout() {
    this.tone(1046.5, { type: 'sine', seconds: 0.9, gain: 0.22 });
    this.tone(523.25, { type: 'sine', seconds: 0.9, gain: 0.12, delay: 0.02 });
  }

  /** A very quiet two-oscillator drone under the game; start once. */
  startAmbient() {
    if (!this.ctx || this.ambientNodes) return;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.035;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    oscA.type = 'sine';
    oscB.type = 'triangle';
    oscA.frequency.value = 110;
    oscB.frequency.value = 164.81;
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain).connect(filter.frequency);
    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain).connect(this.master);
    oscA.start();
    oscB.start();
    lfo.start();
    this.ambientNodes = { gain, oscA, oscB, lfo };
  }
}
