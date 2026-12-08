// Human-like bots for tuning. They start moving toward the next gap `react` seconds after clearing the last one,
// steer with thumb-sized error and a speed limit, and track a swaying gap as they see it. Novices aim for the
// middle of the gap; skilled players hug a wall edge to skim it for points.
import { Game, W, T } from '../js/game.js';
import { mulberry32 } from '../js/rng.js';

export const SKILLS = {
  novice:   { react: 0.38, speed: 520,  noise: 30, hug: 0,   aim: 18, lapse: 0.08 },
  casual:   { react: 0.3,  speed: 650,  noise: 20, hug: 0.2, aim: 16, lapse: 0.04 },
  average:  { react: 0.24, speed: 800,  noise: 13, hug: 0.5, aim: 13, lapse: 0.015 },
  skilled:  { react: 0.17, speed: 1100, noise: 5,  hug: 1,   aim: 11, lapse: 0 },
  expert:   { react: 0.12, speed: 1400, noise: 3,  hug: 1,   aim: 9,  lapse: 0 },
};

export class Bot {
  constructor(skillName = 'average', botSeed = 1) {
    this.skill = typeof skillName === 'string' ? SKILLS[skillName] : skillName;
    this.rng = mulberry32(botSeed * 7919 + 13);
    this.plans = new Map(); this.targetX = null; this.lastPass = 0; this.seen = -1;
  }
  gauss() { const r = this.rng; return Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r()); }
  next(g, dt) {
    const { skill, rng } = this;
    if (this.targetX === null) this.targetX = g.ship.targetX;
    // remember when the last gate was cleared
    const behind = g.rows.filter((m) => m.passed).length;
    if (g.wavesCleared !== this.seen) { this.seen = g.wavesCleared; this.lastPass = g.time; }
    const row = g.rows.find((m) => !m.passed && m.id >= 0);
    if (row) {
      let plan = this.plans.get(row.id);
      if (!plan) {
        const wait = skill.react * (rng() < skill.lapse ? 2.2 : 1);
        if (g.time >= this.lastPass + wait) {
          let o = 0;
          if (row.id >= 2 && rng() < skill.hug) {
            const c = skill.aim * (0.8 + 0.4 * rng());
            const half = row.lane / 2 - T.r - c;
            o = Math.max(0, half) * (g.ship.x < row.baseC ? -1 : 1);
          }
          plan = { o, noise: this.gauss() * skill.noise };
          this.plans.set(row.id, plan);
        }
      }
      if (plan) this.targetX = Math.max(14, Math.min(W - 14, row.c + plan.o + plan.noise));
    }
    const diff = this.targetX - g.ship.targetX;
    return g.ship.targetX + Math.sign(diff) * Math.min(Math.abs(diff), skill.speed * dt);
  }
}

export function playRun(opts = {}) {
  const bot = new Bot(opts.skill ?? 'average', opts.botSeed ?? 1);
  const g = new Game({ H: opts.H ?? 780, seed: opts.seed ?? 1234, best: opts.best ?? 0, speedMul: opts.speedMul ?? 1 });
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
