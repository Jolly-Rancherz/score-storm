// Survivability proof (0.7): a ghost run with the BIGGEST ball (3 shells) is played by a perfect-play bot (no reaction
// delay, no mistakes, 2 s look-ahead, many plans). Hits never kill the ghost; every touch of a hazard is counted.
// Every layout must be passable, so the count has to stay zero all the way past score 1000 and at extreme levels.
import { Game, T, tierStart, tierOf } from '../js/game.js';
import { PerfectBot } from '../tools/perfectbot.mjs';

export function ghost({ seed, startTier = 1, minScore = 0, maxTime = 600, beam, horizon }) {
  const g = new Game({ H: 780, seed, best: 0 });
  if (startTier > 1) g.addScore(tierStart(startTier));
  g.ball.shells = T.maxShells;
  let hits = 0, first = null;
  g.hit = (hz) => { g.inv = T.inv; hits++; first = first ?? { y: g.ball.y, t: g.time, tier: g.tier, kind: hz.kind }; };
  const bot = new PerfectBot({ beam, horizon });
  const dt = 1 / 60;
  while (g.time < maxTime && (g.score - tierStart(startTier) < minScore)) {
    g.ball.shells = T.maxShells; g.slowT = 0; g.timeScale = 1;   // the PERFECT slow-motion scales every motion alike, so it cannot change what is passable; the planner assumes real time
    const a = bot.next(g); if (a) g.tap(a.c);
    g.update(dt); g.drain();
  }
  return { hits, first, score: g.score, tier: g.tier, time: g.time, noPath: bot.dead };
}

if (process.argv[1] && process.argv[1].endsWith('solvable.mjs')) {
  const n = +(process.argv[2] ?? 3);
  let bad = 0;
  for (let i = 0; i < n; i++) {
    const r = ghost({ seed: 101 + i * 977, minScore: 1000, botSeed: i + 1 });
    console.log(`seed ${101 + i * 977}: reached ${r.score} (level ${r.tier}) in ${r.time.toFixed(0)}s, unavoidable hits ${r.hits}`, r.first ? JSON.stringify(r.first) : '');
    if (r.hits || r.score < 1000) bad++;
  }
  for (const tier of [20, 40, 100]) for (let i = 0; i < 2; i++) {
    const r = ghost({ seed: 7 + i * 31, startTier: tier, minScore: 60 * 8, botSeed: i + 1 });
    console.log(`level ${tier} (seed ${7 + i * 31}): ${r.time.toFixed(0)}s, hits ${r.hits}`, r.first ? JSON.stringify(r.first) : '');
    if (r.hits) bad++;
  }
  console.log(bad ? `FAIL: ${bad} runs hit a hazard` : 'ALL SOLVABLE');
  process.exit(bad ? 1 : 0);
}
