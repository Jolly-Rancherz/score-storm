// Human-like bots for tuning. They see a wave `react` seconds after it breaks off the counter, aim for the door
// with thumb-sized error, and can only move as fast as a thumb. Novices aim for the middle of the door;
// skilled players hug the edge of a gem to graze it for points.
import { Game, W, T } from '../js/game.js';
import { mulberry32 } from '../js/rng.js';

export const SKILLS = {
  novice:   { react: 0.45, speed: 450,  noise: 26, hug: 0,   aim: 16, lapse: 0.06 },
  casual:   { react: 0.36, speed: 600,  noise: 18, hug: 0.2, aim: 15, lapse: 0.03 },
  average:  { react: 0.28, speed: 750,  noise: 12, hug: 0.5, aim: 12, lapse: 0.01 },
  skilled:  { react: 0.2,  speed: 1100, noise: 5,  hug: 1,   aim: 11, lapse: 0 },
  expert:   { react: 0.14, speed: 1400, noise: 3,  hug: 1,   aim: 9,  lapse: 0 },
};

export class Bot {
  constructor(skillName = 'average', botSeed = 1) {
    this.skill = typeof skillName === 'string' ? SKILLS[skillName] : skillName;
    this.rng = mulberry32(botSeed * 7919 + 13);
    this.plans = new Map(); this.targetX = null; this.cur = null;
  }
  gauss() { const r = this.rng; return Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r()); }
  next(g, dt) {
    const { skill, rng } = this;
    if (this.targetX === null) { this.targetX = g.ship.targetX; }
    const wave = g.waves.find((w) => w.id >= 0);
    if (wave) {
      let plan = this.plans.get(wave.id);
      const seenAt = wave.spawnT + skill.react * (rng() < skill.lapse ? 2.2 : 1);
      if (!plan && g.time >= seenAt) {
        const lo = wave.doorL + T.shipHalfW, hi = wave.doorR - T.shipHalfW;
        let x;
        if (rng() < skill.hug) {
          const fromLeft = g.ship.x < (lo + hi) / 2;
          const c = skill.aim * (0.8 + 0.4 * rng());
          x = fromLeft ? lo + c : hi - c;
          if (hi - lo < 2 * c) x = (lo + hi) / 2;
        } else x = (lo + hi) / 2;
        plan = { x: x + this.gauss() * skill.noise };
        this.plans.set(wave.id, plan);
      }
      if (plan) this.targetX = Math.max(20, Math.min(W - 20, plan.x));
    }
    const diff = this.targetX - g.ship.targetX;
    return g.ship.targetX + Math.sign(diff) * Math.min(Math.abs(diff), skill.speed * dt);
  }
}

export function playRun(opts = {}) {
  const bot = new Bot(opts.skill ?? 'average', opts.botSeed ?? 1);
  const g = new Game({ H: opts.H ?? 780, shipY: opts.shipY ?? 680, seed: opts.seed ?? 1234, best: opts.best ?? 0, speedMul: opts.speedMul ?? 1 });
  const dt = 1 / 60;
  const maxT = opts.maxTime ?? 120;
  let steps = 0;
  while (g.state === 'play' && g.time < maxT && steps++ < 60 * 3600) {
    g.setTarget(bot.next(g, dt));
    g.update(dt);
    g.drain();
  }
  return { score: g.score, time: g.time, died: g.state === 'dead', tier: g.tier, grazes: g.grazes, perfects: g.perfects, streak: g.bestMult, waves: g.wavesCleared };
}

if (typeof process !== 'undefined' && process.argv[1] && process.argv[1].endsWith('bot.mjs')) {
  const n = +(process.argv[2] ?? 200);
  const pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const only = process.argv[3];
  for (const skill of Object.keys(SKILLS)) {
    if (only && skill !== only) continue;
    const rs = [];
    for (let i = 0; i < n; i++) rs.push(playRun({ skill, botSeed: i + 1, seed: 1000 + i * 31, maxTime: 120 }));
    const t = rs.map((r) => r.time).sort((a, b) => a - b), s = rs.map((r) => r.score).sort((a, b) => a - b);
    const d3 = rs.filter((r) => r.time < 3).length, d10 = rs.filter((r) => r.time < 10).length;
    console.log(`${skill.padEnd(8)} time med ${pct(t, .5).toFixed(1)}s p10 ${pct(t, .1).toFixed(1)} p90 ${pct(t, .9).toFixed(1)} mean ${mean(t).toFixed(1)} | score med ${pct(s, .5)} p10 ${pct(s, .1)} p90 ${pct(s, .9)} mean ${mean(s).toFixed(0)} | tier med ${pct(rs.map(r => r.tier).sort((a, b) => a - b), .5)} | die<3s ${d3} die<10s ${(d10 / n * 100).toFixed(0)}% | alive@120s ${rs.filter(r => !r.died).length}`);
  }
}
