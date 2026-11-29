// Procedural yard audio: every sound is synthesized with WebAudio, so the entry ships no audio
// files and still thuds, clanks and rings. The context opens on the first click, as browsers ask.
export class YardAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.muted = false;
  }

  unlock() {
    if (this.ctx !== null) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.34;
    this.master.connect(this.ctx.destination);
    const length = Math.floor(this.ctx.sampleRate * 0.4);
    this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master !== null) this.master.gain.value = this.muted ? 0 : 0.34;
    return this.muted;
  }

  ready() {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  tone(frequency, duration, type = 'sine', volume = 0.4, slide = 0) {
    if (!this.ready()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, frequency + slide), t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  noiseBurst(duration, volume, frequency, q = 1) {
    if (!this.ready()) return;
    const t = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    source.connect(filter).connect(gain).connect(this.master);
    source.start(t);
    source.stop(t + duration);
  }

  place() {
    this.tone(150, 0.08, 'square', 0.16, -40);
    this.noiseBurst(0.06, 0.09, 1800, 2);
  }

  erase() {
    this.tone(90, 0.1, 'sawtooth', 0.1, -30);
  }

  repair() {
    this.tone(180, 0.12, 'square', 0.12, 180);
    this.noiseBurst(0.12, 0.12, 2600, 1.4);
  }

  thud(force) {
    const power = Math.min(1, force / 6000);
    this.tone(64 + power * 30, 0.14 + power * 0.1, 'sine', 0.2 + power * 0.35, -26);
    this.noiseBurst(0.08 + power * 0.06, 0.05 + power * 0.16, 300 - power * 160, 0.9);
  }

  crack() {
    this.noiseBurst(0.18, 0.22, 2400, 1.6);
    this.tone(180, 0.16, 'sawtooth', 0.1, -120);
  }

  success() {
    const notes = [392, 523.25, 659.25, 783.99];
    notes.forEach((note, i) => {
      window.setTimeout(() => this.tone(note, 0.32, 'triangle', 0.22), i * 110);
    });
  }

  fail() {
    this.tone(196, 0.4, 'sawtooth', 0.16, -90);
    window.setTimeout(() => this.tone(146, 0.5, 'sawtooth', 0.14, -50), 180);
  }
}
