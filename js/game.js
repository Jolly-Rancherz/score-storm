// Score Storm 0.2: pure game simulation (no DOM, canvas or audio) so a bot can play it in Node for tuning.
//
// The idea: your score is the enemy. The counter at the top keeps shattering: its digits break off as heavy gems
// that fling out and fall in a wall with one gap ("door") in it. You slip through the door. Points come from
// risk: pass close to a gem (graze) and every graze builds a multiplier; play safe and it drains. Each level
// (stepped by score) makes the doors tighter, the gems faster and adds new behaviour.
import { mulberry32 } from './rng.js';

export const W = 360;
export const XL = 16, XR = 344;           // the range the walls of a wave must fill
export const T = {
  shipHalfW: 10, shipHalfH: 12,           // hit box is smaller than the drawn ship, so deaths are always your own fault
  floorOff: 20,
  grazeC: 28, closeC: 16, perfectC: 7,    // clearance (world units between your hit box and a gem) for each graze grade
  pop: -70,                                // gems hop up this fast when they break off the counter, then fall
  slide: 0.5,                             // seconds a gem takes to fling out to its column
  maxStreak: 14,
  reachSpeed: 480,                        // speed we assume a thumb can manage when proving a door is reachable
  slowScale: 0.45, slowTime: 0.2,         // brief slow-mo on a perfect graze
};
export const GRADES = [
  { id: 'perfect', label: 'PERFECT', c: T.perfectC, base: 5 },
  { id: 'close', label: 'CLOSE', c: T.closeC, base: 3 },
  { id: 'graze', label: 'GRAZE', c: T.grazeC, base: 1 },
];
export const MILESTONES = [10, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000];

// ---- levels ---------------------------------------------------------------------------------------
const TIER_START = [0, 0, 20, 50, 100, 200, 350, 500];
export function tierStart(tier) { return tier <= 7 ? TIER_START[tier] : 500 + 250 * (tier - 7); }
export function tierOf(score) { let t = 1; while (score >= tierStart(t + 1)) t++; return t; }
const LANE = [0, 90, 82, 76, 71, 67, 63, 60];
const ARRIVE = [0, 1.5, 1.4, 1.3, 1.2, 1.12, 1.05, 0.98];
const EVERY = [0, 1.35, 1.25, 1.15, 1.06, 0.98, 0.92, 0.86];
export function tierParams(tier) {
  const over = Math.max(0, tier - 7);
  return {
    tier,
    lane: tier <= 7 ? LANE[tier] : Math.max(50, 60 - 2 * over),          // the gap (door) you must fit through
    arrive: tier <= 7 ? ARRIVE[tier] : Math.max(0.86, 0.98 - 0.025 * over), // seconds from breaking off to hitting the floor
    every: tier <= 7 ? EVERY[tier] : Math.max(0.76, 0.86 - 0.02 * over),    // seconds between waves
    specialP: tier < 2 ? 0 : Math.min(0.7, 0.3 + 0.1 * (tier - 2)),         // chance a wave has a wobbling or splitting gem
    split: tier >= 4,
    pairP: tier < 5 ? 0 : Math.min(0.55, 0.25 + 0.06 * (tier - 5)),         // chance a second wave follows right behind
  };
}
const FEATURE_TEXT = { 2: 'Wobbling gems', 4: 'Splitting gems', 5: 'Double waves' };
export function tierNote(tier) { return FEATURE_TEXT[tier] || (tier > 2 ? 'Tighter gaps, faster gems' : ''); }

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
const easeOut = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export class Game {
  /** o: H world height, shipY ship row, counterY / counterX where the score counter sits, best, seed, speedMul, daily */
  constructor(o = {}) {
    this.W = W;
    this.setLayout(o.H ?? 780, o.shipY ?? 680, o.counterY ?? 56);
    this.best = o.best ?? 0;
    this.speedMul = o.speedMul ?? 1;
    this.seed = o.seed ?? ((Math.random() * 4294967296) >>> 0);
    this.daily = !!o.daily;
    this.reset();
  }
  setLayout(H, shipY, counterY = this.counterY) {
    this.H = H; this.shipY = shipY; this.floorY = shipY + T.floorOff; this.counterY = counterY; this.counterX = W / 2;
  }
  reset(seed) {
    if (seed !== undefined) this.seed = seed >>> 0;
    this.state = 'play';
    this.time = 0; this.realTime = 0; this.deadT = 0;
    this.score = 0; this.tier = 1; this.streak = 0; this.bestMult = 1;
    this.grazes = 0; this.perfects = 0; this.wavesCleared = 0; this.waveN = 0;
    this.gems = []; this.waves = []; this.events = [];
    this.nextWaveAt = 0.4;
    this.prevBest = this.best; this.beaten = false; this.milestoneIdx = 0;
    this.timeScale = 1; this.slowT = 0;
    this.result = null;
    this.lastDoor = null; this.lastArr = 0;
    this.ship = { x: W / 2, targetX: W / 2, vx: 0 };
  }
  stream(kind, n) { return mulberry32(hash(this.seed, kind, n)); }
  get mult() { return 1 + Math.min(7, Math.floor(this.streak / 2)); }
  get params() { return tierParams(this.tier); }
  get nextTierAt() { return tierStart(this.tier + 1); }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }
  setTarget(x) { this.ship.targetX = Math.max(20, Math.min(W - 20, x)); }

  // ---- waves ---------------------------------------------------------------------------------------
  /** Break the score counter into a wall of gems with one door. `extraDelay` pushes a second wave behind the first. */
  spawnWave(extraDelay = 0) {
    const n = this.waveN++;
    const r = this.stream(2, n);
    const P = this.params;
    // the first few waves are slower and gentler so the first seconds are easy
    const early = Math.max(0, 1.25 - 0.35 * n);
    const arrive = (P.arrive + early) / this.speedMul;
    // a special gem: wobble sways side to side, split slides toward the door late (both are included in the gap)
    let special = null, extra = 0;
    if (P.specialP > 0 && r() < P.specialP) { special = P.split && r() < 0.5 ? 'split' : 'wobble'; extra = special === 'split' ? 16 : 11; }
    const lane = P.lane + extra + (n < 2 ? 30 : 0);  // the first two doors are extra wide
    const span = XR - XL;
    const count = Math.max(2, Math.ceil((span - lane) / 70));
    const slot = (span - lane) / count;
    const w = Math.max(52, Math.min(70, slot * 1.06)), h = w * 1.06;
    const hw = w * 0.5 * 0.84, hh = h * 0.5 * 0.86;
    // pick the door position: far from the last one (you must move), but always reachable in time
    const arrAbs = this.time + extraDelay + arrive;
    const prev = this.lastDoor ?? this.ship.x;
    const reach = this.lastDoor === null ? 120 : Math.max(0, 0.7 * T.reachSpeed * (arrAbs - this.lastArr - 0.2));
    const doors = [];
    for (let nL = 0; nL <= count; nL++) doors.push({ nL, c: XL + nL * slot + lane / 2 });
    let ok = doors.filter((d) => Math.abs(d.c - prev) <= reach);
    if (!ok.length) ok = [doors.reduce((a, b) => (Math.abs(a.c - prev) < Math.abs(b.c - prev) ? a : b))];
    const moved = ok.filter((d) => Math.abs(d.c - prev) > 40);
    const pool = n > 0 && moved.length && r() < 0.75 ? moved : ok;
    const door = pool[Math.floor(r() * pool.length)];
    const D = this.shipY - this.counterY;
    const g = (2 * (D + T.pop * arrive)) / (arrive * arrive);
    const str = String(this.score);
    const color = (this.tier - 1) % 5;
    const wave = { id: n, tier: this.tier, gems: [], alive: 0, grazes: 0, arrAbs, gap: P.lane, special, spawnT: this.time };
    // only ONE neighbour of the door misbehaves, so the extra room built into the lane is exactly what it needs
    const sideDir = door.nL === 0 ? -1 : door.nL === count ? 1 : (r() < 0.5 ? 1 : -1);
    const mk = (xT, idx, adjacent, dir) => {
      const kind = special && adjacent && dir === sideDir ? special : 'plain';
      const gem = {
        ch: str[idx % str.length], xT, x0: this.counterX + (idx - (count - 1) / 2) * 10, y0: this.counterY, vy0: -T.pop, g,
        age: -(idx * 0.06 + extraDelay), w, h, hw, hh, kind, color, ph: r() * 6.28, amp: 11, dir: 0, splitY: this.counterY + 0.5 * D, splitT: 0,
        wave, minC: 1e9, x: this.counterX, y: this.counterY, rot: 0, spin: (r() - 0.5) * 0.5,
      };
      return gem;
    };
    let idx = 0;
    for (let i = 0; i < door.nL; i++) {
      const gm = mk(XL + slot * (i + 0.5), idx++, i === door.nL - 1, 1);
      gm.dir = 1; wave.gems.push(gm);
    }
    for (let j = 0; j < count - door.nL; j++) {
      const gm = mk(XR - slot * (count - door.nL - j - 0.5), idx++, j === 0, -1);
      gm.dir = -1; wave.gems.push(gm);
    }
    // guaranteed free stretch (hit edges, with the wobble/split already subtracted)
    const intrude = (q) => (q.kind === 'wobble' ? q.amp : q.kind === 'split' ? 16 : 0);
    const L = door.nL ? Math.max(...wave.gems.filter((q) => q.dir === 1).map((q) => q.xT + q.hw + intrude(q))) : XL - 6;
    const R = count - door.nL ? Math.min(...wave.gems.filter((q) => q.dir === -1).map((q) => q.xT - q.hw - intrude(q))) : XR + 6;
    wave.doorL = L; wave.doorR = R; wave.doorC = (L + R) / 2;
    wave.alive = wave.gems.length;
    for (const gm of wave.gems) this.gems.push(gm);
    this.waves.push(wave);
    this.lastDoor = door.c; this.lastArr = arrAbs;
    this.emit('wave', { wave, count: wave.gems.length, special });
    return wave;
  }

  // ---- main loop -----------------------------------------------------------------------------------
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

    while (this.time >= this.nextWaveAt) {
      const P = this.params;
      const early = Math.max(0, 0.3 - 0.1 * this.waveN);
      const wave = this.spawnWave();
      let gap = (P.every + early) / this.speedMul;
      if (P.pairP > 0 && this.stream(4, wave.id)() < P.pairP) { this.spawnWave(0.5 * P.every); gap += 0.5 * P.every; }
      this.nextWaveAt = this.time + gap;
    }

    const sy = this.shipY;
    for (let i = this.gems.length - 1; i >= 0; i--) {
      const m = this.gems[i];
      m.age += dt;
      if (m.age < 0) continue;
      const a = m.age;
      let x = m.x0 + (m.xT - m.x0) * easeOut(a / T.slide);
      if (a > T.slide) {
        if (m.kind === 'wobble') x += m.amp * Math.min(1, (a - T.slide) / 0.3) * Math.sin((a - T.slide) * 5.2 + m.ph);
      }
      m.y = m.y0 + m.vy0 * a + 0.5 * m.g * a * a;
      if (m.kind === 'split') {
        if (m.y > m.splitY) m.splitT += dt;
        x += m.dir * 16 * easeOut(m.splitT / 0.22);
        if (m.splitT > 0 && !m.splitDone) { m.splitDone = true; this.emit('split', { gem: m }); }
      }
      m.x = x;
      m.rot = Math.sin(a * 2.4 + m.ph) * 0.07 + m.spin * Math.min(1, a / T.slide) * 0.3;
      const bottom = m.y + m.h / 2;
      const dx = Math.abs(m.x - s.x), dy = Math.abs(m.y - sy);
      if (dx < m.hw + T.shipHalfW && dy < m.hh + T.shipHalfH) { this.die(m); return; }
      if (bottom >= sy - T.shipHalfH) m.minC = Math.min(m.minC, dx - (m.hw + T.shipHalfW));
      if (bottom >= this.floorY) { this.land(m, i); }
    }
  }

  land(m, i) {
    this.gems.splice(i, 1);
    const wave = m.wave;
    this.emit('land', { x: m.x, w: m.w, color: m.color, ch: m.ch });
    // graze: how close did it pass?
    const c = m.minC;
    const grade = c > 0 ? GRADES.find((q) => c < q.c) : null;
    // GRADES is ordered tight to loose, so find() returns the tightest grade that fits
    if (grade) {
      const mult = this.mult;
      const pts = grade.base * mult;
      this.grazes++; wave.grazes++;
      if (grade.id === 'perfect') { this.perfects++; this.slowT = T.slowTime; }
      const before = this.mult;
      this.streak = Math.min(T.maxStreak, this.streak + (grade.id === 'perfect' ? 2 : 1));
      this.bestMult = Math.max(this.bestMult, this.mult);
      this.emit('graze', { x: m.x, grade: grade.id, label: grade.label, pts, mult, gap: c, up: this.mult > before, newMult: this.mult });
      this.addScore(pts);
    }
    wave.alive--;
    if (wave.alive === 0) {
      this.wavesCleared++;
      this.waves.splice(this.waves.indexOf(wave), 1);
      let dropped = false;
      if (wave.grazes === 0 && this.streak > 0) { const b = this.mult; this.streak = Math.max(0, this.streak - 3); dropped = this.mult < b; }
      this.emit('clear', { wave, grazed: wave.grazes > 0, dropped, mult: this.mult });
      this.addScore(1);
    }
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

  die(m) {
    this.state = 'dead';
    this.deadT = 0;
    const newBest = this.score > this.prevBest;
    if (newBest) this.best = this.score;
    this.result = {
      score: this.score, prevBest: this.prevBest, best: this.best, newBest, tier: this.tier,
      grazes: this.grazes, perfects: this.perfects, streak: this.bestMult, waves: this.wavesCleared,
      time: this.time, daily: this.daily, seed: this.seed,
      killer: m ? { x: m.x, y: m.y, w: m.w, h: m.h, ch: m.ch, color: m.color } : null,
    };
    this.emit('death', { x: this.ship.x, y: this.shipY, result: this.result, gem: m });
  }

  // ---- test helpers --------------------------------------------------------------------------------
  /** Drop one extra gem straight down (tests only). */
  debugDrop(ch, x, y = 100, vy = 0) {
    const wave = { id: -1, gems: [], alive: 1, grazes: 0, arrAbs: 0, gap: 0, tier: this.tier, doorL: 0, doorR: 0, doorC: 0 };
    const w = 60, h = 64;
    const A = T.slide + 1;
    const m = { ch, xT: x, x0: x, x, y, y0: y - vy * A, vy0: vy, g: 0, age: A, w, h, hw: w * 0.42, hh: h * 0.43, kind: 'plain', color: 0, ph: 0, amp: 0, dir: 0, splitY: 1e9, splitT: 0, wave, minC: 1e9, rot: 0, spin: 0 };
    wave.gems.push(m); this.gems.push(m); this.waves.push(wave);
    return m;
  }
}
