// Exploit bots (0.6). Each one "plays" without any skill and the ball is made unkillable so it can keep going for as
// long as it likes; the question is whether the score (or any unlock feat) can be farmed that way.
//   mash   - taps on every frame (as fast as a thumb on a screen could dream of)
//   fast   - taps every 0.1 s
//   climb  - taps every 0.25 s: the ball hops up the shaft, away from everything
//   hover  - taps with perfect timing to stay at one height, bouncing between the walls forever
//   drift  - taps every 0.45 s (still rises)
//   sink   - taps every 0.65 s: sinks slowly, the nearest thing to honest play
//   charge - holds for a full-power jump every 0.45 s (0.7): climbs fast, but climbing pays nothing
import { Game, T } from '../js/game.js';

export const MODES = {
  mash: () => (f) => true,
  fast: () => (f) => f % 6 === 0,
  climb: () => (f) => f % 15 === 0,
  hover: () => { let anchor = null; return (f, g) => { anchor ??= g.ball.y; return g.ball.vy > 0 && g.ball.y > anchor - 4; }; },
  drift: () => (f) => f % 27 === 0,
  charge: () => (f) => f % 27 === 0 ? 1 : false,
  sink: () => (f) => f % 39 === 0,        // taps every 0.65 s: sinks slowly, bouncing wall to wall the whole way
};
export function spamRun(mode, { seconds = 120, seed = 4242 } = {}) {
  const g = new Game({ H: 780, seed, best: 0 });
  g.hit = () => { g.inv = T.inv; };     // unkillable: give the exploit every chance
  const want = MODES[mode]();
  let deepest = 0, hits = 0;
  const feats = () => ({ score: g.score, perfects: g.perfects, tier: g.tier, cracks: g.cracks, combo: g.bestCombo, streak: g.bestPerfectStreak, clean: g.bestClean, full: g.fullLevels, two: g.twoLevels, bits: g.bits });
  for (let f = 0; f < seconds * 60; f++) {
    const w = want(f, g); if (w) g.tap(w === true ? 0 : w);
    g.update(1 / 60); g.drain();
    deepest = Math.max(deepest, g.ball.y);
  }
  return { mode, ...feats(), deepest: Math.round(deepest), y: Math.round(g.ball.y), seconds };
}
if (process.argv[1] && process.argv[1].endsWith('spam.mjs')) for (const m of Object.keys(MODES)) console.log(JSON.stringify(spamRun(m, { seconds: +(process.argv[2] ?? 120) })));
