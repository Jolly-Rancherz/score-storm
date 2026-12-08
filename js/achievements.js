// Local badges. Nothing here can be missed or lost by staying away: every badge is a one-time
// milestone, there are no streaks, and nothing expires.
export const BADGES = [
  { id: 'first',  name: 'First spark',     hint: 'Collect your first spark',          test: (d, r) => r.score >= 1 },
  { id: 's10',    name: 'Warming up',      hint: 'Reach a score of 10',               test: (d, r) => r.score >= 10 },
  { id: 's25',    name: 'On a roll',       hint: 'Reach a score of 25',               test: (d, r) => r.score >= 25 },
  { id: 's50',    name: 'Storm chaser',    hint: 'Reach a score of 50',               test: (d, r) => r.score >= 50 },
  { id: 's100',   name: 'Centurion',       hint: 'Survive 99 → 100',                  test: (d, r) => r.score >= 100 },
  { id: 's250',   name: 'Stormproof',      hint: 'Reach a score of 250',              test: (d, r) => r.score >= 250 },
  { id: 's500',   name: 'Eye of the storm', hint: 'Reach a score of 500',             test: (d, r) => r.score >= 500 },
  { id: 's1000',  name: 'Four digits',     hint: 'Survive 999 → 1000',                test: (d, r) => r.score >= 1000 },
  { id: 'chain5', name: 'Chain ×5',        hint: 'Chain 5 sparks in a row',           test: (d, r) => r.chain >= 5 },
  { id: 'chain10', name: 'Chain ×10',      hint: 'Chain 10 sparks in a row',          test: (d, r) => r.chain >= 10 },
  { id: 'hot1',   name: 'Risk taker',      hint: 'Grab a risky spark',                test: (d, r) => r.hot >= 1 },
  { id: 'hot25',  name: 'Daredevil',       hint: 'Grab 25 risky sparks in total',     test: (d, r) => d.stats.hot >= 25 },
  { id: 'near3',  name: 'Hair’s breadth',  hint: '3 near misses in one run',          test: (d, r) => r.near >= 3 },
  { id: 'beat',   name: 'Personal best',   hint: 'Beat your best (once it is 10+)',   test: (d, r) => r.newBest && r.prevBest >= 10 },
  { id: 'runs10', name: 'Regular',         hint: 'Play 10 runs',                      test: (d, r) => d.runs >= 10 },
  { id: 'runs100', name: 'Storm season',   hint: 'Play 100 runs',                     test: (d, r) => d.runs >= 100 },
  { id: 'daily1', name: 'Daily storm',     hint: 'Finish a daily run',                test: (d, r) => r.daily },
  { id: 'daily10', name: 'Daily regular',  hint: 'Finish 10 daily runs (any days)',   test: (d, r) => d.dailyRuns >= 10 },
];

/** Returns the ids that this run newly unlocked (and the caller stores them). */
export function newlyUnlocked(data, run) {
  return BADGES.filter((b) => !data.badges[b.id] && b.test(data, run)).map((b) => b.id);
}
export function badgeById(id) { return BADGES.find((b) => b.id === id); }
