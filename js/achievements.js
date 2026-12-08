// Local badges. Nothing here can be missed or lost by staying away: every badge is a one-time milestone,
// there are no streaks, and nothing expires. `goal` (a score) lets the game say how far the next badge is.
import { tierStart } from './game.js';

const score = (id, n, name) => ({ id, name, hint: `Reach a score of ${n}`, goal: n, test: (d, r) => r.score >= n });
const level = (id, n, name) => ({ id, name, hint: `Reach Level ${n}`, goal: tierStart(n), test: (d, r) => r.tier >= n });
export const BADGES = [
  { id: 'first', name: 'Close call', hint: 'Bounce right next to a spike (CLOSE or PERFECT)', test: (d, r) => r.grazes >= 1 },
  { id: 'shell1', name: 'Shelled up', hint: 'Grab a glow bit and grow a shell', test: (d, r) => (r.shells ?? 0) >= 1 },
  { id: 'crack1', name: 'Saved by the shell', hint: 'Hit a spike and keep going', test: (d, r) => (r.cracks ?? 0) >= 1 },
  { id: 'shell3', name: 'Triple shell', hint: 'Carry 3 shells at once', test: (d, r) => (r.maxShells ?? 0) >= 3 },
  score('s10', 10, 'Warming up'),
  score('s25', 25, 'On a roll'),
  score('s50', 50, 'Storm chaser'),
  score('s100', 100, 'Centurion'),
  score('s250', 250, 'Stormproof'),
  score('s500', 500, 'Eye of the storm'),
  score('s1000', 1000, 'Four digits'),
  level('lv3', 3, 'Level 3'),
  level('lv5', 5, 'Level 5'),
  level('lv7', 7, 'Level 7'),
  { id: 'perfect1', name: 'Razor’s edge', hint: 'Land a PERFECT bounce', test: (d, r) => r.perfects >= 1 },
  { id: 'perfect10', name: 'Steady hands', hint: '10 PERFECT bounces in total', test: (d) => d.stats.perfects >= 10 },
  { id: 'mult4', name: '×4 multiplier', hint: 'Build a ×4 multiplier', test: (d, r) => r.streak >= 4 },
  { id: 'mult8', name: 'Max multiplier', hint: 'Build the top ×5 multiplier', test: (d, r) => r.streak >= 5 },
  { id: 'bits50', name: 'Glow collector', hint: 'Collect 50 glow bits in total', test: (d) => (d.stats.bits ?? 0) >= 50 },
  { id: 'beat', name: 'Personal best', hint: 'Beat your best (once it is 10+)', test: (d, r) => r.newBest && r.prevBest >= 10 },
  { id: 'runs10', name: 'Regular', hint: 'Play 10 runs', test: (d) => d.runs >= 10 },
  { id: 'runs100', name: 'Storm season', hint: 'Play 100 runs', test: (d) => d.runs >= 100 },
  { id: 'daily1', name: 'Daily storm', hint: 'Finish a daily run', test: (d, r) => r.daily },
  { id: 'daily10', name: 'Daily regular', hint: 'Finish 10 daily runs (any days)', test: (d) => d.dailyRuns >= 10 },
];

/** Returns the ids that this run newly unlocked (and the caller stores them). */
export function newlyUnlocked(data, run) {
  return BADGES.filter((b) => !data.badges[b.id] && b.test(data, run)).map((b) => b.id);
}
export function badgeById(id) { return BADGES.find((b) => b.id === id); }
/** The nearest locked score or level badge above a score, e.g. { badge, left: 38 }. */
export function nextBadge(data, score) {
  let best = null;
  for (const b of BADGES) {
    if (!b.goal || data.badges[b.id] || b.goal <= score) continue;
    if (!best || b.goal < best.badge.goal) best = { badge: b, left: b.goal - score };
  }
  return best;
}
