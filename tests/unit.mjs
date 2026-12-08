// Pure-logic tests (no browser). Usage: node tests/unit.mjs
import { Game, tierOf, tierStart, tierParams, GRADES, T, XL, XR, resultMessage, MILESTONES } from '../js/game.js';
import { Store, dateKey, seedFromKey } from '../js/storage.js';
import { BADGES, newlyUnlocked, nextBadge } from '../js/achievements.js';
import { playRun } from '../tools/bot.mjs';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

// ---- tiers ----------------------------------------------------------------------------------
const starts = [[0, 1], [9, 1], [10, 2], [24, 2], [25, 3], [49, 3], [50, 4], [90, 5], [140, 6], [199, 6], [200, 7], [299, 7], [300, 8], [400, 9], [1000, 15]];
for (const [s, t] of starts) ok(tierOf(s) === t, `tierOf(${s}) = ${t}, got ${tierOf(s)}`);
for (let t = 1; t < 40; t++) ok(tierOf(tierStart(t)) === t && tierStart(t + 1) > tierStart(t), `tierStart(${t}) round-trips`);
let prev = tierParams(1);
for (let t = 2; t <= 60; t++) {
  const p = tierParams(t);
  ok(p.lane <= prev.lane && p.speed >= prev.speed && p.every <= prev.every, `tier ${t} never gets easier`);
  ok(p.lane >= 60 && p.speed <= 540 && p.every >= 0.6, `tier ${t} keeps humanly possible limits`);
  prev = p;
}
ok(tierParams(2).lane < tierParams(1).lane && tierParams(7).lane < tierParams(6).lane, 'the gap shrinks at every early level');
ok(tierStart(3) < 50 && tierStart(7) <= 200, 'levels come faster than 0.2 (which started at 20, 50, 100, 200, 350, 500)');

// ---- fairness by construction -------------------------------------------------------------------
{
  let bad = 0, n = 0;
  for (let seed = 1; seed <= 100; seed++) {
    for (const score of [0, 12, 30, 60, 100, 160, 250, 400, 900, 3000]) {
      const g = new Game({ H: 780, seed });
      g.score = score; g.tier = tierOf(score); g.rowN = 5;
      let last = g.ship.x;
      for (let k = 0; k < 6; k++) {
        const row = g.spawnRow(g.params.every); n++;
        // when it reaches the orb the gap is exactly the lane, whatever it did on the way
        row.y = g.shipY; g.place(row);
        if (Math.abs(row.w - row.lane) > 1e-6 || Math.abs(row.c - row.baseC) > 1e-6) bad++;
        if (row.lane < g.params.lane - 1e-6) bad++;
        if (Math.abs(row.baseC - last) > g.params.shift + 1e-6 && k > 0) bad++;
        last = row.baseC;
      }
    }
  }
  ok(bad === 0, `every gate is exactly its lane wide at the orb and never asks for an impossible move (${n} gates, ${bad} bad)`);
}
{ // the first 3 seconds are safe and the first two gaps are extra wide
  const g = new Game({ H: 780, seed: 99 });
  for (let i = 0; i < 35; i++) g.step(1 / 60);
  ok(g.rows[0] && g.rows[0].lane >= tierParams(1).lane + 35, 'first gap is extra wide');
  let firstPass = 0;
  for (let t = 0; t < 8 && g.state === 'play'; t += 1 / 60) { const r0 = g.rows.find((m) => !m.passed); if (r0) g.setTarget(r0.baseC); g.update(1 / 60); for (const e of g.drain()) if (e.type === 'pass' && !firstPass) firstPass = g.time; }
  ok(firstPass >= 3.0, `nothing reaches the orb in the first 3 s (first gate cleared at ${firstPass.toFixed(2)})`);
}

// ---- grazes, grades, multiplier ------------------------------------------------------------------
function graze(clear, setup) {
  const g = new Game({ H: 780, seed: 7 });
  g.nextRowAt = 1e9;
  g.ship.x = g.ship.targetX = 180;
  if (setup) setup(g);
  // a gate whose left edge sits `clear` units from the orb's hit circle on the right-hand side
  const width = 100, half = width / 2;
  g.debugRow(180 + (half - T.r - clear), width, g.shipY + 120);   // centre shifted so the right edge is `clear` away
  const ev = [];
  for (let i = 0; i < 300 && g.state === 'play'; i++) { g.update(1 / 60); ev.push(...g.drain()); }
  return { g, ev };
}
{
  const p = graze(3), c = graze(11), gr = graze(22), far = graze(40);
  ok(p.ev.some((e) => e.type === 'graze' && e.grade === 'perfect' && e.pts === 5), 'a 3-unit pass is a PERFECT worth 5');
  ok(c.ev.some((e) => e.type === 'graze' && e.grade === 'close' && e.pts === 3), 'an 11-unit pass is CLOSE worth 3');
  ok(gr.ev.some((e) => e.type === 'graze' && e.grade === 'graze' && e.pts === 1), 'a 22-unit pass is a GRAZE worth 1');
  ok(!far.ev.some((e) => e.type === 'graze'), 'a wide pass scores nothing from grazing');
  ok(p.g.score > c.g.score && c.g.score > gr.g.score && gr.g.score >= far.g.score, 'tighter always pays more');
  ok(p.g.streak === 2 && c.g.streak === 1, 'perfect adds 2 to the streak, a normal graze adds 1');
  ok(far.g.score === 1 && far.ev.some((e) => e.type === 'pass'), 'passing a gate is worth 1');
  const hi = graze(3, (g) => { g.streak = 6; });
  ok(hi.ev.some((e) => e.type === 'graze' && e.mult === 4 && e.pts === 20), 'multiplier ×4 makes a perfect worth 20');
  const drop = graze(40, (g) => { g.streak = 6; });
  ok(drop.g.streak === 3 && drop.ev.some((e) => e.type === 'pass' && e.dropped), 'a gate with no graze drops the streak (and says so)');
  ok(Math.max(...GRADES.map((q) => q.c)) <= 28, 'graze bands stay close to the orb');
  const g = new Game({ seed: 3 }); g.streak = 99; ok(g.mult <= 8, 'the multiplier is capped at ×8');
}
{ // a hit is a hit, and the killing edge is recorded for the freeze frame
  const g = new Game({ H: 780, seed: 5 }); g.nextRowAt = 1e9; g.ship.x = g.ship.targetX = 180;
  g.debugRow(380, 120, g.shipY + 100);   // gap far to the right: the orb is inside the left wall
  for (let i = 0; i < 200 && g.state === 'play'; i++) g.update(1 / 60);
  const ev = g.drain();
  ok(g.state === 'dead' && ev.some((e) => e.type === 'death') && g.result.killer && g.result.killer.side === -1, 'touching a wall ends the run and records which edge');
}
{ // swaying and closing walls really settle before they reach the orb
  const g = new Game({ H: 780, seed: 8 }); g.tier = 6; g.score = 140;
  const row = g.spawnRow(1); row.sway = true; row.amp = 40; row.pinch = 30; row.y = g.shipY + 400; g.place(row);
  const far = [row.c, row.w]; row.y = g.shipY + T.settle - 1; g.place(row);
  ok(Math.abs(row.w - row.lane) < 1e-6 && Math.abs(row.c - row.baseC) < 1e-6 && (Math.abs(far[0] - row.baseC) > 0.5 || far[1] > row.lane), 'sway and closing are visible far away and frozen near the orb');
}

// ---- messages and milestones ----------------------------------------------------------------
ok(resultMessage({ newBest: false, prevBest: 20, score: 17, tier: 2 }).lines[0] === '3 more for a new best', 'result says how far from the best');
ok(/Level 2 · 8 more for Level 3/.test(resultMessage({ newBest: false, prevBest: 20, score: 17, tier: 2 }).lines[1]), 'result says how far from the next level');
ok(resultMessage({ newBest: false, prevBest: 20, score: 17, tier: 2 }).tone === 'close', 'a near miss is "so close"');
ok(resultMessage({ newBest: true, prevBest: 40, score: 56, tier: 3 }).head === 'NEW BEST!', 'new best headline');
ok(MILESTONES.slice(0, 4).join() === '10,25,50,100', 'milestones start 10, 25, 50, 100');

// ---- determinism (the daily run) ------------------------------------------------------------
{
  const sig = (seed) => { const g = new Game({ H: 780, seed }); for (let i = 0; i < 400; i++) { g.setTarget(180 + 100 * Math.sin(i / 40)); g.update(1 / 60); g.drain(); if (g.state !== 'play') break; } return JSON.stringify([g.time.toFixed(3), g.rows.map((m) => [m.baseC.toFixed(2), m.lane, m.sway])]); };
  ok(sig(seedFromKey('2026-12-07')) === sig(seedFromKey('2026-12-07')), 'same seed, same layout');
  ok(sig(1) !== sig(2), 'different seeds differ');
}

// ---- storage: the 0.1 -> 0.2 migration ----------------------------------------------------------
{
  const st = mem();
  st.setItem('scorestorm.v1', JSON.stringify({ v: 1, best: 42, runs: 23, settings: { palette: 'contrast', gameSpeed: 0.8 }, stats: { sparks: 480, hot: 12, near: 31, time: 1830, bestChain: 9, bestTime: 112, totalScore: 640 }, badges: { first: 1, s10: 1, chain5: 1 }, daily: { key: '2026-12-01', best: 30 }, dailyRuns: 2, lastPlayed: 5, recent: [{ s: 3, d: false, t: 0 }] }));
  const s = new Store(st);
  ok(s.best === 0 && s.dailyBest('2026-12-01') === 0 && s.data.recent.length === 0, 'gameplay bests restart on the new scale');
  ok(s.data.legacyBest === 42, 'old best is kept as legacyBest');
  ok(s.runs === 23 && s.data.dailyRuns === 2, 'run counts are kept');
  ok(s.data.stats.time === 1830 && s.data.stats.sparks === 480 && s.data.stats.bestTime === 112, 'lifetime stats are kept');
  ok(s.data.badges.first === 1 && s.data.badges.s10 === 1 && s.data.badges.chain5 === 1, 'unlocked badges are kept');
  ok(s.settings.palette === 'contrast' && s.settings.gameSpeed === 0.8, 'settings are kept');
  ok(s.data.v === 3 && s.data.stats.grazes === 0, 'data is now version 3 with the new stats');
  const s2 = new Store(st);
  ok(s2.data.legacyBest === 42 && s2.best === 0 && s2.data.v === 3, 'a second load does not migrate again or lose the legacy best');
  const r = s2.recordRun({ score: 24, time: 20, grazes: 5, perfects: 1, streak: 3, tier: 2, waves: 14, daily: false, key: dateKey() });
  ok(s2.best === 24 && r.newBest && r.badges.includes('s10') === false, 'first new-scale run sets the new best (s10 was already unlocked)');
  ok(r.badges.includes('s25') === false && r.badges.includes('perfect1'), 'badges unlock from the new stats');
  ok(s2.data.stats.bestTier === 2 && s2.data.stats.bestMult === 3 && s2.data.stats.grazes === 5, 'new lifetime stats accumulate');
  const fresh = new Store(mem()); ok(fresh.best === 0 && fresh.data.legacyBest === 0 && fresh.data.v === 3, 'a brand new player starts clean');
}

// ---- storage: the 0.2 -> 0.3 migration ----------------------------------------------------------
{
  const st = mem();
  st.setItem('scorestorm.v1', JSON.stringify({ v: 2, best: 31, legacyBest: 42, runs: 40, settings: { palette: 'colorblind' }, stats: { sparks: 480, grazes: 55, perfects: 9, bestMult: 6, bestTier: 4, time: 2400, bestTime: 80, totalScore: 900 }, badges: { first: 1, s10: 1, s25: 1, mult4: 1 }, daily: { key: '2026-12-06', best: 20 }, dailyRuns: 3, lastPlayed: 5, recent: [{ s: 3, d: false, t: 0 }] }));
  const s = new Store(st);
  ok(s.best === 0 && s.dailyBest('2026-12-06') === 0 && s.data.recent.length === 0 && s.data.v === 3, '0.2 bests restart on the new game');
  ok(s.data.legacyBest === 42, 'the highest earlier best is kept for the stats page');
  ok(s.runs === 40 && s.data.stats.grazes === 55 && s.data.stats.bestMult === 6 && s.data.badges.mult4 === 1 && s.settings.palette === 'colorblind', 'runs, stats, badges and settings are all kept');
}

// ---- badges ----------------------------------------------------------------------------------
ok(new Set(BADGES.map((b) => b.id)).size === BADGES.length, 'badge ids are unique');
{
  const d = { badges: {}, runs: 1, dailyRuns: 0, stats: { perfects: 0 } };
  const ids = newlyUnlocked(d, { score: 27, tier: 2, grazes: 3, perfects: 0, streak: 2, newBest: true, prevBest: 0, daily: false });
  ok(ids.includes('first') && ids.includes('s10') && ids.includes('s25') && !ids.includes('s50') && !ids.includes('beat'), 'score badges unlock by score');
  const nb = nextBadge({ badges: { s50: 1 } }, 27);
  ok(nb && nb.left > 0, 'next badge reports how far away it is');
}

// ---- difficulty, measured with human-like bots (the point of this whole rework) ---------------------
{
  const run = (skill, n = 60) => Array.from({ length: n }, (_, i) => playRun({ skill, botSeed: i + 1, seed: 500 + i * 17, maxTime: 90 }));
  const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const nov = run('novice'), avg = run('average'), skl = run('skilled');
  ok(nov.every((r) => r.time >= 3), 'nobody ever dies in the first 3 seconds');
  ok(med(nov.map((r) => r.time)) >= 5 && med(nov.map((r) => r.time)) <= 20, `novice runs are short (median ${med(nov.map((r) => r.time)).toFixed(1)} s)`);
  ok(med(avg.map((r) => r.time)) >= 8 && med(avg.map((r) => r.time)) <= 40, `average runs are 10-40 s (median ${med(avg.map((r) => r.time)).toFixed(1)} s)`);
  ok(med(skl.map((r) => r.score)) >= 10 * Math.max(1, med(nov.map((r) => r.score))), `skilled scores at least 10x novice (${med(skl.map((r) => r.score))} vs ${med(nov.map((r) => r.score))})`);
  ok(med(nov.map((r) => r.score)) >= 8 && med(nov.map((r) => r.score)) <= 25, 'a novice reaches 10-20 points');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
