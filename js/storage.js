// Saved data: best score, run count and settings, all in localStorage (never leaves the phone).
// Every access is wrapped so private mode or a full disk can't break the game.
export const KEY = 'scorestorm.v1';

export const DEFAULT_SETTINGS = {
  controlMode: 'drag',   // 'drag' | 'tap'
  sensitivity: 1,        // 0.6 .. 2
  leftHanded: false,
  masterOn: true, masterVol: 0.8,
  musicOn: true, musicVol: 0.5,
  sfxOn: true, sfxVol: 0.9,
  haptics: true,
  reduceMotion: false,
  reduceShake: false,
  palette: 'neon',       // 'neon' | 'colorblind' | 'contrast'
  largeText: false,
  gameSpeed: 1,          // 1 | 0.8 | 0.65 | 0.5
};

const RANGES = { sensitivity: [0.6, 2], masterVol: [0, 1], musicVol: [0, 1], sfxVol: [0, 1] };
const ENUMS = {
  controlMode: ['drag', 'tap'],
  palette: ['neon', 'colorblind', 'contrast'],
  gameSpeed: [1, 0.8, 0.65, 0.5],
};

function sanitize(raw) {
  const out = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return out;
  for (const k of Object.keys(DEFAULT_SETTINGS)) {
    const v = raw[k];
    if (v === undefined) continue;
    const d = DEFAULT_SETTINGS[k];
    if (typeof d === 'boolean') { if (typeof v === 'boolean') out[k] = v; }
    else if (ENUMS[k]) { if (ENUMS[k].includes(v)) out[k] = v; }
    else if (typeof d === 'number') {
      if (typeof v === 'number' && Number.isFinite(v)) {
        const [lo, hi] = RANGES[k] || [-Infinity, Infinity];
        out[k] = Math.min(hi, Math.max(lo, v));
      }
    }
  }
  return out;
}

export class Store {
  constructor(storage) {
    this.storage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    this.listeners = new Set();
    this.data = { v: 1, best: 0, runs: 0, settings: { ...DEFAULT_SETTINGS } };
    this.fresh = true;
    this.load();
  }
  load() {
    try {
      const txt = this.storage && this.storage.getItem(KEY);
      if (txt) {
        const d = JSON.parse(txt);
        this.data = {
          v: 1,
          best: Number.isFinite(d.best) && d.best > 0 ? Math.floor(d.best) : 0,
          runs: Number.isFinite(d.runs) && d.runs > 0 ? Math.floor(d.runs) : 0,
          settings: sanitize(d.settings),
        };
        this.fresh = false;
      }
    } catch (e) { /* corrupt or blocked: keep defaults */ }
  }
  save() {
    try { this.storage && this.storage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
  }
  get settings() { return this.data.settings; }
  get best() { return this.data.best; }
  get runs() { return this.data.runs; }
  set(key, value) {
    if (!(key in DEFAULT_SETTINGS)) return;
    const next = sanitize({ ...this.data.settings, [key]: value });
    if (next[key] === this.data.settings[key]) return;
    this.data.settings = next;
    this.save();
    this.emit(key);
  }
  /** Seed first-run defaults from the device (e.g. the OS "reduce motion" switch). */
  initDeviceDefaults(prefs) {
    if (!this.fresh) return;
    if (prefs.reduceMotion) this.data.settings.reduceMotion = true;
    this.fresh = false;
    this.save();
  }
  recordRun(score) {
    this.data.runs++;
    let newBest = false;
    if (score > this.data.best) { this.data.best = score; newBest = true; }
    this.save();
    this.emit('best');
    return newBest;
  }
  resetBest() { this.data.best = 0; this.save(); this.emit('best'); }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(key) { for (const fn of this.listeners) fn(key); }
}
