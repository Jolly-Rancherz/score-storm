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
  const tEnd = tTravel + 0.45;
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

export function playRun(opts = {}) {
  const skill = SKILLS[opts.skill ?? 'average'];
  const rng = mulberry32((opts.botSeed ?? 1) * 7919 + 13);
  const g = new Game({ H: opts.H ?? 780, shipY: opts.shipY ?? 680, seed: opts.seed ?? 1234, best: opts.best ?? 0, speedMul: opts.speedMul ?? 1 });
  const dt = 1 / 60;
  let targetX = g.ship.x, nextThink = 0, holdUntil = 0, lastScore = 0, ignored = new Set(), steps = 0;
  const maxT = opts.maxTime ?? 600;
  const trace = [];
  const stats = { near: 0, hot: 0 };
  while (g.state === 'play' && g.time < maxT) {
    if (g.score !== lastScore) { lastScore = g.score; holdUntil = g.realTime + skill.pause * (0.6 + rng() * 0.8); }
    // the bot only re-plans every `react` seconds (it has reaction time)
    if (g.realTime >= nextThink) {
      nextThink = g.realTime + skill.react * (0.7 + rng() * 0.6);
      for (const d of g.digits) if (d._seenAt === undefined) { d._seenAt = g.realTime; d._blindUntil = rng() < skill.lapse * 3 ? g.realTime + 0.3 + rng() * 0.8 : 0; }
      ignored = new Set(g.digits.filter((d) => g.realTime < d._blindUntil));
      const hot = g.hot && rng() < skill.greedy ? g.hot : null;
      const goal = g.realTime < holdUntil ? null : (hot ?? g.spark).x;
      const cur = g.ship.x;
      let noise = 0;
      let chosen = null;
      if (goal !== null) {
        const tx = goal + (rng() - 0.5) * 2 * skill.noise * 0.5;
        if (safeAlong(g, cur, tx, skill.speed, ignored, 10)) chosen = tx;
      }
      if (chosen === null) {
        // otherwise find the nearest safe spot; stay put if already safe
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
      targetX = Math.max(20, Math.min(W - 20, chosen + noise));
    }
    // move at limited speed
    const maxMove = skill.speed * dt;
    const diff = targetX - g.ship.targetX;
    g.setTarget(g.ship.targetX + Math.sign(diff) * Math.min(Math.abs(diff), maxMove));
    if (opts.trace) { trace.push({ t: +g.time.toFixed(2), sx: +g.ship.x.toFixed(0), tx: +targetX.toFixed(0), spark: g.spark.x, score: g.score, d: g.digits.map(d => `${d.ch}@${d.x.toFixed(0)},${(d.y).toFixed(0)}${ignored.has(d)?'!':''}`).join(' ') }); if (trace.length > 120) trace.shift(); }
    g.update(dt);
    for (const e of g.drain()) { if (e.type === 'near') stats.near++; }
    steps++;
    if (steps > 60 * 3600) break;
  }
  return { trace, score: g.score, time: g.time, died: g.state === 'dead', sparks: g.sparks, hot: g.hotSparks, near: g.nears, chain: g.maxChain };
}

if (process.argv[1] && process.argv[1].endsWith('bot.mjs')) {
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
