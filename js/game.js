// Score Storm 0.3: pure game simulation (no DOM, canvas or audio) so a bot can play it in Node for tuning.
//
// You are a glowing orb in free fall. The world scrolls upward past you; walls slide in from the left and the
// right with a gap between them, and you steer sideways to fall through. Each gap you pass is a point, and
// skimming past a wall edge pays a bonus that grows with a multiplier. Every level (stepped by score) makes
// the fall faster and the gaps tighter, and adds new behaviour: swaying gaps, closing walls, double gates.
import { mulberry32 } from './rng.js';

export const W = 360;
export const XL = 0, XR = 360;
export const T = {
  r: 8,                                   // hit radius of the orb (the drawn orb is bigger, so every death is your own fault)
  th: 30,                                 // wall thickness
  playerFrac: 0.3,                        // how far down the screen the orb sits
  grazeC: 28, closeC: 16, perfectC: 7,    // graze bands: gap between orb and wall edge, in world units
  maxStreak: 14, reachSpeed: 480,
  slowScale: 0.45, slowTime: 0.2,
  settle: 95, settleLen: 170,             // swaying and closing walls are frozen for good this close to the orb
};
export const GRADES = [
  { id: 'perfect', label: 'PERFECT', c: T.perfectC, base: 5 },
  { id: 'close', label: 'CLOSE', c: T.closeC, base: 3 },
  { id: 'graze', label: 'GRAZE', c: T.grazeC, base: 1 },
];
export const MILESTONES = [10, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000];

// ---- levels ---------------------------------------------------------------------------------------
const TIER_START = [0, 0, 10, 25, 50, 90, 140, 200];
export function tierStart(tier) { return tier <= 7 ? TIER_START[tier] : 200 + 100 * (tier - 7); }
export function tierOf(score) { let t = 1; while (score >= tierStart(t + 1)) t++; return t; }
const LANE = [0, 120, 110, 101, 94, 88, 83, 78];
const SPEED = [0, 225, 255, 285, 315, 345, 375, 405];
const EVERY = [0, 1.25, 1.15, 1.06, 0.98, 0.91, 0.85, 0.8];
export function tierParams(tier) {
  const over = Math.max(0, tier - 7);
  return {
    tier,
    lane: tier <= 7 ? LANE[tier] : Math.max(60, 78 - 2 * over),          // the gap you must fall through
    speed: tier <= 7 ? SPEED[tier] : Math.min(540, 405 + 15 * over),       // how fast the walls rush up
    every: tier <= 7 ? EVERY[tier] : Math.max(0.6, 0.8 - 0.02 * over),     // seconds between gates
    swayP: tier < 2 ? 0 : Math.min(0.6, 0.3 + 0.08 * (tier - 2)),          // chance of a swaying gap
    pinchP: tier < 3 ? 0 : Math.min(0.6, 0.3 + 0.08 * (tier - 3)),         // chance of walls that close in
    pairP: tier < 4 ? 0 : Math.min(0.55, 0.25 + 0.06 * (tier - 4)),        // chance a second gate follows right behind
    shift: Math.min(240, 100 + 20 * tier),                                  // most the gap may move from the last one
  };
}
const FEATURE_TEXT = { 2: 'Swaying gaps', 3: 'Closing walls', 4: 'Double gates' };
export function tierNote(tier) { return FEATURE_TEXT[tier] || (tier > 2 ? 'Tighter gaps, faster fall' : ''); }

export function resultMessage(r) {
  const pts = (n) => `${n} point${n === 1 ? '' : 's'}`;
  const head = r.newBest ? (r.prevBest === 0 ? 'FIRST SCORE!' : 'NEW BEST!') : null;
  const toBest = r.prevBest - r.score;
  const toTier = tierStart(r.tier + 1) - r.score;
  const lines = [];
  if (r.newBest) lines.push(r.prevBest > 0 ? `${pts(r.score - r.prevBest)} past your old best!` : `Now beat ${r.score}!`);
  else if (r.prevBest > 0 && toBest === 0) lines.push('Tied your best!');
  else if (r.prevBest === 0) lines.push('Score a point to set your first best');
  else lines.push(`${toBest} more for a new best`);
  lines.push(`Level ${r.tier} · ${toTier} more for Level ${r.tier + 1}`);
  const tone = r.newBest ? 'best' : toBest > 0 && toBest <= Math.max(3, r.prevBest * 0.1) ? 'close' : 'info';
  return { head: head ?? (tone === 'close' ? 'SO CLOSE!' : r.score === 0 ? 'TRY AGAIN' : 'NICE TRY'), lines, tone };
}

function hash(seed, kind, n) {
  let h = (seed ^ Math.imul(kind + 1, 0x9E3779B1) ^ Math.imul(n + 1, 0x85EBCA6B)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45D9F3B) >>> 0;
  return h >>> 0;
}
const clamp01 = (v) => Math.min(1, Math.max(0, v));

export class Game {
  /** o: H world height, best, seed, speedMul, daily. The orb sits at shipY = H * playerFrac unless given. */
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
    this.H = H; this.shipY = shipY ?? H * T.playerFrac; this.counterY = counterY; this.counterX = W / 2;
  }
  reset(seed) {
    if (seed !== undefined) this.seed = seed >>> 0;
    this.state = 'play';
    this.time = 0; this.realTime = 0; this.deadT = 0;
    this.score = 0; this.tier = 1; this.streak = 0; this.bestMult = 1;
    this.grazes = 0; this.perfects = 0; this.wavesCleared = 0; this.rowN = 0;
    this.rows = []; this.events = [];
    this.ship = { x: W / 2, targetX: W / 2, vx: 0 };
    this.nextRowAt = 0.4; this.lastDoor = null; this.lastPassT = 0;
    this.timeScale = 1; this.slowT = 0;
    this.prevBest = this.best; this.beaten = false; this.milestoneIdx = 0;
    this.scroll = 0; this.fall = 0;
    this.result = null;
  }
  stream(kind, n) { return mulberry32(hash(this.seed, kind, n)); }
  get mult() { return 1 + Math.min(7, Math.floor(this.streak / 2)); }
  get params() { return tierParams(this.tier); }
  get nextTierAt() { return tierStart(this.tier + 1); }
  get speed() { return this.params.speed * this.speedMul * (0.82 + 0.18 * clamp01(this.time / 10)); }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }
  setTarget(x) { this.ship.targetX = Math.max(14, Math.min(W - 14, x)); }

  // ---- gates ---------------------------------------------------------------------------------------
  /** Push a new gate in below the screen. `gapAfter` is the time since the gate before it (for fair reach). */
  spawnRow(gapAfter, yOff = 0) {
    const n = this.rowN++;
    const r = this.stream(2, n);
    const P = this.params;
    const warm = n < 2 ? 36 : 0;                         // the first two gaps are extra wide
    const lane = P.lane + warm;
    const sway = P.swayP > 0 && r() < P.swayP, pinch = P.pinchP > 0 && r() < P.pinchP;
    // the gap's final centre: never too far from the last one for the time you get (and a wide first move)
    const lo = lane / 2 - 26, hi = W - lane / 2 + 26;
    const prev = this.lastDoor ?? this.ship.x;
    const reach = this.lastDoor === null ? 70 : Math.min(P.shift, Math.max(0, 0.7 * T.reachSpeed * (gapAfter - 0.3)));
    const a = Math.max(lo, prev - reach), b = Math.min(hi, prev + reach);
    let c;
    if (b <= a) c = Math.max(lo, Math.min(hi, prev));
    else {
      c = a + (b - a) * r();
      // favour a real move, not a lazy gap right where you are
      if (n > 0 && Math.abs(c - prev) < 35 && r() < 0.7) { const alt = c + (c < prev ? -1 : 1) * 60; if (alt >= a && alt <= b) c = alt; else { const alt2 = c - (c < prev ? -1 : 1) * 60; if (alt2 >= a && alt2 <= b) c = alt2; } }
    }
    const row = {
      id: n, y: this.H + T.th + 8 + yOff, th: T.th, baseC: c, lane,
      sway, amp: sway ? Math.min(46, 24 + 4 * this.tier) * (r() < 0.5 ? 1 : -1) : 0, ph: r() * 6.28, rate: 1.9 + r() * 0.8,
      pinch: pinch ? Math.min(46, 22 + 3 * this.tier) : 0, tier: this.tier,
      c, w: lane, gl: c - lane / 2, gr: c + lane / 2, minC: 1e9, passed: false, age: 0,
    };
    this.rows.push(row);
    this.lastDoor = c;
    this.emit('row', { row });
    return row;
  }
  /** Visible position of a gate: sway and pinch fade out as it reaches the orb, so the final gap is what the lane says. */
  place(row) {
    const k = clamp01((row.y - (this.shipY + T.settle)) / T.settleLen);
    row.c = row.baseC + row.amp * Math.sin(row.ph + row.age * row.rate) * k;
    row.w = row.lane + 2 * row.pinch * k;
    row.gl = row.c - row.w / 2; row.gr = row.c + row.w / 2;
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
    const dt = dtReal * this.timeScale;
    this.realTime += dtReal; this.time += dt;
    const s = this.ship;
    const nx = s.x + (s.targetX - s.x) * (1 - Math.exp(-45 * dtReal));
    s.vx = (nx - s.x) / dtReal; s.x = nx;

    const v = this.speed;
    this.scroll += v * dt; this.fall += v * dt;

    while (this.time >= this.nextRowAt) {
      const P = this.params;
      const early = Math.max(0, 0.3 - 0.1 * this.rowN);
      const ga = (P.every + early) / this.speedMul;
      this.spawnRow(ga);
      let gap = ga;
      if (P.pairP > 0 && this.stream(4, this.rowN)() < P.pairP) { this.spawnRow(0.5 * P.every / this.speedMul, 0.5 * P.every * this.speed); gap += 0.5 * P.every / this.speedMul; }
      this.nextRowAt = this.time + gap;
    }

    const sy = this.shipY, R = T.r;
    for (let i = 0; i < this.rows.length; i++) {
      const m = this.rows[i];
      m.age += dt; m.y -= v * dt;
      this.place(m);
      const dy = Math.abs(m.y - sy);
      if (dy < m.th / 2 + R - 2) {
        const left = s.x - R - m.gl, right = m.gr - (s.x + R);
        const c = Math.min(left, right);
        if (c < 0) { this.die(m, left < 0 ? -1 : 1); return; }
        if (c < m.minC) { m.minC = c; m.minSide = left < right ? -1 : 1; }
      }
      if (!m.passed && m.y + m.th / 2 < sy - R) { m.passed = true; this.pass(m); }
    }
    this.rows = this.rows.filter((m) => m.y + m.th / 2 > -20);
  }

  pass(m) {
    const c = m.minC;
    const grade = GRADES.find((q) => c < q.c);   // tight to loose, so find() returns the tightest grade that fits
    this.wavesCleared++;
    let grazed = false;
    if (grade) {
      grazed = true;
      const mult = this.mult, pts = grade.base * mult;
      this.grazes++;
      if (grade.id === 'perfect') { this.perfects++; this.slowT = T.slowTime; }
      const before = this.mult;
      this.streak = Math.min(T.maxStreak, this.streak + (grade.id === 'perfect' ? 2 : 1));
      this.bestMult = Math.max(this.bestMult, this.mult);
      const side = m.minSide ?? -1;
      this.emit('graze', { x: this.ship.x, y: m.y, side, edgeX: side < 0 ? m.gl : m.gr, grade: grade.id, label: grade.label, pts, mult, gap: c, up: this.mult > before, newMult: this.mult });
      this.addScore(pts);
    }
    let dropped = false;
    if (!grazed && this.streak > 0) { const b = this.mult; this.streak = Math.max(0, this.streak - 3); dropped = this.mult < b; }
    this.emit('pass', { row: m, grazed, dropped, mult: this.mult });
    this.addScore(1);
  }

  addScore(n) {
    this.score += n;
    this.emit('score', { score: this.score });
    while (tierOf(this.score) > this.tier) {
      const prev = this.params;
      this.tier++;
      const P = this.params;
      this.emit('tier', { tier: this.tier, lane: P.lane, prevLane: prev.lane, note: tierNote(this.tier) });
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

  die(m, side = 0) {
    this.state = 'dead';
    this.deadT = 0;
    const newBest = this.score > this.prevBest;
    if (newBest) this.best = this.score;
    this.result = {
      score: this.score, prevBest: this.prevBest, best: this.best, newBest, tier: this.tier,
      grazes: this.grazes, perfects: this.perfects, streak: this.bestMult, waves: this.wavesCleared,
      time: this.time, daily: this.daily, seed: this.seed,
      killer: m ? { x: this.ship.x, y: m.y, gl: m.gl, gr: m.gr, th: m.th, side } : null,
    };
    this.emit('death', { x: this.ship.x, y: this.shipY, result: this.result, row: m, side });
  }

  // ---- test helpers --------------------------------------------------------------------------------
  /** A static gate (tests only). y defaults to a bit below the orb. */
  debugRow(c, width, y = this.shipY + 200) {
    const row = { id: -1, y, th: T.th, baseC: c, lane: width, sway: false, amp: 0, ph: 0, rate: 1, pinch: 0, tier: this.tier, c, w: width, gl: c - width / 2, gr: c + width / 2, minC: 1e9, passed: false, age: 0 };
    this.rows.push(row);
    return row;
  }
}
