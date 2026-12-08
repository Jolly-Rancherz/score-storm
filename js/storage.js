// Saved data: best score, run count and settings, all in localStorage (never leaves the phone).
// Every access is wrapped so private mode or a full disk can't break the game.
import { newlyUnlocked } from './achievements.js';
export const KEY = 'scorestorm.v1';

/** Local calendar date, e.g. 2026-12-07. The daily run is the same seed for everyone on the same date. */
export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function seedFromKey(key) {
  let h = 2166136261;
  for (const c of key) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
// sparks / hot / near / bestChain are v0.1 numbers, kept so lifetime totals are never lost
// grazes / waves are 0.2–0.3 numbers (0.4 counts close bounces as grazes and wall bounces as waves)
const blankStats = () => ({ sparks: 0, hot: 0, near: 0, bestChain: 0, grazes: 0, perfects: 0, bestMult: 0, bestTier: 0, waves: 0, time: 0, bestTime: 0, totalScore: 0, bits: 0, shells: 0, cracks: 0, bestShells: 0 });

export const DEFAULT_SETTINGS = {
  tapAction: 'hop',      // 0.4: what a tap does: 'hop' | 'turn' (turn around in mid-air)
  controlMode: 'drag',   // 0.1–0.3 steering, kept so an old save stays intact
  sensitivity: 1,        // 0.1–0.3 steering, 0.6 .. 2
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
  tapAction: ['hop', 'turn'],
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
    this.data = { v: 4, best: 0, runs: 0, settings: { ...DEFAULT_SETTINGS }, stats: blankStats(), badges: {}, daily: { key: '', best: 0 }, dailyRuns: 0, lastPlayed: 0, recent: [], legacyBest: 0 };
    this.fresh = true;
    this.load();
  }
  load() {
    try {
      const txt = this.storage && this.storage.getItem(KEY);
      if (txt) {
        const d = JSON.parse(txt);
        this.data = {
          v: 4,
          best: Number.isFinite(d.best) && d.best > 0 ? Math.floor(d.best) : 0,
          runs: Number.isFinite(d.runs) && d.runs > 0 ? Math.floor(d.runs) : 0,
          settings: sanitize(d.settings),
          stats: { ...blankStats(), ...Object.fromEntries(Object.entries(d.stats || {}).filter(([k, v]) => k in blankStats() && Number.isFinite(v) && v >= 0)) },
          badges: d.badges && typeof d.badges === 'object' ? Object.fromEntries(Object.entries(d.badges).filter(([, v]) => Number.isFinite(v))) : {},
          daily: d.daily && typeof d.daily.key === 'string' && Number.isFinite(d.daily.best) ? { key: d.daily.key, best: Math.max(0, Math.floor(d.daily.best)) } : { key: '', best: 0 },
          dailyRuns: Number.isFinite(d.dailyRuns) && d.dailyRuns > 0 ? Math.floor(d.dailyRuns) : 0,
          lastPlayed: Number.isFinite(d.lastPlayed) ? d.lastPlayed : 0,
          recent: Array.isArray(d.recent) ? d.recent.filter((r) => r && Number.isFinite(r.s) && r.s >= 0).slice(0, 10).map((r) => ({ s: Math.floor(r.s), d: !!r.d, t: Number.isFinite(r.t) ? r.t : 0 })) : [],
        };
        this.fresh = false;
        if (d.v !== 4) this.migrate(d);
        else this.data.legacyBest = Number.isFinite(d.legacyBest) ? d.legacyBest : 0;
      }
    } catch (e) { /* corrupt or blocked: keep defaults */ }
  }
  /**
   * Earlier versions -> 0.4: the game changed (0.1 collected sparks, 0.2 dodged falling gems, 0.3 fell through gaps
   * in walls, 0.4 bounces a ball between spiked walls), so old scores can't be compared with new ones. The gameplay bests and the recent-score list start fresh; the old best is kept as
   * `legacyBest` for the stats screen. Runs, lifetime stats, badges, settings and play time are all kept.
   */
  migrate(d) {
    const old = Number.isFinite(d.best) && d.best > 0 ? Math.floor(d.best) : 0, older = Number.isFinite(d.legacyBest) ? Math.floor(d.legacyBest) : 0;
    this.data.legacyBest = Math.max(old, older);
    this.data.best = 0;
    this.data.daily = { key: '', best: 0 };
    this.data.recent = [];
    this.data.v = 4;
    this.save();
  }
  save() {
    try { this.storage && this.storage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
  }
  get settings() { return this.data.settings; }
  get best() { return this.data.best; }
  get runs() { return this.data.runs; }
  set(key, value) {
    if (!(key in DEFAULT_SETTINGS) || (ENUMS[key] && !ENUMS[key].includes(value))) return;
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
  /** Today's daily best (0 if you haven't played today's seed yet). */
  dailyBest(key = dateKey()) { return this.data.daily.key === key ? this.data.daily.best : 0; }
  /**
   * Save one finished run. `run` = { score, time, grazes, perfects, streak, tier, waves, bits, shells, cracks, maxShells, daily, key }.
   * Normal and daily runs have separate best scores. Returns { newBest, badges }.
   */
  recordRun(run, now = Date.now()) {
    const d = this.data;
    const prevBest = run.daily ? this.dailyBest(run.key) : d.best;
    const newBest = run.score > prevBest;
    d.runs++;
    if (run.daily) {
      d.dailyRuns++;
      if (newBest) d.daily = { key: run.key, best: run.score };
      else if (d.daily.key !== run.key) d.daily = { key: run.key, best: run.score };
    } else if (newBest) d.best = run.score;
    const st = d.stats;
    st.grazes += run.grazes; st.perfects += run.perfects; st.waves += run.waves ?? 0;
    st.time += run.time; st.totalScore += run.score;
    st.bestMult = Math.max(st.bestMult, run.streak);
    st.bestTier = Math.max(st.bestTier, run.tier);
    st.bestTime = Math.max(st.bestTime, run.time);
    st.bits += run.bits ?? 0; st.shells += run.shells ?? 0; st.cracks += run.cracks ?? 0;
    st.bestShells = Math.max(st.bestShells, run.maxShells ?? 0);
    d.lastPlayed = now;
    d.recent.unshift({ s: run.score, d: !!run.daily, t: now });
    d.recent.length = Math.min(d.recent.length, 10);
    const ids = newlyUnlocked(d, { ...run, newBest, prevBest: run.prevBest ?? prevBest });
    for (const id of ids) d.badges[id] = now;
    this.save();
    this.emit('best');
    return { newBest, badges: ids };
  }
  /** Score of the most recent run (normal or daily), or null if none yet. */
  get lastScore() { return this.data.recent.length ? this.data.recent[0].s : null; }
  get average() { return this.data.runs ? this.data.stats.totalScore / this.data.runs : 0; }
  /** Days since the last run (0 if never played). Used only for a friendly welcome-back line. */
  daysAway(now = Date.now()) { return this.data.lastPlayed ? Math.floor((now - this.data.lastPlayed) / 86400000) : 0; }
  resetAll() { const settings = this.data.settings; this.data = { v: 4, legacyBest: 0, best: 0, runs: 0, settings, stats: blankStats(), badges: {}, daily: { key: '', best: 0 }, dailyRuns: 0, lastPlayed: 0, recent: [] }; this.save(); this.emit('best'); }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(key) { for (const fn of this.listeners) fn(key); }
}
