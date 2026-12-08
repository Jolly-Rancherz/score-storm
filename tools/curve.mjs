// Difficulty curve report (0.7): what each level asks of the player, and how often bots die in it.
//   node tools/curve.mjs [runsPerSkill=60] [maxSeconds=150]
// Per level: ball speed, fall speed, spike-free gap, spike length, spike chance (the ramp the generator uses at the
// START of that level), then for the bots: how many reached it, and the share of those that died there.
import { Game, tierStart, tierParams } from '../js/game.js';
import { Bot, SKILLS } from './bot.mjs';

export function levelStats(skill, n, maxT, tiers = 10) {
  const reached = Array(tiers + 2).fill(0), died = Array(tiers + 2).fill(0), secs = Array(tiers + 2).fill(0), shells = Array(tiers + 2).fill(0);
  for (let i = 0; i < n; i++) {
    const bot = new Bot(skill, i + 1), g = new Game({ H: 780, seed: 1000 + i * 31, best: 0 });
    const seen = new Set();
    while (g.state === 'play' && g.time < maxT) {
      const a = bot.next(g, 1 / 60); if (a) g.tap(a.c);
      const t0 = g.tier; g.update(1 / 60); g.drain();
      if (t0 <= tiers) { if (!seen.has(t0)) { seen.add(t0); reached[t0]++; } secs[t0] += 1 / 60; shells[t0] += g.ball.shells / 60; }
    }
    if (g.state === 'dead' && g.tier <= tiers) died[g.tier]++;
    if (g.tier <= tiers && !seen.has(g.tier)) { seen.add(g.tier); reached[g.tier]++; }
  }
  return { reached, died, secs, shells };
}

if (process.argv[1] && process.argv[1].endsWith('curve.mjs')) {
  const n = +(process.argv[2] ?? 60), maxT = +(process.argv[3] ?? 150);
  console.log('level | starts at | vx  vt  gmin smin pSpike blockP moveP');
  for (let t = 1; t <= 8; t++) { const p = tierParams(t); console.log(`${String(t).padStart(5)} | ${String(tierStart(t)).padStart(9)} | ${p.vx.toFixed(0)} ${p.vt.toFixed(0)} ${p.gmin.toFixed(0).padStart(4)} ${p.smin.toFixed(0).padStart(4)} ${p.pSpike.toFixed(2).padStart(6)} ${p.blockP.toFixed(2).padStart(6)} ${p.moveP.toFixed(2).padStart(5)}`); }
  for (const skill of ['casual', 'average', 'skilled']) {
    const r = levelStats(skill, n, maxT);
    console.log(`\n${skill} (${n} runs, ${maxT}s cap)  level: reached% | died-in-level% | secs in level (avg of those reaching) | avg shells`);
    let line = '';
    for (let t = 1; t <= 8; t++) line += `L${t}: ${(100 * r.reached[t] / n).toFixed(0)}% | ${r.reached[t] ? (100 * r.died[t] / r.reached[t]).toFixed(0) : '-'}% | ${r.reached[t] ? (r.secs[t] / r.reached[t]).toFixed(1) : '-'}s | ${r.reached[t] ? (r.shells[t] / Math.max(.01, r.secs[t])).toFixed(1) : '-'}\n`;
    console.log(line);
  }
}
