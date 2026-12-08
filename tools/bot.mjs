// Human-like bot for tuning: limited speed, reaction delay, aim noise and attention lapses.
import { Game, W, T } from '../js/game.js';
import { mulberry32 } from '../js/rng.js';

export const SKILLS = {
  novice:  { pause: 1.0, speed: 300, react: 0.5, noise: 16, lapse: 0.18, greedy: 0.0 },
  casual:  { pause: 0.8, speed: 380, react: 0.4, noise: 13, lapse: 0.13, greedy: 0.0 },
  average: { pause: 0.65, speed: 450, react: 0.34, noise: 11, lapse: 0.1, greedy: 0.0 },
  good:    { pause: 0.4, speed: 650, react: 0.22, noise: 6, lapse: 0.05, greedy: 0.3 },
  expert:  { pause: 0.22, speed: 900, react: 0.14, noise: 4, lapse: 0.02, greedy: 0.3 },
};

function safeAlong(g, from, to, speed, ignored, margin) {
  // simulate the ship moving from -> to at `speed` and check it never overlaps a block
  const dist = Math.abs(to - from);
  const tTravel = dist / speed;
  const tEnd = tTravel + 0.9;
  for (let t = 0; t <= tEnd; t += 0.025) {
    const x = t >= tTravel ? to : from + Math.sign(to - from) * speed * t;
    for (const d of g.digits) {
      if (ignored.has(d)) continue;
      const y = d.y + d.vy * t * g.timeScale;
      if (Math.abs(y - g.shipY) < d.hh + T.shipHalfH + 6 &&
          Math.abs(x - d.x) < d.hw + T.shipHalfW + margin) return false;
    }
  }
  return true;
}

/** A human-like player. Works on a Game in Node, or on the live page's game for browser tests. */
export class Bot {
  constructor(skillName = 'average', botSeed = 1) {
    this.skill = SKILLS[skillName];
    this.rng = mulberry32(botSeed * 7919 + 13);
    this.nextThink = 0; this.holdUntil = 0; this.lastScore = 0; this.ignored = new Set(); this.targetX = null;
  }
  /** Returns where the ship's target should be after dt seconds, moving no faster than the skill's speed. */
  next(g, dt) {
    const { skill, rng } = this;
    if (this.targetX === null) this.targetX = g.ship.targetX;
    if (g.score !== this.lastScore) { this.lastScore = g.score; this.holdUntil = g.realTime + skill.pause * (0.6 + rng() * 0.8); }
    if (g.realTime >= this.nextThink) {
      this.nextThink = g.realTime + skill.react * (0.7 + rng() * 0.6);
      for (const d of g.digits) if (d._seenAt === undefined) { d._seenAt = g.realTime; d._blindUntil = rng() < skill.lapse * 3 ? g.realTime + 0.3 + rng() * 0.8 : 0; }
      const ignored = this.ignored = new Set(g.digits.filter((d) => g.realTime < d._blindUntil));
      const hot = g.hot && rng() < skill.greedy ? g.hot : null;
      const goal = g.realTime < this.holdUntil ? null : (hot ?? g.spark).x;
      const cur = g.ship.x;
      let chosen = null;
      if (goal !== null) {
        const tx = goal + (rng() - 0.5) * skill.noise;
        if (safeAlong(g, cur, tx, skill.speed, ignored, 10)) chosen = tx;
      }
      if (chosen === null) {
        if (safeAlong(g, cur, cur, skill.speed, ignored, 10)) chosen = cur;
        else {
          let bestD = 1e9;
          for (let x = 20; x <= W - 20; x += 5) {
            const dd = Math.abs(x - cur);
            if (dd < bestD && safeAlong(g, cur, x, skill.speed, ignored, 10)) { bestD = dd; chosen = x; }
          }
          if (chosen === null) chosen = cur;
        }
      }
      this.targetX = Math.max(20, Math.min(W - 20, chosen));
    }
    const diff = this.targetX - g.ship.targetX;
    return g.ship.targetX + Math.sign(diff) * Math.min(Math.abs(diff), skill.speed * dt);
  }
}

export function playRun(opts = {}) {
  const bot = new Bot(opts.skill ?? 'average', opts.botSeed ?? 1);
  const g = new Game({ H: opts.H ?? 780, shipY: opts.shipY ?? 680, seed: opts.seed ?? 1234, best: opts.best ?? 0, speedMul: opts.speedMul ?? 1 });
  const dt = 1 / 60;
  const maxT = opts.maxTime ?? 600;
  const trace = [];
  let steps = 0;
  while (g.state === 'play' && g.time < maxT && steps++ < 60 * 3600) {
    g.setTarget(bot.next(g, dt));
    if (opts.trace) { trace.push({ t: +g.time.toFixed(2), sx: +g.ship.x.toFixed(0), spark: g.spark.x, score: g.score, d: g.digits.map((d) => `${d.ch}@${d.x.toFixed(0)},${d.y.toFixed(0)}`).join(' ') }); if (trace.length > 120) trace.shift(); }
    g.update(dt);
    g.drain();
  }
  return { trace, score: g.score, time: g.time, died: g.state === 'dead', sparks: g.sparks, hot: g.hotSparks, near: g.nears, chain: g.maxChain };
}

if (typeof process !== 'undefined' && process.argv[1] && process.argv[1].endsWith('bot.mjs')) {
  const n = +(process.argv[2] ?? 60);
  for (const skill of Object.keys(SKILLS)) {
    const rs = [];
    for (let i = 0; i < n; i++) rs.push(playRun({ skill, botSeed: i + 1, seed: 1000 + i * 31, maxTime: 400 }));
    const t = rs.map((r) => r.time).sort((a, b) => a - b), s = rs.map((r) => r.score).sort((a, b) => a - b);
    const med = (a) => a[Math.floor(a.length / 2)];
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    console.log(`${skill.padEnd(8)} time mean ${mean(t).toFixed(1)}s med ${med(t).toFixed(1)} p10 ${t[Math.floor(n * .1)].toFixed(1)} p90 ${t[Math.floor(n * .9)].toFixed(1)} | score med ${med(s)} p90 ${s[Math.floor(n * .9)]} max ${s[n - 1]} | near ${mean(rs.map(r => r.near)).toFixed(1)} hot ${mean(rs.map(r => r.hot)).toFixed(1)} survived ${rs.filter(r => !r.died).length}`);
  }
}
