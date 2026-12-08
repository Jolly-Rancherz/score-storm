// Generated sound: every effect and the music loop are synthesised with Web Audio, no audio files.
// The AudioContext can only start after a tap, so init() is called from the first Play press.
const PENTA = [0, 2, 4, 7, 9]; // major pentatonic: any chain of pick-ups sounds good
const noteHz = (semi) => 261.63 * Math.pow(2, semi / 12);

import { playPack } from './soundpacks.js';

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
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  applyVolumes() {
    if (!this.ctx) return;
    const s = this.s, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.masterOn ? s.masterVol : 0, t, 0.02);
    this.sfx.gain.setTargetAtTime(s.sfxOn ? s.sfxVol : 0, t, 0.02);
    this.music.gain.setTargetAtTime(s.musicOn ? s.musicVol * 0.32 : 0, t, 0.05);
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
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.004);   // 4 ms attack: no click at the start of a noise burst
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfx);
    src.start(t); src.stop(t + dur + 0.05);
  }

  // ---- effects ----
  /** A graze rings a pentatonic note that climbs with the multiplier; perfect adds a sparkle on top. */
  graze(grade, mult) { if (this.pack && playPack(this, this.pack, grade === 'perfect' ? 'perfect' : 'graze', { pitch: Math.min(6, (mult - 1) * 2) })) return;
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
  crack() { if (this.pack && playPack(this, this.pack, 'crack')) return;
    if (!this.live) return;
    this.burst(6000, 1800, 1.4, 0.12, 0.5, 'highpass');
    this.burst(2400, 500, 1.2, 0.22, 0.35, 'bandpass');
    [3520, 2960, 4186, 2637].forEach((f, i) => this.tone('sine', f, f * 0.98, 0.16, 0.08, 0.02 + i * 0.035));
    this.tone('triangle', 200, 80, 0.2, 0.22);
  }
  hop() { if (this.pack && playPack(this, this.pack, 'hop')) return; if (this.live) { this.tone('sine', 380, 620, 0.09, 0.12); this.burst(900, 2400, 1, 0.06, 0.06, 'bandpass'); } }
  /** The hold is fully charged: a short rising blip. */
  charged() { if (this.live) this.tone('sine', 700, 1100, 0.06, 0.1); }
  /** A plain wall bounce: a soft rubbery boop that gets a little deeper with each shell. */
  bounce(shells = 0) { if (this.pack && playPack(this, this.pack, 'bounce')) return; if (this.live) { const f = 300 - shells * 40; this.tone('sine', f * 1.5, f, 0.1, 0.22); this.burst(600, 200, 0.8, 0.06, 0.12); } }
  /** Glow bit: a bright two-note chime; the higher the shell count, the higher the chime. */
  bit(shells = 0) { if (this.pack && playPack(this, this.pack, 'bit')) return;
    if (!this.live) return;
    const s = 24 + shells * 3;
    this.tone('triangle', noteHz(s), noteHz(s), 0.16, 0.28); this.tone('sine', noteHz(s + 7), noteHz(s + 7), 0.26, 0.2, 0.06);
    this.tone('sine', noteHz(s + 19), noteHz(s + 19), 0.3, 0.06, 0.08);
  }
  /** A new shell wraps the ball: a rising shimmering arpeggio. */
  shell(n = 1) { if (this.pack && playPack(this, this.pack, 'shell')) return;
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
  death() { if (this.pack && playPack(this, this.pack, 'death')) return;
    if (!this.live) return;
    this.tone('sawtooth', 330, 40, 0.7, 0.4);
    this.burst(2400, 60, 0.5, 0.7, 0.8);
  }
  newBest() { if (this.pack && playPack(this, this.pack, 'best')) return;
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

  // ---- music (0.5): generative chill-but-energetic synth loop -------------------------------------
  // Pad chords + soft bass pulse; layers come in by level band (arp, drums, lead sparkle). Lookahead scheduler, a
  // gentle low-pass so nothing is harsh, a duck gain that dips on big moments. Mixed well below the effects.
  get MUSIC_CHORDS() { return [[0, 3, 7, 10], [-4, 0, 3, 7], [-7, -3, 0, 3], [-2, 2, 5, 9]]; }
  get MUSIC_ROOTS() { return [-12, -16, -19, -14]; }
  startMusic() {
    if (!this.ctx) return;
    this.setupMusicBus();
    if (this.musicTimer) return;
    if (this.step === undefined || this.musicRestart) { this.step = 0; this.musicRestart = false; }
    this.nextTime = Math.max(this.nextTime || 0, this.ctx.currentTime + 0.1);
    this.musicTimer = setInterval(() => this.schedule(), 80);
  }
  stopMusic() { if (this.musicTimer) { clearInterval(this.musicTimer); this.musicTimer = null; } this.musicRestart = true; }
  setupMusicBus() {
    if (this.musicLP || !this.ctx) return;
    this.musicLP = this.ctx.createBiquadFilter(); this.musicLP.type = 'lowpass'; this.musicLP.frequency.value = 3200; this.musicLP.Q.value = 0.5;
    this.duck = this.ctx.createGain(); this.sceneGain = this.ctx.createGain();
    this.music.disconnect();
    this.music.connect(this.musicLP); this.musicLP.connect(this.duck); this.duck.connect(this.sceneGain); this.sceneGain.connect(this.master);
  }
  /** 0..n level band for added layers. */
  setIntensity(tier) { this.intensity = tier >= 5 ? 3 : tier >= 3 ? 2 : tier >= 2 ? 1 : 0; }
  /** 'home' | 'play' | 'pause' | 'result': eases the music down on pause, game over and home. */
  setMusicScene(sc) {
    this.musicScene = sc; this.setupMusicBus();
    if (!this.sceneGain) return;
    const lvl = { play: 1, home: 0.7, pause: 0.35, result: 0.45 }[sc] ?? 1;
    this.sceneGain.gain.setTargetAtTime(lvl, this.ctx.currentTime, sc === 'play' ? 0.4 : 0.25);
    const cut = { play: 3200, home: 2400, pause: 1100, result: 1400 }[sc] ?? 3200;
    this.musicLP.frequency.setTargetAtTime(cut, this.ctx.currentTime, 0.3);
  }
  /** Briefly lowers the music under a big effect (crack, death, new best). */
  duckMusic(depth = 0.3, hold = 0.5) {
    if (!this.duck) return;
    const t = this.ctx.currentTime, g = this.duck.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.04); g.setTargetAtTime(1, t + hold, 0.35);
  }
  schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const s = this.s;
    if (!s.musicOn || !s.masterOn || s.musicVol <= 0) { this.nextTime = c.currentTime + 0.1; return; }   // muted: schedule nothing (CPU)
    const spb = 60 / 96 / 2; // eighth notes at 96 bpm
    while (this.nextTime < c.currentTime + 0.3) {
      const st = this.step, t = Math.max(0, this.nextTime - c.currentTime);
      const bar = Math.floor(st / 8) % 4;
      const chord = this.MUSIC_CHORDS[bar], root = this.MUSIC_ROOTS[bar];
      const calm = this.musicScene && this.musicScene !== 'play';
      const I = calm ? Math.min(this.intensity, 1) : this.intensity;
      // pad: soft triangle chord at the start of each bar, long release
      if (st % 8 === 0) for (const n of chord) this.pad(noteHz(n + 12), 8 * spb * 1.05, 0.07, t);
      // bass pulse on the beat
      if (st % 2 === 0) this.tone('sine', noteHz(root), noteHz(root), 0.32, 0.34, t, this.music);
      // band 1: gentle arpeggio
      if (I >= 1) { const n = chord[[0, 2, 1, 3, 2, 1, 3, 2][st % 8]]; this.tone('triangle', noteHz(n + 24), noteHz(n + 24), 0.22, 0.07, t, this.music); }
      // band 2: soft kick on 1 and 3, filtered hat off-beats
      if (I >= 2) { if (st % 4 === 0) this.kick(t); if (st % 2 === 1) this.hat(t, 0.05); }
      // band 3: a slow lead sparkle answering the arp
      if (I >= 3 && st % 8 === 6) { const n = chord[3]; this.tone('sine', noteHz(n + 36), noteHz(n + 36), 0.5, 0.05, t, this.music); }
      this.step++;
      this.nextTime += spb;
    }
  }
  pad(f, dur, vol, when) {
    const c = this.ctx, t = c.currentTime + when;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const det of [-4, 4]) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det; o.connect(g); o.start(t); o.stop(t + dur + 0.05); }
    g.connect(this.music);
  }
  kick(when) {
    const c = this.ctx, t = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.25);
  }
  hat(when, vol) {
    const c = this.ctx, t = c.currentTime + when;
    const src = c.createBufferSource(); src.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.type = 'bandpass'; f.frequency.value = 6500;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(f); f.connect(g); g.connect(this.music);
    src.start(t); src.stop(t + 0.06);
  }
}
