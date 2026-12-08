// Score Storm — pure game simulation. No DOM, no canvas, no audio: it only moves numbers and
// reports what happened as events, so a bot can play thousands of runs in Node to tune the difficulty.
import { mulberry32 } from './rng.js';

export const W = 360;
export const T = {
  shipHalfW: 11,      // hit box is smaller than the drawn ship (forgiving, "never cheap")
  shipHalfH: 13,
  pickupR: 30,        // spark pick-up reach on the ship row
  floorOff: 20,       // floor sits this far below the ship centre
  nearGap: 14,        // a digit missing the hit box by less than this is a "near miss"
  chainWindow: 2.2,   // seconds between pick-ups that keep a spark chain going
  reachSpeed: 340,    // slowest ship speed (tap mode) used to prove a gap is reachable
  slowScale: 0.32,    // time scale during the near-miss slow-mo
  slowTime: 0.3,      // real seconds of slow-mo
  hotValue: 3,        // a risky spark is worth 3 points
};
export const MILESTONES = [5, 10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000];

/** Which digits of the score changed (left to right). 9->10 gives ['1','0'], 99->100 gives 3, 10->11 gives ['1']. */
export function changedDigits(oldN, newN) {
  const n = String(newN);
  const o = String(oldN).padStart(n.length, ' ');
  const out = [];
  for (let i = 0; i < n.length; i++) if (o[i] !== n[i]) out.push(n[i]);
  return out;
}

/** Block size by how many blocks fall at once: the bigger the roll-over, the narrower each block. */
export function sizeFor(k) {
  return [null, [56, 82], [50, 74], [44, 66], [38, 58], [34, 52]][Math.min(k, 5)];
}

/** Fall speed in world units per second for a given score (before the speed option and screen scale). */
export function speedFor(score) {
  return 115 + 470 * (1 - Math.exp(-score / 30));
}

function hash(seed, kind, n) {
  let h = (seed ^ Math.imul(kind + 1, 0x9E3779B1) ^ Math.imul(n + 1, 0x85EBCA6B)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45D9F3B) >>> 0;
  return h >>> 0;
}

export function resultMessage(r) {
  const pts = (n) => `${n} point${n === 1 ? '' : 's'}`;
  if (r.prevBest === 0) {
    if (r.score === 0) return { head: 'TAP TO TRY AGAIN', msg: 'Grab a spark to get started.', tone: 'info' };
    return { head: 'NICE START!', msg: `Now beat your ${r.score}!`, tone: 'good' };
  }
  if (r.score > r.prevBest) return { head: 'NEW BEST!', msg: `${pts(r.score - r.prevBest)} past your old best!`, tone: 'best' };
  if (r.score === r.prevBest) return { head: 'TIED YOUR BEST!', msg: `You matched your best of ${r.prevBest}.`, tone: 'good' };
  const gap = r.prevBest - r.score;
  return { head: gap <= 3 ? 'SO CLOSE!' : 'NICE RUN', msg: `${pts(gap)} off your best!`, tone: gap <= 3 ? 'close' : 'info' };
}

export class Game {
  /**
   * @param {object} o  H: world height, shipY: ship row, best: saved best, seed: run seed,
   *                    speedMul: slow option (1..0.5), daily: boolean
   */
  constructor(o = {}) {
    this.W = W;
    this.setLayout(o.H ?? 780, o.shipY ?? 680);
    this.best = o.best ?? 0;
    this.speedMul = o.speedMul ?? 1;
    this.seed = o.seed ?? ((Math.random() * 4294967296) >>> 0);
    this.daily = !!o.daily;
    this.reset();
  }
  setLayout(H, shipY) {
    this.H = H;
    this.shipY = shipY;
    this.floorY = shipY + T.floorOff;
    this.scale = (shipY + 60) / 700; // keeps fall time the same on short and tall screens
  }
  reset(seed) {
    if (seed !== undefined) this.seed = seed >>> 0;
    this.state = 'play';
    this.time = 0;
    this.realTime = 0;
    this.score = 0;
    this.chain = 0;
    this.chainT = 0;
    this.maxChain = 0;
    this.sparks = 0;
    this.hotSparks = 0;
    this.nears = 0;
    this.nearCool = 0;
    this.digits = [];
    this.events = [];
    this.sparkN = 0;
    this.groupN = 0;
    this.lastHot = false;
    this.prevBest = this.best;
    this.beaten = false;
    this.milestoneIdx = 0;
    this.timeScale = 1;
    this.slowT = 0;
    this.deadT = 0;
    this.result = null;
    this.ship = { x: W / 2, targetX: W / 2, vx: 0 };
    this.spark = null;
    this.hot = null;
    this.spawnSpark();
  }
  stream(kind, n) { return mulberry32(hash(this.seed, kind, n)); }
  get fallSpeed() { return speedFor(this.score) * this.speedMul * this.scale; }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }

  setTarget(x) {
    const m = 20;
    this.ship.targetX = Math.max(m, Math.min(W - m, x));
  }

  // ---- spawning ---------------------------------------------------------------------------
  arrival(d) { return (this.shipY - d.y) / d.vy; } // seconds until the block reaches the ship row

  penalty(x, ignore) {
    let p = 0;
    for (const d of this.digits) {
      if (d === ignore) continue;
      const t = this.arrival(d);
      if (t > -0.25 && t < 1.7 && Math.abs(x - d.x) < d.hw + 30) p++;
    }
    return p;
  }

  /** The normal spark: always exactly one on the field, never expires. */
  spawnSpark() {
    const n = this.sparkN++;
    const r = this.stream(1, n);
    const sx = this.ship.x;
    let bestX = null, bestP = 1e9;
    for (let i = 0; i < 30; i++) {
      let cx;
      if (n === 0) {
        const side = sx > W / 2 ? -1 : 1;
        cx = sx + side * (70 + r() * 60);
      } else {
        const side = r() < 0.5 ? -1 : 1;
        cx = sx + side * (90 + r() * 170);
        if (cx < 36 || cx > W - 36) cx = sx - side * (90 + r() * 130);
      }
      cx = Math.max(36, Math.min(W - 36, cx));
      if (Math.abs(cx - sx) < 70) continue;
      const p = this.penalty(cx);
      if (p < bestP) { bestP = p; bestX = cx; }
      if (p === 0) break;
    }
    const x = bestX ?? (sx > W / 2 ? 60 : W - 60);
    const blocks = changedDigits(this.score, this.score + 1).length;
    this.spark = { x, hot: false, value: 1, blocks, age: 0 };
    return this.spark;
  }

  /** An optional risky spark worth 3. It sits just beside a block on its way down and never replaces the normal one. */
  maybeSpawnHot() {
    this.hot = null;
    if (this.score < 6 || this.lastHot) { this.lastHot = false; return; }
    const r = this.stream(3, this.sparkN);
    if (r() >= 0.22) return;
    const cands = this.digits.filter((d) => { const t = this.arrival(d); return t > 1.0 && t < 2.6; });
    if (!cands.length) return;
    const d = cands[Math.floor(r() * cands.length)];
    const side = r() < 0.5 ? -1 : 1;
    const cx = d.x + side * (d.hw + 29 + r() * 7);
    const t = this.arrival(d);
    const blocks = changedDigits(this.score, this.score + T.hotValue).length;
    if (cx > 36 && cx < W - 36 && Math.abs(cx - this.ship.x) / T.reachSpeed <= t - 0.35
        && Math.abs(cx - this.spark.x) > 50 && this.penalty(cx, d) === 0 && blocks < 3) {
      this.hot = { x: cx, hot: true, value: T.hotValue, blocks, age: 0 };
      this.lastHot = true;
    }
  }

  aimProb() {
    const s = this.score;
    return s < 5 ? 0 : Math.min(0.85, 0.15 + 0.02 * (s - 5));
  }

  /** Place a group of falling blocks, keeping at least one reachable gap for the ship at all times. */
  spawnDigits(chars) {
    const k = chars.length;
    const n = this.groupN++;
    const r = this.stream(2, n);
    const [w, h] = sizeFor(k);
    const vy = this.fallSpeed;
    const hw = w * 0.5 * 0.88, hh = h * 0.5 * 0.92;
    const stagger = 0.14;
    const gapNeed = 2 * T.shipHalfW + 30;
    const lo = w / 2 + 8, hi = W - w / 2 - 8;
    let best = null, bestFree = -1;
    for (let attempt = 0; attempt < 40; attempt++) {
      const aim = r() < this.aimProb();
      const anchor = aim ? this.ship.x + (r() - 0.5) * 60 : lo + r() * (hi - lo);
      const spacing = w + gapNeed + r() * 30;
      const total = (k - 1) * spacing;
      const left = Math.max(lo, Math.min(hi - total, anchor - total / 2));
      const group = chars.map((ch, i) => ({
        ch, x: left + i * spacing, y: -h / 2 - i * stagger * vy, vy, w, h, hw, hh, minGap: 1e9, born: this.time,
      }));
      if (this.score < 8) { // warm-up: nothing falls on the ship or on the spark for the first few points
        const bad = group.some((d) => Math.abs(d.x - this.ship.x) < d.hw + T.shipHalfW + 55
          || (this.spark && Math.abs(d.x - this.spark.x) < d.hw + 34));
        if (bad && attempt < 38) continue;
      }
      const free = this.freeGap(group);
      if (free.ok) { best = group; break; }
      if (free.size > bestFree) { bestFree = free.size; best = group; }
    }
    for (const d of best) this.digits.push(d);
    this.emit('spawn', { chars, count: k });
  }

  /** Largest free stretch where the ship could stand while this group (and neighbours in time) pass. */
  freeGap(group) {
    const tMin = Math.min(...group.map((d) => this.arrival(d)));
    const all = [...group];
    for (const d of this.digits) {
      const t = this.arrival(d);
      if (group.some((g) => Math.abs(this.arrival(g) - t) < 0.6)) all.push(d);
    }
    const pad = 6;
    const m = 16;
    const blocked = all.map((d) => [d.x - d.hw - T.shipHalfW - pad, d.x + d.hw + T.shipHalfW + pad])
      .sort((a, b) => a[0] - b[0]);
    const free = [];
    let cur = m;
    for (const [a, b] of blocked) {
      if (a > cur) free.push([cur, Math.min(a, W - m)]);
      cur = Math.max(cur, b);
    }
    if (cur < W - m) free.push([cur, W - m]);
    let size = 0, ok = false;
    const reach = Math.max(0, T.reachSpeed * (tMin - 0.3));
    for (const [a, b] of free) {
      const len = b - a;
      size = Math.max(size, len);
      if (len >= 16) {
        const sx = this.ship.x;
        const dist = sx < a ? a - sx : sx > b ? sx - b : 0;
        if (dist <= reach) ok = true;
      }
    }
    return { ok, size };
  }

  // ---- main loop --------------------------------------------------------------------------
  update(dtReal) {
    if (this.state === 'dead') { this.deadT += dtReal; return; }
    dtReal = Math.min(dtReal, 0.1);
    const steps = Math.max(1, Math.ceil(dtReal / (1 / 120)));
    const sub = dtReal / steps;
    for (let i = 0; i < steps && this.state === 'play'; i++) this.step(sub);
  }

  step(dtReal) {
    // slow-mo eases in and out
    let target = 1;
    if (this.slowT > 0) { this.slowT -= dtReal; target = T.slowScale; }
    this.timeScale += (target - this.timeScale) * (1 - Math.exp(-20 * dtReal));
    const dt = dtReal * this.timeScale;
    this.realTime += dtReal;
    this.time += dt;
    this.nearCool -= dt;

    // ship follows the finger almost instantly (real time, so slow-mo gives a real edge)
    const s = this.ship;
    const nx = s.x + (s.targetX - s.x) * (1 - Math.exp(-45 * dtReal));
    s.vx = (nx - s.x) / dtReal;
    s.x = nx;

    if (this.chain > 0) { this.chainT -= dt; if (this.chainT <= 0) this.chain = 0; }
    if (this.spark) this.spark.age += dt;
    if (this.hot) this.hot.age += dt;

    // blocks
    const sy = this.shipY;
    for (let i = this.digits.length - 1; i >= 0; i--) {
      const d = this.digits[i];
      d.y += d.vy * dt;
      const bottom = d.y + d.h / 2;
      // hit test (rectangle vs rectangle, slightly shrunk on both sides)
      const dx = Math.abs(d.x - s.x), dy = Math.abs(d.y - sy);
      if (dx < d.hw + T.shipHalfW && dy < d.hh + T.shipHalfH) { this.die(d); return; }
      if (bottom >= sy - T.shipHalfH) d.minGap = Math.min(d.minGap, dx - (d.hw + T.shipHalfW));
      if (bottom >= this.floorY) {
        this.digits.splice(i, 1);
        this.emit('land', { x: d.x, w: d.w, ch: d.ch, power: d.w / 56 });
        if (d.minGap > 0 && d.minGap < T.nearGap && this.nearCool <= 0) {
          this.nearCool = 0.6;
          this.nears++;
          this.slowT = T.slowTime;
          this.emit('near', { x: d.x, gap: d.minGap });
        }
      }
    }

    // sparks (the risky one wins if both are in reach)
    if (this.hot && Math.abs(this.hot.x - s.x) < T.pickupR) this.collect(this.hot);
    else if (this.spark && Math.abs(this.spark.x - s.x) < T.pickupR) this.collect(this.spark);
  }

  collect(sp) {
    const old = this.score;
    this.score += sp.value;
    this.sparks++;
    if (sp.hot) this.hotSparks++;
    this.chain = this.chain > 0 ? this.chain + 1 : 1;
    this.chainT = T.chainWindow;
    this.maxChain = Math.max(this.maxChain, this.chain);
    this.emit('collect', { x: sp.x, y: this.shipY, hot: sp.hot, value: sp.value, chain: this.chain, score: this.score });
    const chars = changedDigits(old, this.score);
    let warn;
    if (sp.hot) { // took the risky one: the normal spark stays where it is, but its warning may change
      this.hot = null;
      this.spark.blocks = changedDigits(this.score, this.score + 1).length;
      warn = this.spark;
      this.spawnDigits(chars);
    } else {
      warn = this.spawnSpark();   // the next spark first, so the new blocks can keep clear of it while you warm up
      this.spawnDigits(chars);
      this.maybeSpawnHot();
    }
    if (warn.blocks >= 3) this.emit('warn', { blocks: warn.blocks, next: this.score + warn.value });
    while (this.milestoneIdx < MILESTONES.length && this.score >= MILESTONES[this.milestoneIdx]) {
      this.emit('milestone', { score: MILESTONES[this.milestoneIdx] });
      this.milestoneIdx++;
    }
    if (!this.beaten && this.prevBest > 0 && this.score > this.prevBest) {
      this.beaten = true;
      this.emit('beat', { score: this.score, prevBest: this.prevBest });
    }
  }

  die(d) {
    this.state = 'dead';
    this.deadT = 0;
    const newBest = this.score > this.prevBest;
    if (newBest) this.best = this.score;
    this.result = {
      score: this.score, prevBest: this.prevBest, best: this.best, newBest,
      sparks: this.sparks, hot: this.hotSparks, near: this.nears, chain: this.maxChain,
      time: this.time, daily: this.daily, seed: this.seed,
    };
    this.emit('death', { x: this.ship.x, y: this.shipY, by: d ? d.ch : null, result: this.result });
  }

  // ---- test helpers -------------------------------------------------------------------------
  debugDrop(ch, x, y = -30, k = 1) {
    const [w, h] = sizeFor(k);
    const d = { ch, x, y, vy: this.fallSpeed, w, h, hw: w * 0.44, hh: h * 0.46, minGap: 1e9, born: this.time };
    this.digits.push(d);
    return d;
  }
}
