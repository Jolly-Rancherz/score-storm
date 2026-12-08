// Shellfall 0.4 "Shell Bounce": pure game simulation (no DOM, canvas or audio) so bots can play it in Node.
//
// A glowing ball falls down a shaft between two spiked walls, bouncing from wall to wall on its own. One tap
// is a small hop and a long hold (0.7: it charges while your thumb is down, and the jump fires on release) is a big
// jump, which lets you choose where on the wall you bounce. You start with no spare lives: glow bits
// (and 3 PERFECT bounces in a row) wrap a see-through shell around the ball. Each shell saves you from one
// spike, but it also makes the ball bigger, so every spike is closer. Levels (stepped by score) add speed,
// more and longer spikes, spiky blocks in the middle and spikes that slide along the wall.
import { mulberry32 } from './rng.js';

export const W = 360;
export const WL = 26, WR = 334;            // inner edges of the two walls
export const T = {
  r0: 11, shellR: 5, maxShells: 3,         // ball radius grows by shellR per shell
  spikeD: 15, hitD: 10, spikeTrim: 3,      // drawn spike depth, collision depth, forgiving trim at each end
  g: 1150, hop: 300, hopMax: 520,          // gravity; hop speed of a quick tap and of a fully charged hold
  tapT: 0.09, chargeT: 0.4,                // a press shorter than tapT is a plain tap; the charge is full after chargeT seconds
  perfectC: 9, closeC: 22,                 // bounce grades: gap between ball and the nearest spike, world units
  inv: 0.8, growInv: 0.25,                 // safety blink after a crack, and a tiny grace when the ball grows
  playerFrac: 0.36,                        // where the ball sits on screen
  pickR: 15,                               // soft "vacuum" on glow bits
  blockR: 15, blockClear: 80,              // spiky blocks: both walls are free of spikes this far above and below a block
  slowScale: 0.45, slowTime: 0.24,
  lookahead: 900,                          // how far past the screen the shaft is built (and checked) in advance
  safeStart: 640,                          // no spikes this far into the shaft: the first seconds are free
  hazardPts: 1,                            // points for each spike strip or block you get past (each counts once, ever)
  mashGap: 0.2, mashHop: 0.6,              // taps closer together than this give a weaker hop, so mashing is never the best plan
};
/** How charged a hold is, 0 (a tap) to 1 (full), after `held` seconds. */
export const chargeOf = (held) => Math.max(0, Math.min(1, (held - T.tapT) / (T.chargeT - T.tapT)));
/** Upward speed of a jump: charge c (0..1), `gap` seconds after the previous jump (rapid jumps are weaker, so mashing is never best). */
export const hopSpeed = (c, gap) => (T.hop + (T.hopMax - T.hop) * c) * (gap < T.mashGap ? T.mashHop + (1 - T.mashHop) * Math.max(0, gap) / T.mashGap : 1);
export const rOf = (shells) => T.r0 + T.shellR * shells;
/** Vertical clearance between the ball centre and a spike strip's end when the ball is flush with the wall. */
export function endClear(r) { const horiz = Math.max(0, r - T.hitD); return Math.sqrt(Math.max(0, r * r - horiz * horiz)); }
export const CORRIDOR = { maxBoth: 160, hole: 70 };   // a free-falling 3-shell ball drops ~235 per wall-to-wall crossing, so 160 leaves a real margin
export const GRADES = [
  { id: 'perfect', label: 'PERFECT', c: T.perfectC, base: 3 },
  { id: 'close', label: 'CLOSE', c: T.closeC, base: 1 },
];
export const MILESTONES = [10, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000];

// ---- levels ---------------------------------------------------------------------------------------
// Levels are still stepped by score (the badge, the banner and the unlock feats count them), but difficulty is a
// continuous function of a fractional level, so nothing jumps when a level starts: every value is interpolated between
// the knots below, and the features (blocks, sliding spikes) fade in over a level and a half instead of switching on.
const TIER_START = [0, 0, 10, 25, 50, 90, 140, 200];
export function tierStart(tier) { return tier <= 7 ? TIER_START[tier] : 200 + 60 * (tier - 7); }
export function tierOf(score) { let t = 1; while (score >= tierStart(t + 1)) t++; return t; }
/** Fractional level for a score: 3.5 is halfway from the start of level 3 to the start of level 4. */
export function levelAt(score) { const t = tierOf(score); return t + (score - tierStart(t)) / (tierStart(t + 1) - tierStart(t)); }
//                level: 1    2    3    4    5    6    7    8
const VX = [0, 236, 244, 252, 260, 267, 274, 281, 288];
const VT = [0, 236, 252, 267, 281, 294, 306, 317, 327];
const GMIN = [0, 120, 108, 100, 94, 90, 87, 85, 84];
const SMIN = [0, 74, 86, 96, 106, 114, 121, 127, 133];
const PSPIKE = [0, 0.76, 0.82, 0.86, 0.89, 0.915, 0.93, 0.945, 0.955];
const knot = (K, L) => { const i = Math.min(K.length - 2, Math.floor(L)), f = L - i; return K[i] + (K[i + 1] - K[i]) * f; };
const ramp = (L, from, to, top) => top * Math.max(0, Math.min(1, (L - from) / (to - from)));
/**
 * What the shaft asks of the player at fractional level L. `dip` (0..~0.5) is the breather: the density numbers are
 * read from a slightly lower level for a moment right after a level starts; speeds never dip.
 */
export function levelParams(L, dip = 0) {
  L = Math.max(1, L);
  const D = Math.max(1, L - dip), over = Math.max(0, D - 8), speedOver = Math.max(0, L - 8);
  const gmin = Math.max(84, knot(GMIN, Math.min(D, 8)));   // never below 84: a 3-shell ball (52 wide) always fits
  const smin = Math.min(200, D <= 8 ? knot(SMIN, D) : SMIN[8] + 6 * over);
  return {
    tier: Math.floor(L),
    vx: Math.min(330, L <= 8 ? knot(VX, L) : VX[8] + 7 * speedOver),     // sideways speed
    vt: Math.min(400, L <= 8 ? knot(VT, L) : VT[8] + 9 * speedOver),     // falling speed
    gmin, gmax: gmin * 1.45,                              // spike-free stretch of wall (always fits a 3-shell ball)
    smin, smax: smin * 1.8 + 40,                           // length of a spike strip
    pSpike: Math.min(0.97, D <= 8 ? knot(PSPIKE, D) : PSPIKE[8] + 0.004 * over),
    nearBits: Math.min(0.65, 0.3 + 0.07 * (D - 1)),      // share of glow bits tucked right next to a spike
    blockP: Math.min(0.6, ramp(D, 3.5, 5, 0.3) + 0.045 * Math.max(0, D - 5)),
    moveP: Math.min(0.5, ramp(D, 4.5, 6, 0.25) + 0.035 * Math.max(0, D - 6)),
  };
}
/** The shaft at the start of a level (no breather). */
export function tierParams(tier) { return levelParams(tier); }
/** The breather: for a few points after a level starts the shaft is eased by up to BREATHER levels, fading out smoothly. */
export const BREATHER = { dip: 0.5, maxPts: 8, frac: 0.35 };
export function breatherAt(score) {
  const t = tierOf(score);
  if (t < 2) return 0;
  const len = Math.min(BREATHER.maxPts, (tierStart(t + 1) - tierStart(t)) * BREATHER.frac), x = (score - tierStart(t)) / len;
  return x < 1 ? BREATHER.dip * (1 - x) * (1 - x) : 0;
}
const FEATURE_TEXT = { 2: 'Glow bits by the spikes', 3: 'Faster fall', 4: 'Spiky blocks', 5: 'Sliding spikes', 6: 'Narrow safe spots' };
export function tierNote(tier) { return FEATURE_TEXT[tier] || 'Faster and tighter'; }

export function resultMessage(r) {
  const pts = (n) => `${n} point${n === 1 ? '' : 's'}`;
  const head = r.newBest ? (r.prevBest === 0 ? 'FIRST SCORE!' : 'NEW BEST!') : null;
  const toBest = r.prevBest - r.score;
  const toTier = tierStart(r.tier + 1) - r.score;
  const lines = [];
  if (r.newBest) lines.push(r.prevBest > 0 ? `${pts(r.score - r.prevBest)} past your old best!` : `Now beat ${r.score}!`);
  else if (r.prevBest > 0 && toBest === 0) lines.push('Tied your best!');
  else if (r.prevBest === 0) lines.push('Score a point to set your first best');
  else lines.push(`${toBest} off your best`);
  lines.push(`Level ${r.tier} · ${toTier} more for Level ${r.tier + 1}`);
  const tone = r.newBest ? 'best' : toBest > 0 && toBest <= Math.max(3, r.prevBest * 0.1) ? 'close' : 'info';
  return { head: head ?? (tone === 'close' ? 'SO CLOSE!' : r.score === 0 ? 'TRY AGAIN' : 'NICE TRY'), lines, tone };
}

function hash(seed, kind, n) {
  let h = (seed ^ Math.imul(kind + 1, 0x9E3779B1) ^ Math.imul(n + 1, 0x85EBCA6B)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45D9F3B) >>> 0;
  return h >>> 0;
}

/** One physics step of the ball alone (shared by the game and by the bots' look-ahead). Returns -1/1 on a wall bounce. */
export function advance(b, dt, P) {
  b.vy = Math.min(P.vt, b.vy + T.g * dt);
  b.y += b.vy * dt;
  b.x += b.vx * dt;
  const r = rOf(b.shells);
  if (b.x - r <= WL) { b.x = WL + r; b.vx = Math.abs(b.vx); return -1; }
  if (b.x + r >= WR) { b.x = WR - r; b.vx = -Math.abs(b.vx); return 1; }
  return 0;
}

export class Game {
  /** o: H world height, best, seed, speedMul, daily */
  constructor(o = {}) {
    this.W = W;
    this.setLayout(o.H ?? 780, o.shipY, o.counterY ?? 56);
    this.best = o.best ?? 0;
    this.speedMul = o.speedMul ?? 1;
    this.seed = o.seed ?? ((Math.random() * 4294967296) >>> 0);
    this.daily = !!o.daily;
    this.reset();
  }
  setLayout(H, shipY, counterY = this.counterY) {
    this.H = H; this.shipY = shipY ?? H * T.playerFrac; this.counterY = counterY;
  }
  reset(seed) {
    if (seed !== undefined) this.seed = seed >>> 0;
    this.state = 'play';
    this.time = 0; this.realTime = 0; this.deadT = 0;
    this.score = 0; this.tier = 1; this.lvl = 1; this.combo = 0; this.bestMult = 1; this.perfRun = 0;
    this.grazes = 0; this.perfects = 0; this.bounces = 0; this.bits = 0; this.shellsEarned = 0; this.cracks = 0; this.maxShells = 0;
    this.fullFrom = null; this.fullLevels = 0;   // levels cleared while carrying 3 shells, in a row (for collection unlocks)
    // single-run skill feats (0.6 collection unlocks)
    this.perfectStreak = 0; this.bestPerfectStreak = 0;   // PERFECT bounces in a row (not reset by the 3-PERFECT shell reward)
    this.bestCombo = 0;                                    // longest combo (CLOSE, PERFECT or glow bit in a row)
    this.cleanRun = 0; this.bestClean = 0;                  // levels cleared in a row without losing a shell
    this.twoFrom = null; this.twoLevels = 0;               // levels cleared in a row while carrying 2+ shells
    this.events = [];
    this.ball = { x: W / 2, y: 0, vx: VX[1], vy: 120, shells: 0 };
    this.inv = 0; this.lastTap = -9; this.charging = false; this.held = 0; this.chargedFull = false;
    this.segs = { '-1': [], '1': [] }; this.genY = { '-1': T.safeStart, '1': T.safeStart + 140 };
    this.blocks = []; this.blockY = T.safeStart + 500;
    this.bitList = []; this.bitY = 0; this.bitN = 0; this.segN = 0; this.blockN = 0;
    this.timeScale = 1; this.slowT = 0;
    this.prevBest = this.best; this.beaten = false; this.milestoneIdx = 0;
    this.passedPending = 0;   // hazards cleared since the last wall bounce (paid out on that bounce)
    this.camY = this.ball.y - this.shipY;
    this.result = null;
    // the first glow bit sits right on the path you take without tapping, so almost everyone gets a shell
    const probe = { ...this.ball };
    for (let t = 0; t < 1.25; t += 1 / 60) advance(probe, 1 / 60, this.params);
    this.bitList.push({ id: this.bitN++, x: probe.x, y: probe.y, ph: 0, taken: false, near: false });
    this.bitY = probe.y + 200;
    this.generate();
  }
  stream(kind, n) { return mulberry32(hash(this.seed, kind, n)); }
  get mult() { return 1 + Math.min(4, Math.floor(this.combo / 2)); }
  get params() { return levelParams(this.lvl); }
  get charge() { return this.charging ? chargeOf(this.held) : 0; }
  get nextTierAt() { return tierStart(this.tier + 1); }
  get r() { return rOf(this.ball.shells); }
  get shells() { return this.ball.shells; }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }

  /**
   * The one control. Put a thumb down (press) and the jump charges; lift it (release) and the ball jumps: a quick tap
   * is a small hop, a hold of about 0.4 s is the biggest jump. tap(c) is an instant jump of charge c (0..1), which
   * is what bots, tests and the old one-call API use.
   */
  press() {
    if (this.state !== 'play' || this.charging) return;
    this.charging = true; this.held = 0; this.chargedFull = false;
  }
  release() {
    if (!this.charging) return;
    const c = this.charge;
    this.charging = false; this.held = 0;
    if (this.state === 'play') this.tap(c);
  }
  cancelCharge() { this.charging = false; this.held = 0; }
  tap(c = 0) {
    if (this.state !== 'play') return;
    const b = this.ball;
    b.vy = -hopSpeed(c, this.time - this.lastTap);
    this.lastTap = this.time;
    this.emit('hop', { x: b.x, y: b.y, power: c });
  }

  // ---- the shaft -------------------------------------------------------------------------------------
  generate() {
    const limit = this.ball.y + this.H * 1.4 + T.lookahead;   // far enough ahead that the passage check below only edits what is still off screen
    // Everything is built to the difficulty of the moment the ball will REACH it: the score it will have by then is
    // the score now plus one point for every hazard still ahead. That is also what places the breather exactly.
    this.ahead = 0;
    for (const side of [-1, 1]) for (const s of this.segs[side]) if (!s.counted) this.ahead++;
    for (const k of this.blocks) if (!k.counted) this.ahead++;
    const there = () => { const ps = this.score + this.ahead * T.hazardPts; return { ps, tier: tierOf(ps), P: levelParams(levelAt(ps), breatherAt(ps)) }; };
    for (const side of [-1, 1]) {
      const list = this.segs[side];
      while (this.genY[side] < limit) {
        const { tier, P } = there();
        const r = this.stream(2 + (side > 0 ? 1 : 0), this.segN++);
        const gap = P.gmin + (P.gmax - P.gmin) * r();
        if (r() < P.pSpike) {
          const moving = P.moveP > 0 && r() < P.moveP, amp = moving ? 22 : 0;
          const y0 = this.genY[side] + gap + amp, len = P.smin + (P.smax - P.smin) * r();
          list.push({ side, y0, y1: y0 + len, amp, rate: 1.4 + r() * 0.8, ph: r() * 6.28, tier });
          this.genY[side] = y0 + len + amp; this.ahead++;
        } else this.genY[side] += gap;
      }
    }
    // spiky blocks in the middle (level 4+), kept clear of each other
    while (this.blockY < limit) {
      const { tier, P } = there();
      const r = this.stream(5, this.blockN++);
      if (P.blockP > 0 && r() < P.blockP) {
        this.ahead++;
        this.blocks.push({ x: 110 + r() * 140, y: this.blockY, ph: r() * 6.28, tier });
        this.clearBand(this.blockY - T.blockClear, this.blockY + T.blockClear);   // a block always sits in an open pocket of the walls
      }
      this.blockY += 420 + r() * 260;
    }
    // glow bits: some on the open path, some tucked right next to a spike (the greedy choice)
    while (this.bitY < limit) {
      const { ps, P } = there();
      const r = this.stream(6, this.bitN);
      let bit = null;
      if (r() < P.nearBits) {
        const side = r() < 0.5 ? -1 : 1;
        const seg = this.segs[side].find((s) => s.y0 > this.bitY - 60 && s.y0 < this.bitY + 260 && !s.amp);
        if (seg) {
          const above = r() < 0.5;
          bit = { x: side < 0 ? WL + 22 : WR - 22, y: above ? seg.y0 - 24 : seg.y1 + 24, near: true };
        }
      }
      if (!bit) bit = { x: 70 + r() * 220, y: this.bitY + r() * 120, near: false };
      if (!this.blocks.some((k) => Math.hypot(k.x - bit.x, k.y - bit.y) < 70)) this.bitList.push({ id: this.bitN, ...bit, ph: r() * 6.28, taken: false });
      this.bitN++;
      this.bitY += (620 + r() * 360) * Math.min(2.2, 1 + 0.1 * (levelAt(ps) - 1));   // shells get rarer as you climb
    }
    this.ensurePassages();
    const cut = this.camY - 400;
    for (const side of [-1, 1]) this.segs[side] = this.segs[side].filter((s) => s.y1 + s.amp > cut);
    this.blocks = this.blocks.filter((k) => k.y > cut);
    this.bitList = this.bitList.filter((b) => b.y > cut && !b.gone);
  }
  /**
   * Survivability guarantee (0.6). A "passage" is a stretch of shaft where at least one wall has a safe spot big
   * enough for a 3-shell ball. Between two passages both walls are spiked. The ball can drop at most ~312 per
   * wall-to-wall crossing at top speed, so if a both-spiked stretch were longer than that, nothing could get past it.
   * Whenever a both-spiked stretch (worst case: sliding spikes at full sweep) is longer than CORRIDOR.maxBoth, a safe
   * hole is cut into one wall in the middle of it, splitting that spike strip in two. Short stretches are untouched,
   * so the difficulty ramp stays the same.
   */
  ensurePassages() {
    const C = CORRIDOR, r = rOf(T.maxShells);
    const clear = endClear(r);
    const top = Math.max(T.safeStart - 50, this.corridorY ?? -1e9);
    const limit = Math.min(this.genY[-1], this.genY[1]) - 900;   // only judge stretches both walls have finished generating
    if (limit <= top) return;
    const ext = (s) => [s.y0 - s.amp + T.spikeTrim - clear, s.y1 + s.amp - T.spikeTrim + clear];   // centre positions that are deadly
    // passages: union of safe centre-intervals of both walls
    const safe = [];
    for (const side of [-1, 1]) {
      const list = this.segs[side].map(ext).sort((p, q) => p[0] - q[0]);
      let cur = top;
      for (const [a, b] of list) { if (a > cur) safe.push([cur, a]); cur = Math.max(cur, b); }
      if (cur < limit + 900) safe.push([cur, limit + 900]);
    }
    safe.sort((p, q) => p[0] - q[0]);
    const uni = [];
    for (const [a, b] of safe) { if (uni.length && a <= uni.at(-1)[1]) uni.at(-1)[1] = Math.max(uni.at(-1)[1], b); else uni.push([a, b]); }
    let changed = false;
    for (let i = 1; i < uni.length; i++) {
      const a = uni[i - 1][1], b = uni[i][0];
      if (b > limit) break;
      if (b - a > C.maxBoth) {
        const m = (a + b) / 2;
        // cut into the wall whose spike covers the middle; prefer a non-sliding strip
        const cands = [];
        for (const side of [-1, 1]) for (const s of this.segs[side]) { const [x0, x1] = ext(s); if (x0 <= m && m <= x1) cands.push(s); }
        cands.sort((p, q) => (p.amp ? 1 : 0) - (q.amp ? 1 : 0));
        const s = cands[0];
        if (s) { this.cutHole(s, m, C.hole + 2 * clear); changed = true; }
      }
    }
    if (changed && ++this.corridorPasses < 50) return this.ensurePassages();
    this.corridorPasses = 0;
    // everything above `limit` has been checked; remember, but re-check a little overlap next time
    this.corridorY = limit - 600;
  }
  /** Remove every spike (including a sliding strip's full sweep) between y = lo and y = hi on both walls. */
  clearBand(lo, hi) {
    for (const side of [-1, 1]) {
      const out = [];
      for (const s of this.segs[side]) {
        if (s.y1 + s.amp < lo || s.y0 - s.amp > hi) { out.push(s); continue; }
        if (s.y0 < lo - s.amp && lo - s.amp - s.y0 > 12) out.push({ ...s, y1: lo - s.amp });
        if (s.y1 > hi + s.amp && s.y1 - (hi + s.amp) > 12) out.push({ ...s, y0: hi + s.amp });
      }
      this.segs[side] = out;
    }
  }
  /** Cut a safe hole of `len` (deadly-centre units) centred at m into spike strip s, splitting it in two. */
  cutHole(s, m, len) {
    const list = this.segs[s.side];
    const clear = endClear(rOf(T.maxShells));
    const lo = m - len / 2 - s.amp + T.spikeTrim - clear, hi = m + len / 2 + s.amp - T.spikeTrim + clear;   // nominal coords
    const upper = { ...s, y1: lo }, lower = { ...s, y0: hi };
    const i = list.indexOf(s);
    const parts = [];
    if (upper.y1 - upper.y0 > 12) parts.push(upper);
    if (lower.y1 - lower.y0 > 12) parts.push(lower);
    list.splice(i, 1, ...parts);
  }
  segY(s, t) { const o = s.amp ? s.amp * Math.sin(s.ph + t * s.rate) : 0; return [s.y0 + o + T.spikeTrim, s.y1 + o - T.spikeTrim]; }
  /** Is a ball of radius r at (x, y) touching anything deadly at time t? Returns the hazard or null. */
  hazard(x, y, r, t) {
    if (x - r < WL + T.hitD || x + r > WR - T.hitD) {
      const side = x < W / 2 ? -1 : 1;
      for (const s of this.segs[side]) {
        const [a, b] = this.segY(s, t);
        if (b < y - r - 2 || a > y + r + 2) continue;
        // circle vs the spike band (a rectangle hugging the wall)
        const rx0 = side < 0 ? WL - 30 : WR - T.hitD, rx1 = side < 0 ? WL + T.hitD : WR + 30;
        const nx = Math.max(rx0, Math.min(x, rx1)), ny = Math.max(a, Math.min(y, b));
        if ((x - nx) ** 2 + (y - ny) ** 2 < r * r) return { kind: 'spike', seg: s, side };
      }
    }
    for (const k of this.blocks) {
      if (Math.abs(k.y - y) > 60) continue;
      if (Math.hypot(k.x - x, k.y - y) < r + T.blockR * 0.8) return { kind: 'block', block: k };
    }
    return null;
  }
  /** Gap between the ball and the nearest spike on a wall at a bounce (negative = overlapping). */
  closeness(side, y, r, t) {
    let d = 1e9; this.nearSeg = null;
    for (const s of this.segs[side]) {
      const [a, b] = this.segY(s, t);
      const dd = b < y - r ? (y - r) - b : a > y + r ? a - (y + r) : -1;
      if (dd < d) { d = dd; this.nearSeg = s; }
    }
    return d;
  }

  update(dtReal) {
    if (this.state === 'dead') { this.deadT += dtReal; return; }
    dtReal = Math.min(dtReal, 0.1);
    const steps = Math.max(1, Math.ceil(dtReal / (1 / 120)));
    const sub = dtReal / steps;
    for (let i = 0; i < steps && this.state === 'play'; i++) this.step(sub);
  }

  step(dtReal) {
    let target = 1;
    if (this.slowT > 0) { this.slowT -= dtReal; target = T.slowScale; }
    this.timeScale += (target - this.timeScale) * (1 - Math.exp(-22 * dtReal));
    const dt = dtReal * this.timeScale * this.speedMul;
    this.realTime += dtReal; this.time += dt;
    const P = this.params, b = this.ball;
    if (this.charging) {
      this.held += dt;
      if (!this.chargedFull && this.held >= T.chargeT) { this.chargedFull = true; this.emit('charged', { x: b.x, y: b.y }); }
    }
    const speed = Math.sign(b.vx) || 1; b.vx = speed * P.vx;
    const side = advance(b, dt, P);
    if (this.inv > 0) this.inv -= dt;
    this.camY += (b.y - this.shipY - this.camY) * (1 - Math.exp(-10 * dtReal));
    const r = this.r;
    this.countPassed(b.y - r);
    const hz = this.hazard(b.x, b.y, r, this.time);
    if (hz && this.inv <= 0) { this.hit(hz); if (this.state !== 'play') return; }
    if (side) this.bounce(side);
    for (const bit of this.bitList) {
      if (bit.taken) continue;
      if (Math.hypot(bit.x - b.x, bit.y - b.y) < r + T.pickR) this.collect(bit);
    }
    if (b.y + this.H * 1.4 > Math.min(this.genY[-1], this.genY[1], this.bitY, this.blockY)) this.generate();
  }

  /** Spike strips and blocks that are now fully above the ball (above `y`) and not counted yet. */
  countPassed(y) {
    for (const side of [-1, 1]) for (const s of this.segs[side]) if (!s.counted && s.y1 + s.amp < y) { s.counted = true; this.passedPending++; }
    for (const k of this.blocks) if (!k.counted && k.y + T.blockR < y) { k.counted = true; this.passedPending++; }
  }
  bounce(side) {
    const b = this.ball, r = this.r;
    this.bounces++;
    // Scoring (0.6): points come from real progress only. Getting past a spike strip or block (each counts once, ever,
    // so climbing back up or hovering in place can never be farmed) is paid out as a wall bounce completes. PERFECT /
    // CLOSE grades, combo, shells and glow bits are on top, and a spike strip can only be graded once.
    if (this.passedPending > 0) { const n = this.passedPending * T.hazardPts; this.passedPending = 0; this.emit('passed', { n, x: b.x, y: b.y }); this.addScore(n); }
    const d = this.closeness(side, b.y, r, this.time);
    const near = this.nearSeg; this.nearSeg = null;
    const grade = d >= 0 && near && !near.graded ? GRADES.find((q) => d < q.c) : null;
    if (grade) near.graded = true;
    let shellNow = false;
    if (grade) {
      this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.grazes++;
      const mult = this.mult, pts = grade.base * mult;
      if (grade.id === 'perfect') { this.perfects++; this.perfRun++; this.perfectStreak++; this.bestPerfectStreak = Math.max(this.bestPerfectStreak, this.perfectStreak); this.slowT = T.slowTime; } else { this.perfRun = 0; this.perfectStreak = 0; }
      this.bestMult = Math.max(this.bestMult, this.mult);
      this.emit('graze', { x: side < 0 ? WL : WR, y: b.y, side, grade: grade.id, label: grade.label, pts, mult, run: this.perfRun, gap: d });
      this.addScore(pts);
      if (this.perfRun >= 3) { this.perfRun = 0; shellNow = true; }
    } else { this.perfRun = 0; this.perfectStreak = 0; if (this.combo > 0) { const was = this.mult; this.combo = 0; if (was > 1) this.emit('combo-lost', { was }); } }
    this.emit('bounce', { x: side < 0 ? WL : WR, y: b.y, side, grade: grade ? grade.id : null });
    if (shellNow) this.gainShell('perfect');
  }
  collect(bit) {
    bit.taken = true; bit.gone = true;
    this.bits++; this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.bestMult = Math.max(this.bestMult, this.mult);
    const full = this.ball.shells >= T.maxShells;
    const pts = (full ? 5 : 2) * this.mult;
    this.emit('bit', { x: bit.x, y: bit.y, pts, full });
    this.addScore(pts);
    if (!full) this.gainShell('bit');
  }
  gainShell(source) {
    const b = this.ball;
    if (b.shells >= T.maxShells) { this.emit('shell', { source, shells: b.shells, full: true }); this.addScore(10); return; }
    b.shells++; this.shellsEarned++;
    if (b.shells >= T.maxShells && this.fullFrom === null) this.fullFrom = this.tier;
    if (b.shells >= 2 && this.twoFrom === null) this.twoFrom = this.tier;
    this.maxShells = Math.max(this.maxShells, b.shells);
    this.inv = Math.max(this.inv, T.growInv);
    // growing must never push you into a wall
    const r = this.r; b.x = Math.max(WL + r, Math.min(WR - r, b.x));
    this.emit('shell', { source, shells: b.shells, full: false });
  }
  hit(hz) {
    const b = this.ball;
    if (b.shells > 0) {
      b.shells--; this.cracks++; this.fullFrom = null;
      if (b.shells < 2) this.twoFrom = null;
      this.cleanRun = 0; this.perfectStreak = 0;
      this.inv = T.inv; this.combo = 0; this.perfRun = 0;
      const r = this.r; b.x = Math.max(WL + r, Math.min(WR - r, b.x));
      this.emit('crack', { x: b.x, y: b.y, shells: b.shells, kind: hz.kind });
      return;
    }
    this.die(hz);
  }

  addScore(n) {
    const prev = this.params;
    this.score += n; this.lvl = levelAt(this.score);
    this.emit('score', { score: this.score });
    while (tierOf(this.score) > this.tier) {
      this.tier++;
      // cleared a level while holding 3 shells the whole time?
      if (this.fullFrom !== null && this.ball.shells >= T.maxShells) this.fullLevels = Math.max(this.fullLevels, this.tier - this.fullFrom);
      if (this.twoFrom !== null && this.ball.shells >= 2) this.twoLevels = Math.max(this.twoLevels, this.tier - this.twoFrom);
      this.cleanRun++; this.bestClean = Math.max(this.bestClean, this.cleanRun);
      const P = this.params;
      this.emit('tier', { tier: this.tier, speed: P.vt, prevSpeed: prev.vt, note: tierNote(this.tier) });
    }
    while (this.milestoneIdx < MILESTONES.length && this.score >= MILESTONES[this.milestoneIdx]) {
      this.emit('milestone', { score: MILESTONES[this.milestoneIdx] });
      this.milestoneIdx++;
    }
    if (!this.beaten && this.prevBest > 0 && this.score > this.prevBest) {
      this.beaten = true;
      this.emit('beat', { score: this.score, prevBest: this.prevBest });
    }
  }

  die(hz) {
    this.state = 'dead';
    this.deadT = 0;
    const newBest = this.score > this.prevBest;
    if (newBest) this.best = this.score;
    const b = this.ball;
    let killer = null;
    if (hz && hz.kind === 'spike') { const [a, c] = this.segY(hz.seg, this.time); killer = { kind: 'spike', side: hz.side, y0: a, y1: c, x: b.x, y: b.y }; }
    else if (hz && hz.kind === 'block') killer = { kind: 'block', bx: hz.block.x, by: hz.block.y, x: b.x, y: b.y };
    this.result = {
      score: this.score, prevBest: this.prevBest, best: this.best, newBest, tier: this.tier,
      grazes: this.grazes, perfects: this.perfects, streak: this.bestMult, waves: this.bounces,
      bits: this.bits, shellsEarned: this.shellsEarned, cracks: this.cracks, maxShells: this.maxShells, fullLevels: this.fullLevels, perfectStreak: this.bestPerfectStreak, bestCombo: Math.max(this.bestCombo, this.combo), cleanLevels: this.bestClean, twoLevels: this.twoLevels,
      time: this.time, daily: this.daily, seed: this.seed, killer,
    };
    this.emit('death', { x: b.x, y: b.y, result: this.result, hz });
  }

  // ---- test helpers --------------------------------------------------------------------------------
  /** A spike strip on a wall at world y (tests only). */
  debugSpike(side, y0, y1) { const s = { side, y0, y1, amp: 0, rate: 1, ph: 0, tier: this.tier }; this.segs[side].push(s); return s; }
  /** Kill or crack right now, as if a spike were touched. */
  debugHit() { const s = this.debugSpike(this.ball.x < W / 2 ? -1 : 1, this.ball.y - 20, this.ball.y + 20); this.inv = 0; this.hit({ kind: 'spike', seg: s, side: s.side }); }
}
