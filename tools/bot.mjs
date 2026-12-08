// Human-like bots for tuning. Every `think` seconds a bot imagines a handful of tap patterns over a short look-
// ahead (novices look less far and try fewer ideas), scores them (dying is awful, losing a shell is bad, glow bits
// and PERFECT bounces are good for greedy players) and starts the best one. Its taps land late and a little off
// time, like a real thumb, so close calls go wrong sometimes. A tap is [seconds from now, charge 0..1]: bots mix quick
// taps with held (charged) jumps, and a charged jump has to be planned at least its hold time ahead.
import { Game, T, CORRIDOR, advance, rOf, hopSpeed } from '../js/game.js';
import { mulberry32 } from '../js/rng.js';

const ENV = typeof process !== 'undefined' ? process.env : {};
if (ENV.BC) T.blockClear = +ENV.BC;   // tuning experiments
if (ENV.MB) CORRIDOR.maxBoth = +ENV.MB;
const DRIVE = +(ENV.DRIVE ?? 0.05);   // how much a bot wants to get somewhere: only depth scores now
export const SKILLS = {
  novice:  { think: 0.18, horizon: 0.5,  plans: 4,  delay: 0.15, jitter: 0.12,  blur: 30, greed: 0.6, perfect: 0,   lapse: 0.22, pad: 0, panic: 0.06, charge: 0.1 },
  casual:  { think: 0.13, horizon: 0.75, plans: 7,  delay: 0.1,  jitter: 0.08,  blur: 18, greed: 0.8, perfect: 0.1, lapse: 0.07, pad: 1, charge: 0.25 },
  average: { think: 0.1,  horizon: 1.0,  plans: 11, delay: 0.06, jitter: 0.04,  blur: 8,  greed: 1,   perfect: 0.2, lapse: 0.04, pad: 2, charge: 0.4 },
  skilled: { think: 0.08, horizon: 1.25, plans: 15, delay: 0.04, jitter: 0.025, blur: 4,  greed: 1.1, perfect: 0.35, lapse: 0.015, pad: 4, charge: 0.5 },
  expert:  { think: 0.06, horizon: 1.5,  plans: 20, delay: 0.03, jitter: 0.015, blur: 2,  greed: 1.3, perfect: 0.6, lapse: 0.005, pad: 5, charge: 0.6 },
};

export class Bot {
  constructor(skillName = 'average', botSeed = 1) {
    this.skill = typeof skillName === 'string' ? SKILLS[skillName] : skillName;
    this.rng = mulberry32(botSeed * 7919 + 13);
    this.nextThink = 0; this.pending = []; this.best = null;
  }
  plan(g) {
    const { skill, rng } = this, H = skill.horizon;
    const plans = [[]];
    if (this.best) plans.push(this.best.map(([t, c]) => [t - skill.think, c]).filter(([t]) => t >= 0));
    // single taps on a grid (quick, then charged), then random patterns
    const step = H / Math.max(3, Math.floor(skill.plans / 2));
    for (let t = 0; t < H; t += step) { plans.push([[t, 0]]); if (skill.charge) for (const c of [0.5, 1]) plans.push([[Math.max(t, c * T.chargeT), c]]); }
    const pick = () => (rng() < skill.charge ? (rng() < 0.5 ? 0.5 : 1) : 0);
    while (plans.length < skill.plans * 1.6 + (skill.charge ? 6 : 0)) {
      const p = []; let t = rng() < 0.5 ? 0 : rng() * H;
      while (t < H) { const c = pick(); t = Math.max(t, c * T.chargeT); p.push([t, c]); if (rng() < 0.5) break; t += 0.18 + rng() * 0.55; }
      plans.push(p);
    }
    this.err = (rng() - 0.5) * 2 * (skill.blur || 0);
    let best = null, bestV = -1e9;
    for (const p of plans) { const v = this.rate(g, p); if (v > bestV) { bestV = v; best = p; } }
    this.best = best;
    return best;
  }
  rate(g, taps) {
    const { skill } = this, P = g.params, dt = 1 / 60, pad = skill.pad || 0;
    const b = { ...g.ball }; b.y += this.err || 0; let inv = g.inv, v = -0.6 * taps.length, ti = 0, last = g.lastTap - g.time;
    const got = new Set();
    for (let t = 0; t < skill.horizon; t += dt) {
      while (ti < taps.length && taps[ti][0] + skill.delay <= t) {
        b.vy = -hopSpeed(taps[ti][1], t - last); last = t;
        ti++;
      }
      const side = advance(b, dt, P);
      inv -= dt;
      const r = rOf(b.shells), tt = g.time + t;
      if (inv <= 0 && g.hazard(b.x, b.y, r + pad, tt)) {
        if (b.shells > 0 && !skill.strict) { b.shells--; inv = T.inv; v -= 300 + (skill.horizon - t) * 250; }
        else return v - 1000 - (skill.horizon - t) * 600;
      }
      if (side) {
        const d = g.closeness(side, b.y, r, tt);
        if (d >= 0 && d < T.perfectC) v += 30 * skill.perfect; else if (d >= 0 && d < T.closeC) v += 8 * skill.perfect;
      }
      for (const bit of g.bitList) {
        if (bit.taken || got.has(bit.id) || Math.abs(bit.y - b.y) > 50) continue;
        if (Math.hypot(bit.x - b.x, bit.y - b.y) < r + T.pickR) { got.add(bit.id); v += skill.greed * (b.shells < T.maxShells ? 60 : 15); }
      }
    }
    return v + (skill.drive ?? DRIVE) * (b.y - g.ball.y);   // players want to get somewhere: depth is progress
  }
  /** Call every frame; returns { c } (the charge 0..1 of the jump) when the thumb lets go, else false. */
  next(g, dt) {
    const { skill, rng } = this;
    if (g.time >= this.nextThink) {
      this.nextThink = g.time + skill.think;
      if (skill.panic && rng() < skill.panic) this.pending.push({ at: g.time + skill.delay, c: 0 });
      else if (rng() >= skill.lapse) {
        const p = this.plan(g);
        if (p.length && p[0][0] < skill.think) {
          const gauss = Math.sqrt(-2 * Math.log(rng() + 1e-9)) * Math.cos(2 * Math.PI * rng());
          const c = p[0][1] ? Math.max(0, Math.min(1, p[0][1] + (rng() - 0.5) * 0.2)) : 0;   // holds are never exact
          this.pending.push({ at: g.time + p[0][0] + Math.max(0, skill.delay + gauss * skill.jitter), c });
          this.best = p.slice(1).map(([t, c2]) => [t - p[0][0], c2]);
        }
      }
    }
    if (this.pending.length && g.time >= this.pending[0].at) return this.pending.shift();
    return false;
  }
}

export function playRun(opts = {}) {
  const bot = new Bot(opts.skill ?? 'average', opts.botSeed ?? 1);
  const g = new Game({ H: opts.H ?? 780, seed: opts.seed ?? 1234, best: opts.best ?? 0, speedMul: opts.speedMul ?? 1 });
  const dt = 1 / 60, maxT = opts.maxTime ?? 120;
  let shellAt = null;
  while (g.state === 'play' && g.time < maxT) {
    const a = bot.next(g, dt); if (a) g.tap(a.c);
    g.update(dt);
    for (const e of g.drain()) if (e.type === 'shell' && shellAt === null) shellAt = g.time;
  }
  return { score: g.score, time: g.time, died: g.state === 'dead', tier: g.tier, perfects: g.perfects, bits: g.bits, shellsEarned: g.shellsEarned, cracks: g.cracks, maxShells: g.maxShells, shellAt, streak: g.bestMult, fullLevels: g.fullLevels, bounces: g.bounces,
    perfectStreak: g.bestPerfectStreak, bestCombo: Math.max(g.bestCombo, g.combo), cleanLevels: g.bestClean, twoLevels: g.twoLevels };
}

if (typeof process !== 'undefined' && process.argv[1] && process.argv[1].endsWith('bot.mjs')) {
  const n = +(process.argv[2] ?? 100);
  const only = process.argv[3];
  const pct = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
  for (const skill of Object.keys(SKILLS)) {
    if (only && only !== 'all' && skill !== only) continue;
    const rs = [];
    for (let i = 0; i < n; i++) rs.push(playRun({ skill, botSeed: i + 1, seed: 1000 + i * 31, maxTime: +(ENV.MAXT ?? 120) }));
    const t = rs.map((r) => r.time), s = rs.map((r) => r.score);
    const shell = rs.filter((r) => r.shellsEarned > 0).length / n, crack = rs.filter((r) => r.cracks > 0).length / n;
    console.log(`${skill.padEnd(8)} time med ${pct(t, .5).toFixed(1)}s p10 ${pct(t, .1).toFixed(1)} p90 ${pct(t, .9).toFixed(1)} | score med ${pct(s, .5)} p10 ${pct(s, .1)} p90 ${pct(s, .9)} | level med ${pct(rs.map((r) => r.tier), .5)} | got a shell ${(shell * 100).toFixed(0)}% saved by one ${(crack * 100).toFixed(0)}% 3 shells ${(rs.filter((r) => r.maxShells === 3).length / n * 100).toFixed(0)}% | perfects med ${pct(rs.map((r) => r.perfects), .5)} | die<3s ${rs.filter((r) => r.time < 3).length} <10s ${(rs.filter((r) => r.time < 10).length / n * 100).toFixed(0)}% | alive@120 ${rs.filter((r) => !r.died).length}`);
  }
}
