// Generated sound: every effect and the music loop are synthesised with Web Audio, no audio files.
// The AudioContext can only start after a tap, so init() is called from the first Play press.
const PENTA = [0, 2, 4, 7, 9]; // major pentatonic: any chain of pick-ups sounds good
const noteHz = (semi) => 261.63 * Math.pow(2, semi / 12);

export class Sound {
  constructor(store) {
    this.store = store;
    this.ctx = null;
    this.musicTimer = null;
    this.step = 0;
    this.nextTime = 0;
    this.intensity = 0;
    store.on(() => this.applyVolumes());
  }
  get s() { return this.store.settings; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.sfx = this.ctx.createGain();
    this.music = this.ctx.createGain();
    this.sfx.connect(this.master);
    this.music.connect(this.master);
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(this.ctx.destination);
    // one second of noise, reused by every whoosh and thud
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
  }
  suspend() { this.stopMusic(); if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  applyVolumes() {
    if (!this.ctx) return;
    const s = this.s, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.masterOn ? s.masterVol : 0, t, 0.02);
    this.sfx.gain.setTargetAtTime(s.sfxOn ? s.sfxVol : 0, t, 0.02);
    this.music.gain.setTargetAtTime(s.musicOn ? s.musicVol * 0.5 : 0, t, 0.05);
  }
  get live() { return !!this.ctx && this.ctx.state === 'running'; }

  tone(type, f0, f1, dur, vol, when = 0, dest = this.sfx) {
    const c = this.ctx, t = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.02);
  }
  burst(freq0, freq1, q, dur, vol, type = 'lowpass', when = 0) {
    const c = this.ctx, t = c.currentTime + when;
    const src = c.createBufferSource(); src.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq0, t);
    f.frequency.exponentialRampToValueAtTime(freq1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfx);
    src.start(t); src.stop(t + dur + 0.05);
  }

  // ---- effects ----
  /** A graze rings a pentatonic note that climbs with the multiplier; perfect adds a sparkle on top. */
  graze(grade, mult) {
    if (!this.live) return;
    const idx = Math.min(mult - 1, 9);
    const semi = PENTA[idx % 5] + 12 * Math.floor(idx / 5);
    const f = noteHz(semi + 12 + (grade === 'perfect' ? 12 : 0));
    this.tone('triangle', f, f * 1.005, 0.18, 0.36);
    this.tone('sine', f * 2, f * 2, 0.24, 0.16, 0.01);
    this.burst(2000, 6000, 3, 0.1, 0.18, 'bandpass');
    if (grade === 'perfect') { this.tone('sine', f * 3, f * 3, 0.32, 0.16, 0.06); this.tone('sine', f * 4, f * 4, 0.4, 0.1, 0.12); }
  }
  multUp(mult) {
    if (!this.live) return;
    const s0 = PENTA[(mult - 1) % 5] + 12 * Math.floor((mult - 1) / 5);
    [0, 7].forEach((s, i) => this.tone('square', noteHz(s0 + s + 24), noteHz(s0 + s + 24), 0.09, 0.07, 0.03 + i * 0.05));
  }
  pass() { if (this.live) this.tone('sine', 520, 640, 0.07, 0.07); }
  multDrop() { if (this.live) this.tone('sine', 330, 170, 0.22, 0.18); }
  /** Breaking glass: a bright noise snap, a few high glassy pings scattering down, and a low thud. */
  crack() {
    if (!this.live) return;
    this.burst(6000, 1800, 1.4, 0.12, 0.5, 'highpass');
    this.burst(2400, 500, 1.2, 0.22, 0.35, 'bandpass');
    [3520, 2960, 4186, 2637].forEach((f, i) => this.tone('sine', f, f * 0.98, 0.16, 0.08, 0.02 + i * 0.035));
    this.tone('triangle', 200, 80, 0.2, 0.22);
  }
  hop() { if (this.live) { this.tone('sine', 380, 620, 0.09, 0.12); this.burst(900, 2400, 1, 0.06, 0.06, 'bandpass'); } }
  /** A plain wall bounce: a soft rubbery boop that gets a little deeper with each shell. */
  bounce(shells = 0) { if (this.live) { const f = 300 - shells * 40; this.tone('sine', f * 1.5, f, 0.1, 0.22); this.burst(600, 200, 0.8, 0.06, 0.12); } }
  /** Glow bit: a bright two-note chime; the higher the shell count, the higher the chime. */
  bit(shells = 0) {
    if (!this.live) return;
    const s = 24 + shells * 3;
    this.tone('triangle', noteHz(s), noteHz(s), 0.16, 0.28); this.tone('sine', noteHz(s + 7), noteHz(s + 7), 0.26, 0.2, 0.06);
    this.tone('sine', noteHz(s + 19), noteHz(s + 19), 0.3, 0.06, 0.08);
  }
  /** A new shell wraps the ball: a rising shimmering arpeggio. */
  shell(n = 1) {
    if (!this.live) return;
    [0, 4, 7, 12].forEach((d, i) => this.tone('sine', noteHz(12 + n * 2 + d), noteHz(12 + n * 2 + d), 0.3, 0.16, i * 0.045));
    this.burst(3000, 9000, 2, 0.3, 0.1, 'bandpass');
  }
  tier() {
    if (!this.live) return;
    [0, 4, 7, 11, 16].forEach((s, i) => { this.tone('sawtooth', noteHz(s + 7), noteHz(s + 7), 0.3, 0.1, i * 0.07); this.tone('triangle', noteHz(s + 19), noteHz(s + 19), 0.34, 0.2, i * 0.07); });
    this.burst(300, 4000, 1, 0.5, 0.4, 'bandpass');
  }
  land(power) {
    if (!this.live) return;
    const p = 0.55 + 0.45 * Math.min(1, power);
    this.tone('sine', 120, 38, 0.28, 0.55 * p);
    this.burst(900, 90, 0.7, 0.2, 0.5 * p);
  }
  milestone() {
    if (!this.live) return;
    [0, 4, 7].forEach((s, i) => this.tone('triangle', noteHz(s + 24), noteHz(s + 24), 0.14, 0.2, i * 0.06));
  }
  death() {
    if (!this.live) return;
    this.tone('sawtooth', 330, 40, 0.7, 0.4);
    this.burst(2400, 60, 0.5, 0.7, 0.8);
  }
  newBest() {
    if (!this.live) return;
    [0, 4, 7, 12, 16].forEach((s, i) => {
      this.tone('triangle', noteHz(s + 12), noteHz(s + 12), 0.28, 0.3, i * 0.09);
      this.tone('sine', noteHz(s + 24), noteHz(s + 24), 0.3, 0.12, i * 0.09);
    });
  }
  badge() {
    if (!this.live) return;
    [7, 12, 19].forEach((s, i) => this.tone('sine', noteHz(s + 12), noteHz(s + 12), 0.25, 0.25, i * 0.08));
  }
  click() { if (this.live) this.tone('triangle', 520, 700, 0.07, 0.2); }

  // ---- music: a quiet minor-key arpeggio, layers get added as the score climbs ----
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.musicTimer = setInterval(() => this.schedule(), 60);
  }
  stopMusic() { if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; } }
  setIntensity(tier) { this.intensity = tier >= 3 ? 2 : tier >= 2 ? 1 : 0; }
  schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const spb = 60 / 112 / 2; // eighth notes at 112 bpm
    while (this.nextTime < c.currentTime + 0.25) {
      const st = this.step, t = this.nextTime - c.currentTime;
      const bar = Math.floor(st / 8) % 4;
      const root = [-3, -7, -5, -10][bar]; // A minor-ish progression relative to C
      const chord = [0, 3, 7, 12];
      const note = root + chord[[0, 1, 2, 3, 2, 1, 2, 1][st % 8]];
      this.tone('triangle', noteHz(note + 12), noteHz(note + 12), 0.2, 0.22, t, this.music);
      if (st % 4 === 0) this.tone('sine', noteHz(root - 12), noteHz(root - 12), 0.45, 0.5, t, this.music);
      if (this.intensity >= 1 && st % 2 === 1) this.hat(t, 0.12);
      if (this.intensity >= 2 && st % 8 === 4) this.tone('square', noteHz(root + 7), noteHz(root + 7), 0.18, 0.06, t, this.music);
      this.step++;
      this.nextTime += spb;
    }
  }
  hat(when, vol) {
    const c = this.ctx, t = c.currentTime + when;
    const src = c.createBufferSource(); src.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(f); f.connect(g); g.connect(this.music);
    src.start(t); src.stop(t + 0.06);
  }
}
