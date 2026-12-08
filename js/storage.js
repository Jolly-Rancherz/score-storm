// Saved data: best score, run count and settings, all in localStorage (never leaves the phone).
// Every access is wrapped so private mode or a full disk can't break the game.
import { newlyUnlocked } from './achievements.js';
import { SHELL_STYLES, SOURCES, styleById, isUnlocked, unlockProgress } from './shells.js';
import { LEGACY_RULES } from './legacy.js';
import { MAPS, mapById } from './maps.js';
import { TRAILS, trailById } from './trails.js';
import { SOUND_PACKS, packById } from './soundpacks.js';
import { SETS } from './sets.js';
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
const blankStats = () => ({ sparks: 0, hot: 0, near: 0, bestChain: 0, grazes: 0, perfects: 0, bestMult: 0, bestTier: 0, waves: 0, time: 0, bestTime: 0, totalScore: 0, bits: 0, shells: 0, cracks: 0, bestShells: 0, bestFullLevel: 0, bestPerfectRun: 0, bestPerfectStreak: 0, bestCombo: 0, bestCleanLevels: 0, bestTwoLevel: 0, bestScore: 0, bestLevel: 0 });

export const DEFAULT_SETTINGS = {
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

/** Cosmetic shells (0.5). Saves from before 0.5 have no `cosmetics`: they get the classic shell, and the unlocks
 *  their lifetime stats already meet count straight away (announced once on the home screen). Nothing else changes. */
function readCosmetics(c) {
  const out = { equipped: 'classic', seen: {}, map: 'neon', mapSeen: {}, trail: 'classic', trailSeen: {}, sound: 'classic', soundSeen: {} };
  if (c && typeof c === 'object') {
    if (typeof c.equipped === 'string' && SHELL_STYLES.some((s) => s.id === c.equipped)) out.equipped = c.equipped;
    if (c.seen && typeof c.seen === 'object') out.seen = Object.fromEntries(Object.entries(c.seen).filter(([, v]) => Number.isFinite(v)));
  }
  if (c && typeof c === 'object') {
    if (typeof c.map === 'string' && MAPS.some((m) => m.id === c.map)) out.map = c.map;
    if (c.mapSeen && typeof c.mapSeen === 'object') out.mapSeen = Object.fromEntries(Object.entries(c.mapSeen).filter(([, v]) => Number.isFinite(v)));
  }
  if (c && typeof c === 'object') {
    if (typeof c.trail === 'string' && TRAILS.some((t) => t.id === c.trail)) out.trail = c.trail;
    if (c.trailSeen && typeof c.trailSeen === 'object') out.trailSeen = Object.fromEntries(Object.entries(c.trailSeen).filter(([, v]) => Number.isFinite(v)));
    if (typeof c.sound === 'string' && SOUND_PACKS.some((t) => t.id === c.sound)) out.sound = c.sound;
    if (c.soundSeen && typeof c.soundSeen === 'object') out.soundSeen = Object.fromEntries(Object.entries(c.soundSeen).filter(([, v]) => Number.isFinite(v)));
    if (c.setsDone && typeof c.setsDone === 'object') out.setsDone = Object.fromEntries(Object.entries(c.setsDone).filter(([, v]) => Number.isFinite(v)));
  }
  // 0.6: items earned before stay earned. `owned[kind][id]`; `rules` = 2 once a save has been moved to the 0.6 unlock rules
  out.owned = { shell: {}, map: {}, trail: {}, sound: {} };
  if (c && c.owned && typeof c.owned === 'object') for (const k of Object.keys(out.owned)) if (c.owned[k] && typeof c.owned[k] === 'object') out.owned[k] = Object.fromEntries(Object.entries(c.owned[k]).filter(([, v]) => v));
  out.rules = c && c.rules === 2 ? 2 : 0;
  out.seen.classic = out.seen.classic || 1; out.mapSeen.neon = out.mapSeen.neon || 1; out.trailSeen.classic = out.trailSeen.classic || 1; out.soundSeen.classic = out.soundSeen.classic || 1;
  return out;
}

export class Store {
  constructor(storage) {
    this.storage = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    this.listeners = new Set();
    this.data = { v: 4, cosmetics: { equipped: 'classic', seen: {}, map: 'neon', mapSeen: {}, trail: 'classic', trailSeen: {}, sound: 'classic', soundSeen: {}, owned: { shell: {}, map: {}, trail: {}, sound: {} }, rules: 2 }, best: 0, runs: 0, settings: { ...DEFAULT_SETTINGS }, stats: blankStats(), badges: {}, daily: { key: '', best: 0 }, dailyRuns: 0, lastPlayed: 0, recent: [], legacyBest: 0 };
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
          cosmetics: readCosmetics(d.cosmetics),
          recent: Array.isArray(d.recent) ? d.recent.filter((r) => r && Number.isFinite(r.s) && r.s >= 0).slice(0, 10).map((r) => ({ s: Math.floor(r.s), d: !!r.d, t: Number.isFinite(r.t) ? r.t : 0 })) : [],
        };
        this.fresh = false;
        if (d.v !== 4) this.migrate(d);
        else this.data.legacyBest = Number.isFinite(d.legacyBest) ? d.legacyBest : 0;
        if (this.data.cosmetics.rules !== 2) this.upgradeUnlockRules();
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
  /**
   * 0.5 -> 0.6: cosmetics now need single-run skill feats. Everything a save had already earned under the 0.5 rules (or had
   * been shown as unlocked) is written into `owned` first, so nothing is ever taken away. The feat stats that the new
   * rules read start from zero: the old lifetime numbers were earned under the old, farmable scoring.
   */
  upgradeUnlockRules() {
    const c = this.data.cosmetics, d = this.data;
    const seenBag = { shell: 'seen', map: 'mapSeen', trail: 'trailSeen', sound: 'soundSeen' };
    for (const kind of Object.keys(LEGACY_RULES)) {
      for (const [id, [type, key, goal]] of Object.entries(LEGACY_RULES[kind])) {
        const src = SOURCES[type];
        if ((src && src.value(d, { key }) >= goal) || (c[seenBag[kind]] && c[seenBag[kind]][id])) c.owned[kind][id] = 1;
      }
    }
    d.stats.bestFullLevel = 0; d.stats.bestPerfectRun = 0;
    c.rules = 2;
    this.save();
  }
  /** Remember every cosmetic whose feat has been pulled off, so it stays unlocked whatever the rules become. */
  grantEarned() {
    const c = this.cosmetics; if (!c.owned) c.owned = { shell: {}, map: {}, trail: {}, sound: {} };
    for (const list of [SHELL_STYLES, MAPS, TRAILS, SOUND_PACKS]) for (const x of list) {
      if (x.source.type === 'free' || (c.owned[x.kind] && c.owned[x.kind][x.id])) continue;
      if (unlockProgress(x, this.data).done) (c.owned[x.kind] || (c.owned[x.kind] = {}))[x.id] = 1;
    }
  }
  get cosmetics() { return this.data.cosmetics || (this.data.cosmetics = { equipped: 'classic', seen: { classic: 1 }, owned: { shell: {}, map: {}, trail: {}, sound: {} }, rules: 2 }); }
  /** The equipped shell style, falling back to classic if it is somehow locked. */
  get shellStyle() { const s = styleById(this.cosmetics.equipped); return isUnlocked(s, this.data) ? s : SHELL_STYLES[0]; }
  equipShell(id) {
    const s = styleById(id);
    if (s.id !== id || !isUnlocked(s, this.data)) return false;
    this.cosmetics.equipped = id; this.save(); this.emit('shell');
    return true;
  }
  get mapTheme() { const m = mapById(this.cosmetics.map); return unlockProgress(m, this.data).done ? m : MAPS[0]; }
  equipMap(id) {
    const m = mapById(id);
    if (m.id !== id || !unlockProgress(m, this.data).done) return false;
    this.cosmetics.map = id; this.save(); this.emit('map');
    return true;
  }
  /** Unlocked collection items (shells and maps) the player hasn't been shown yet. */
  get trailStyle() { const t = trailById(this.cosmetics.trail); return unlockProgress(t, this.data).done ? t : TRAILS[0]; }
  get soundPack() { const p = packById(this.cosmetics.sound); return unlockProgress(p, this.data).done ? p : SOUND_PACKS[0]; }
  equipKind(kind, id) {
    if (kind === 'shell') return this.equipShell(id);
    if (kind === 'map') return this.equipMap(id);
    const list = kind === 'trail' ? TRAILS : SOUND_PACKS, it = list.find((x) => x.id === id);
    if (!it || !unlockProgress(it, this.data).done) return false;
    this.cosmetics[kind] = id; this.save(); this.emit(kind);
    return true;
  }
  equippedId(kind) { return { shell: this.shellStyle.id, map: this.mapTheme.id, trail: this.trailStyle.id, sound: this.soundPack.id }[kind]; }
  /** The set whose four pieces are all equipped, or null. */
  activeSet() { return SETS.find((st) => ['map', 'shell', 'trail', 'sound'].every((k) => this.equippedId(k) === st[k])) || null; }
  setProgress(st) { return ['map', 'shell', 'trail', 'sound'].filter((k) => this.equippedId(k) === st[k]).length; }
  unseenShells() {
    const c = this.cosmetics, d = this.data;
    return [
      ...SHELL_STYLES.filter((s) => s.source.type !== 'free' && unlockProgress(s, d).done && !c.seen[s.id]).map((s) => ({ kind: 'shell', item: s })),
      ...MAPS.filter((m) => m.source.type !== 'free' && unlockProgress(m, d).done && !c.mapSeen[m.id]).map((m) => ({ kind: 'map', item: m })),
      ...TRAILS.filter((m) => m.source.type !== 'free' && unlockProgress(m, d).done && !(c.trailSeen || {})[m.id]).map((m) => ({ kind: 'trail', item: m })),
      ...SOUND_PACKS.filter((m) => m.source.type !== 'free' && unlockProgress(m, d).done && !(c.soundSeen || {})[m.id]).map((m) => ({ kind: 'sound', item: m })),
    ];
  }
  markShellsSeen(list, now = Date.now()) { for (const u of list) { const id = typeof u === 'string' ? u : u.item.id; const kind = typeof u === 'string' ? 'shell' : u.kind; const bag = kind === 'map' ? 'mapSeen' : kind === 'trail' ? 'trailSeen' : kind === 'sound' ? 'soundSeen' : 'seen'; (this.cosmetics[bag] || (this.cosmetics[bag] = {}))[id] = now; } this.save(); }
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
    st.bestFullLevel = Math.max(st.bestFullLevel, run.fullLevels ?? 0);
    st.bestPerfectRun = Math.max(st.bestPerfectRun, run.perfects ?? 0);
    st.bestPerfectStreak = Math.max(st.bestPerfectStreak, run.perfectStreak ?? 0);
    st.bestCombo = Math.max(st.bestCombo, run.bestCombo ?? 0);
    st.bestCleanLevels = Math.max(st.bestCleanLevels, run.cleanLevels ?? 0);
    st.bestTwoLevel = Math.max(st.bestTwoLevel, run.twoLevels ?? 0);
    st.bestScore = Math.max(st.bestScore, run.score); st.bestLevel = Math.max(st.bestLevel, run.tier);
    d.lastPlayed = now;
    d.recent.unshift({ s: run.score, d: !!run.daily, t: now });
    d.recent.length = Math.min(d.recent.length, 10);
    const ids = newlyUnlocked(d, { ...run, newBest, prevBest: run.prevBest ?? prevBest });
    for (const id of ids) d.badges[id] = now;
    this.grantEarned();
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
