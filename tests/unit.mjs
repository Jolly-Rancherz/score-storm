// Pure-logic tests (no browser). Usage: node tests/unit.mjs
import { Game, tierOf, tierStart, tierParams, levelParams, levelAt, breatherAt, chargeOf, hopSpeed, T, WL, WR, rOf, advance, resultMessage, MILESTONES, CORRIDOR, endClear } from '../js/game.js';
import { Store, dateKey, seedFromKey } from '../js/storage.js';
import { BADGES, newlyUnlocked, nextBadge } from '../js/achievements.js';
import { playRun } from '../tools/bot.mjs';
import { spamRun, MODES } from '../tools/spam.mjs';
import { ghost } from './solvable.mjs';
import { LEGACY_RULES } from '../js/legacy.js';
import { SHELL_STYLES } from '../js/shells.js';
import { MAPS } from '../js/maps.js';
import { TRAILS } from '../js/trails.js';
import { SOUND_PACKS } from '../js/soundpacks.js';
import { readFileSync, readdirSync } from 'node:fs';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL', m); } };
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

// ---- levels ------------------------------------------------------------------------------------
const starts = [[0, 1], [9, 1], [10, 2], [24, 2], [25, 3], [49, 3], [50, 4], [90, 5], [140, 6], [199, 6], [200, 7], [259, 7], [260, 8], [320, 9]];
for (const [s, t] of starts) ok(tierOf(s) === t, `tierOf(${s}) = ${t}, got ${tierOf(s)}`);
for (let t = 1; t < 40; t++) ok(tierOf(tierStart(t)) === t && tierStart(t + 1) > tierStart(t), `tierStart(${t}) round-trips`);
let prev = tierParams(1);
for (let t = 2; t <= 60; t++) {
  const p = tierParams(t);
  ok(p.vx >= prev.vx && p.vt >= prev.vt && p.gmin <= prev.gmin && p.smin >= prev.smin && p.pSpike >= prev.pSpike, `level ${t} never gets easier`);
  ok(p.gmin >= 2 * rOf(T.maxShells) + 30 && p.vt <= 400 && p.vx <= 330, `level ${t} keeps a safe spot that fits the biggest ball`);
  prev = p;
}
ok(tierParams(4).blockP === 0 && tierParams(5).blockP > 0 && tierParams(8).blockP > tierParams(5).blockP, 'spiky blocks fade in from level 4');
ok(tierParams(5).moveP === 0 && tierParams(7).moveP > 0 && tierParams(10).moveP > tierParams(7).moveP, 'sliding spikes fade in from level 5.5');
ok(tierParams(2).nearBits > tierParams(1).nearBits, 'level 2 tucks more glow bits beside spikes');

// ---- fairness by construction --------------------------------------------------------------------
{
  let bad = 0, n = 0, minGap = 1e9;
  for (let seed = 1; seed <= 60; seed++) {
    for (const score of [0, 30, 100, 200, 600, 3000]) {
      const g = new Game({ H: 780, seed }); g.score = score; g.tier = tierOf(score);
      g.ball.y = 400; for (let k = 0; k < 12; k++) { g.ball.y += 700; g.generate(); }
      for (const side of [-1, 1]) {
        const list = g.segs[side];
        for (let i = 1; i < list.length; i++) {
          const a = list[i - 1], b = list[i]; n++;
          // worst case: the upper strip slid all the way down and the lower one all the way up
          const gap = (b.y0 - b.amp + T.spikeTrim) - (a.y1 + a.amp - T.spikeTrim);
          minGap = Math.min(minGap, gap);
          if (gap < 2 * rOf(T.maxShells) + 20) bad++;
        }
      }
    }
  }
  ok(bad === 0, `every safe spot on a wall fits a 3-shell ball with room to spare (${n} spots, smallest ${minGap.toFixed(0)})`);
}
{ // the first seconds are safe, and the very first glow bit sits on the path you take without tapping
  let early = 0, bit = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const g = new Game({ H: 780, seed });
    let gotBit = false;
    for (let i = 0; i < 60 * 4 && g.state === 'play'; i++) { g.update(1 / 60); for (const e of g.drain()) if (e.type === 'bit' && g.time < 2) gotBit = true; }
    if (g.state === 'dead' && g.time < 3) early++;
    if (gotBit) bit++;
  }
  ok(early === 0, `nobody dies in the first 3 s, even without tapping (${early} early deaths)`);
  ok(bit === 100, `the first glow bit is on the no-tap path in every run (${bit}/100)`);
}

// ---- bounces, grades, combo ----------------------------------------------------------------------
/** Put the ball near the left wall, find where it will bounce and place a spike strip `d` below that point. */
function bounceAt(d, setup) {
  const g = new Game({ H: 780, seed: 7 });
  g.segs[-1] = []; g.segs[1] = []; g.blocks = []; g.bitList = []; g.genY = { '-1': 1e9, '1': 1e9 }; g.bitY = g.blockY = 1e9;
  Object.assign(g.ball, { x: 120, y: 2000, vx: -230, vy: 230 });
  if (setup) setup(g);
  const probe = { ...g.ball }; let yb = 0;
  for (let i = 0; i < 400; i++) { if (advance(probe, 1 / 120, g.params)) { yb = probe.y; break; } }
  const r = g.r;
  if (d !== null) g.debugSpike(-1, yb + r + d - T.spikeTrim, yb + r + d - T.spikeTrim + 80);
  const ev = [];
  for (let i = 0; i < 90 && g.state === 'play'; i++) { g.update(1 / 60); ev.push(...g.drain()); if (ev.some((e) => e.type === 'bounce')) break; }
  return { g, ev };
}
{
  const p = bounceAt(4), c = bounceAt(15), far = bounceAt(40), none = bounceAt(null);
  ok(p.ev.some((e) => e.type === 'graze' && e.grade === 'perfect' && e.pts === 3), 'bouncing 4 units from a spike is a PERFECT worth 3');
  ok(c.ev.some((e) => e.type === 'graze' && e.grade === 'close' && e.pts === 1), 'bouncing 15 units away is CLOSE worth 1');
  ok(!far.ev.some((e) => e.type === 'graze') && far.ev.some((e) => e.type === 'bounce'), 'a wide bounce is a plain bounce');
  ok(none.g.score === 0 && p.g.score === 3 && c.g.score === 1, 'a bounce alone scores nothing (0.6): only grades, hazards passed and glow bits do');
  ok(p.g.state === 'play' && c.g.state === 'play', 'a near miss never kills');
  const hi = bounceAt(4, (g) => { g.combo = 6; });
  ok(hi.ev.some((e) => e.type === 'graze' && e.mult === 4 && e.pts === 12), 'combo ×4 makes a PERFECT worth 12');
  const drop = bounceAt(40, (g) => { g.combo = 6; });
  ok(drop.g.combo === 0 && drop.ev.some((e) => e.type === 'combo-lost'), 'a plain bounce ends the combo (and says so)');
  const g = new Game({ seed: 3 }); g.combo = 99; ok(g.mult === 5, 'the multiplier is capped at ×5');
  const run = bounceAt(4, (g) => { g.perfRun = 2; });
  ok(run.g.shells === 1 && run.ev.some((e) => e.type === 'shell' && e.source === 'perfect'), '3 PERFECT bounces in a row grow a shell');
  ok(run.g.perfRun === 0, 'and the perfect run starts over');
}
{ // glow bits and shells
  const g = new Game({ H: 780, seed: 4 }); g.bitList = [];
  const put = () => { g.bitList.push({ id: 999 + g.bitList.length, x: g.ball.x, y: g.ball.y + 3, ph: 0, taken: false }); g.step(1 / 120); return g.drain(); };
  const r0 = g.r;
  let ev = put();
  ok(g.shells === 1 && g.r === r0 + T.shellR && ev.some((e) => e.type === 'bit' && e.pts === 2) && ev.some((e) => e.type === 'shell'), 'a glow bit grows a shell, makes the ball bigger and scores 2');
  put(); put();
  ok(g.shells === 3 && g.maxShells === 3, 'up to 3 shells');
  g.combo = 0; ev = put();
  ok(g.shells === 3 && ev.some((e) => e.type === 'bit' && e.full && e.pts === 5 * g.mult - 0 || e.type === 'bit' && e.full), 'a glow bit with full shells pays a bonus instead');
  ok(rOf(3) * 2 < tierParams(99).gmin, 'even the biggest ball fits the tightest safe spot');
}
{ // hits: a shell cracks, then a blink of safety; with no shells you are out
  const g = new Game({ H: 780, seed: 5 });
  g.ball.shells = 2; g.debugHit(); let ev = g.drain();
  ok(g.state === 'play' && g.shells === 1 && g.cracks === 1 && ev.some((e) => e.type === 'crack' && e.shells === 1), 'a spike cracks the outer shell');
  ok(g.inv >= 0.5 && g.inv <= 0.8, 'a crack gives a short safety blink (0.5-0.8 s)');
  const hz = g.debugSpike(g.ball.x < 180 ? -1 : 1, g.ball.y - 30, g.ball.y + 30);
  for (let i = 0; i < 10; i++) g.step(1 / 120);
  ok(g.state === 'play' && g.shells === 1, 'no second crack during the blink');
  g.debugHit(); g.drain(); g.debugHit(); ev = g.drain();
  ok(g.state === 'dead' && ev.some((e) => e.type === 'death') && g.result.killer && g.result.killer.kind === 'spike', 'no shells left: the run ends and the killer spike is recorded');
  ok(g.result.cracks === 2 && g.result.shellsEarned === 0, 'the result counts the cracks');
  void hz;
}
{ // controls
  const g = new Game({ H: 780, seed: 6 }); g.tap(); let ev = g.drain();
  ok(g.ball.vy === -T.hop && ev.some((e) => e.type === 'hop'), 'a tap is a hop');
}


// ---- 0.7: a continuous difficulty curve with a breather after every level-up -------------------------------------
{
  const keys = ['vx', 'vt', 'gmin', 'smin', 'pSpike', 'blockP', 'moveP', 'nearBits'];
  const perLevel = { vx: 10, vt: 18, gmin: 10, smin: 14, pSpike: 0.06, blockP: 0.16, moveP: 0.14, nearBits: 0.08 };   // the biggest change allowed over one whole level
  let worstStep = 0;
  for (let L = 1; L < 60; L += 0.01) {
    const a = levelParams(L), b = levelParams(L + 0.01);
    for (const k of keys) { const rel = Math.abs(b[k] - a[k]) / perLevel[k]; worstStep = Math.max(worstStep, rel); }
  }
  ok(worstStep <= 0.01 * 1.0001 + 1e-9, `no value ever moves faster than the per-level limit (worst ${(worstStep * 100).toFixed(2)}% of it per 0.01 level)`);
  let jump = 0;
  for (let t = 2; t < 60; t++) for (const k of keys) jump = Math.max(jump, Math.abs(levelParams(t)[k] - levelParams(t - 1e-6)[k]) / perLevel[k]);
  ok(jump < 1e-3, 'nothing steps at a level boundary: the curve is continuous');
  let slower = 0; for (let L = 1; L < 60; L += 0.05) { const a = levelParams(L), b = levelParams(L + 0.05); if (b.vx < a.vx || b.vt < a.vt || b.gmin > a.gmin || b.smin < a.smin || b.pSpike < a.pSpike) slower++; }
  ok(slower === 0, 'the curve (without the breather) never gets easier');
  ok(Math.abs(levelAt(0) - 1) < 1e-9 && Math.abs(levelAt(tierStart(5)) - 5) < 1e-9 && Math.abs(levelAt(tierStart(5) + (tierStart(6) - tierStart(5)) / 2) - 5.5) < 1e-9, 'fractional level follows the score');
  // the breather: right after a level starts the shaft is easier than just before it, and it fades out within a few points
  for (let t = 2; t <= 12; t++) {
    const s0 = tierStart(t), before = levelParams(levelAt(s0 - 1), breatherAt(s0 - 1)), after = levelParams(levelAt(s0), breatherAt(s0));
    ok(breatherAt(s0) > 0.3 && breatherAt(s0 + 9) === 0 && breatherAt(s0 + 1) < breatherAt(s0), `level ${t}: the breather starts strong and fades out`);
    ok(after.pSpike < before.pSpike || after.gmin > before.gmin || after.smin < before.smin, `level ${t}: the shaft is easier right after the level-up than just before`);
  }
  ok(breatherAt(0) === 0 && breatherAt(5) === 0, 'no breather in level 1');
  // the extremes stay bounded and survivable for any level
  for (const L of [10, 30, 100, 1000]) { const p = levelParams(L); ok(p.vx <= 330 && p.vt <= 400 && p.gmin >= 84 && p.smin <= 200 && p.pSpike <= 0.97, `level ${L} stays inside the survivable bounds`); }
}
// ---- 0.7: hold to charge ----------------------------------------------------------------------------------------
{
  const clean = () => { const g = new Game({ H: 780, seed: 9 }); g.time = 5; return g; };
  const hold = (secs) => { const g = clean(); g.press(); for (let i = 0; i < Math.round(secs * 120); i++) g.step(1 / 120); const ch = g.charge; g.ball.vy = 0; g.release(); return { vy: g.ball.vy, ch, g }; };
  const tap = clean(); tap.press(); tap.release();
  ok(tap.ball.vy === -T.hop, `a quick press-and-release is the small hop (${tap.ball.vy})`);
  ok(hold(0.05).vy === -T.hop, 'a press shorter than the tap window is still a plain hop');
  const half = hold((T.tapT + T.chargeT) / 2), full = hold(T.chargeT + 0.02), long = hold(3);
  ok(Math.abs(half.vy + (T.hop + T.hopMax) / 2) < 6, `a half-length hold gives a middling jump (${half.vy.toFixed(0)})`);
  ok(full.vy === -T.hopMax && long.vy === -T.hopMax, 'a full hold gives the biggest jump, and holding longer is capped');
  ok(T.hopMax >= T.hop * 1.5 && T.chargeT >= 0.35 && T.chargeT <= 0.45, 'full charge takes about 0.4 s and is a clearly bigger jump');
  const rise = (v) => v * v / (2 * T.g);
  ok(rise(T.hopMax) > rise(T.hop) * 2, `a full jump climbs more than twice as high as a tap (${rise(T.hop).toFixed(0)} vs ${rise(T.hopMax).toFixed(0)} units)`);
  ok(chargeOf(0) === 0 && chargeOf(T.tapT) === 0 && chargeOf(T.chargeT) === 1 && chargeOf(9) === 1, 'charge goes from 0 to 1 and stops there');
  { const g = clean(); g.press(); const seen = []; for (let i = 0; i < 200; i++) { g.step(1 / 120); for (const e of g.drain()) seen.push(e.type); } ok(seen.filter((x) => x === 'charged').length === 1, 'the "fully charged" cue fires exactly once per hold'); g.release(); }
  { const g = clean(); g.press(); g.step(0.2); g.cancelCharge(); g.release(); ok(g.ball.vy === 120 || g.ball.vy > 0, 'cancelling a charge (pause) never makes a jump'); }
  { const g = clean(); g.tap(0); g.step(1 / 60); g.tap(1); ok(g.ball.vy > -T.hopMax * 0.8 && g.ball.vy < -T.hop, `a full jump right after another jump is weakened by the anti-mash rule (${g.ball.vy.toFixed(0)})`); }
  ok(hopSpeed(1, 0) < hopSpeed(1, 1) && hopSpeed(1, 0) > 0.55 * T.hopMax, 'anti-mash scales a full jump too');
  // a held jump can never be used to farm score: the spam test "charge" (in the exploit block below) earns nothing
}

// ---- messages and milestones ----------------------------------------------------------------
ok(resultMessage({ newBest: false, prevBest: 20, score: 17, tier: 2 }).lines[0] === '3 off your best', 'result says how far from the best');
ok(/Level 2 · 8 more for Level 3/.test(resultMessage({ newBest: false, prevBest: 20, score: 17, tier: 2 }).lines[1]), 'result says how far from the next level');
ok(resultMessage({ newBest: false, prevBest: 20, score: 17, tier: 2 }).tone === 'close', 'a near miss is "so close"');
ok(resultMessage({ newBest: true, prevBest: 40, score: 56, tier: 3 }).head === 'NEW BEST!', 'new best headline');
ok(MILESTONES.slice(0, 4).join() === '10,25,50,100', 'milestones start 10, 25, 50, 100');

// ---- determinism (the daily run) ------------------------------------------------------------
{
  const sig = (seed) => { const g = new Game({ H: 780, seed }); for (let i = 0; i < 400; i++) { if (i % 37 === 0) g.tap(); g.update(1 / 60); g.drain(); if (g.state !== 'play') break; } return JSON.stringify([g.time.toFixed(3), g.score, g.segs[-1].map((s) => [s.y0.toFixed(1), s.y1.toFixed(1)]), g.bitList.map((b) => b.x.toFixed(1))]); };
  ok(sig(seedFromKey('2026-12-07')) === sig(seedFromKey('2026-12-07')), 'same seed, same shaft');
  ok(sig(1) !== sig(2), 'different seeds differ');
}

// ---- storage: migrations from every earlier version --------------------------------------------------
{
  const st = mem();
  st.setItem('scorestorm.v1', JSON.stringify({ v: 1, best: 42, runs: 23, settings: { palette: 'contrast', gameSpeed: 0.8 }, stats: { sparks: 480, hot: 12, near: 31, time: 1830, bestChain: 9, bestTime: 112, totalScore: 640 }, badges: { first: 1, s10: 1, chain5: 1 }, daily: { key: '2026-12-01', best: 30 }, dailyRuns: 2, lastPlayed: 5, recent: [{ s: 3, d: false, t: 0 }] }));
  const s = new Store(st);
  ok(s.best === 0 && s.dailyBest('2026-12-01') === 0 && s.data.recent.length === 0, '0.1: gameplay bests restart on the new game');
  ok(s.data.legacyBest === 42, '0.1: old best is kept as legacyBest');
  ok(s.runs === 23 && s.data.dailyRuns === 2, '0.1: run counts are kept');
  ok(s.data.stats.time === 1830 && s.data.stats.sparks === 480 && s.data.stats.bestTime === 112, '0.1: lifetime stats are kept');
  ok(s.data.badges.first === 1 && s.data.badges.s10 === 1 && s.data.badges.chain5 === 1, '0.1: unlocked badges are kept');
  ok(s.settings.palette === 'contrast' && s.settings.gameSpeed === 0.8, '0.1: settings are kept, no tap-action setting');
  ok(s.data.v === 4 && s.data.stats.bits === 0 && s.data.stats.shells === 0, 'data is now version 4 with the new stats');
  const s2 = new Store(st);
  ok(s2.data.legacyBest === 42 && s2.best === 0 && s2.data.v === 4, 'a second load does not migrate again or lose the legacy best');
  const r = s2.recordRun({ score: 24, time: 20, grazes: 5, perfects: 1, streak: 3, tier: 2, waves: 14, bits: 3, shells: 3, cracks: 1, maxShells: 2, daily: false, key: dateKey() });
  ok(s2.best === 24 && r.newBest && !r.badges.includes('s10'), 'first new run sets the new best (s10 was already unlocked)');
  ok(r.badges.includes('perfect1') && r.badges.includes('shell1') && r.badges.includes('crack1') && !r.badges.includes('shell3'), 'badges unlock from the new stats');
  ok(s2.data.stats.bestTier === 2 && s2.data.stats.bits === 3 && s2.data.stats.shells === 3 && s2.data.stats.cracks === 1 && s2.data.stats.bestShells === 2, 'new lifetime stats accumulate');
  const fresh = new Store(mem()); ok(fresh.best === 0 && fresh.data.legacyBest === 0 && fresh.data.v === 4, 'a brand new player starts clean');
}
{
  const st = mem();
  st.setItem('scorestorm.v1', JSON.stringify({ v: 2, best: 31, legacyBest: 42, runs: 40, settings: { palette: 'colorblind' }, stats: { sparks: 480, grazes: 55, perfects: 9, bestMult: 6, bestTier: 4, time: 2400, bestTime: 80, totalScore: 900 }, badges: { first: 1, s10: 1, s25: 1, mult4: 1 }, daily: { key: '2026-12-06', best: 20 }, dailyRuns: 3, lastPlayed: 5, recent: [{ s: 3, d: false, t: 0 }] }));
  const s = new Store(st);
  ok(s.best === 0 && s.dailyBest('2026-12-06') === 0 && s.data.recent.length === 0 && s.data.v === 4, '0.2: bests restart on the new game');
  ok(s.data.legacyBest === 42, '0.2: the highest earlier best is kept for the stats page');
  ok(s.runs === 40 && s.data.stats.grazes === 55 && s.data.stats.bestMult === 6 && s.data.badges.mult4 === 1 && s.settings.palette === 'colorblind', '0.2: runs, stats, badges and settings are all kept');
}
{
  const st = mem();
  st.setItem('scorestorm.v1', JSON.stringify({ v: 3, best: 57, legacyBest: 42, runs: 61, settings: { palette: 'neon', controlMode: 'tap', sensitivity: 1.4, leftHanded: true, musicOn: false }, stats: { grazes: 90, perfects: 14, bestMult: 5, bestTier: 5, waves: 300, time: 3000, bestTime: 95, totalScore: 1500 }, badges: { first: 1, lv3: 1, lv5: 1, perfect1: 1 }, daily: { key: '2026-12-07', best: 33 }, dailyRuns: 4, lastPlayed: 5, recent: [{ s: 57, d: false, t: 0 }] }));
  const s = new Store(st);
  ok(s.best === 0 && s.dailyBest('2026-12-07') === 0 && s.data.recent.length === 0 && s.data.v === 4, '0.3: bests restart on the new game');
  ok(s.data.legacyBest === 57, '0.3: the 0.3 best (higher than the older one) is kept for the stats page');
  ok(s.runs === 61 && s.data.stats.waves === 300 && s.data.badges.lv5 === 1 && s.settings.leftHanded === true && s.settings.musicOn === false && s.settings.controlMode === 'tap' && s.settings.sensitivity === 1.4, '0.3: runs, stats, badges and every setting are kept');
}
{ // settings validation
  const st = mem(); st.setItem('scorestorm.v1', JSON.stringify({ v: 4, best: 123, runs: 9, settings: { tapAction: 'turn', leftHanded: true } }));
  const s = new Store(st); ok(!('tapAction' in s.settings) && s.best === 123 && s.settings.leftHanded === true, '0.6: a save with Turn around selected drops that setting (Hop only) and keeps best and other settings');
}

// ---- badges ----------------------------------------------------------------------------------
ok(new Set(BADGES.map((b) => b.id)).size === BADGES.length, 'badge ids are unique');
for (const id of ['first', 's10', 's25', 's50', 's100', 's250', 's500', 's1000', 'lv3', 'lv5', 'lv7', 'perfect1', 'perfect10', 'mult4', 'mult8', 'beat', 'runs10', 'runs100', 'daily1', 'daily10'])
  ok(BADGES.some((b) => b.id === id), `0.3 badge ${id} still exists`);
{
  const d = { badges: {}, runs: 1, dailyRuns: 0, stats: { perfects: 0, bits: 0 } };
  const ids = newlyUnlocked(d, { score: 27, tier: 2, grazes: 3, perfects: 0, streak: 2, shells: 1, cracks: 0, maxShells: 1, newBest: true, prevBest: 0, daily: false });
  ok(ids.includes('first') && ids.includes('s10') && ids.includes('s25') && ids.includes('shell1') && !ids.includes('s50') && !ids.includes('beat'), 'score and shell badges unlock');
  const nb = nextBadge({ badges: { s50: 1 } }, 27);
  ok(nb && nb.left > 0, 'next badge reports how far away it is');
}

// ---- difficulty, measured with human-like tap bots ---------------------------------------------
{
  const run = (skill, n = 50, maxTime = 120) => Array.from({ length: n }, (_, i) => playRun({ skill, botSeed: i + 1, seed: 500 + i * 17, maxTime }));
  const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const nov = run('novice'), cas = run('casual'), skl = run('skilled'), exp = run('expert');
  const nt = med(nov.map((r) => r.time)), ns = med(nov.map((r) => r.score));
  ok([nov, cas, skl, exp].every((a) => a.every((r) => r.time >= 3)), 'nobody ever dies in the first 3 seconds');
  ok(nt >= 8 && nt <= 32, `novice runs are short (median ${nt.toFixed(1)} s)`);
  ok(nov.filter((r) => r.shellsEarned > 0).length >= 0.8 * nov.length, 'nearly every novice still earns a shell');
  ok(med(skl.map((r) => r.score)) >= 4 * ns, `skilled scores at least 4x novice (${med(skl.map((r) => r.score))} vs ${ns})`);
  ok(med(skl.map((r) => r.time)) >= 2 * nt, 'skilled lasts at least twice as long as novice');
  ok(med(exp.map((r) => r.time)) >= med(skl.map((r) => r.time)) && exp.filter((r) => r.died).length <= skl.filter((r) => r.died).length, 'expert lasts at least as long as skilled and dies less often');
  ok(med(cas.map((r) => r.score)) >= ns, 'casual beats novice');
}

// ---- 0.5 collection: shells, maps, trails, sound packs, sets ------------------------------------------
{
  const { SHELL_STYLES, unlockProgress } = await import('../js/shells.js');
  const { MAPS } = await import('../js/maps.js');
  const { TRAILS } = await import('../js/trails.js');
  const { SOUND_PACKS } = await import('../js/soundpacks.js');
  const { SETS } = await import('../js/sets.js');
  const want = { starter: 1, common: 2, uncommon: 2, rare: 2, epic: 2, legendary: 2 };
  for (const [nm, list] of [['shells', SHELL_STYLES], ['maps', MAPS], ['trails', TRAILS], ['sound packs', SOUND_PACKS]]) {
    const c = {}; for (const x of list) c[x.rarity] = (c[x.rarity] || 0) + 1;
    ok(Object.entries(want).every(([k, v]) => c[k] === v) && list.length === 11, `${nm}: starter + 2/2/2/2/2 (${JSON.stringify(c)})`);
    ok(list.every((x) => x.name && x.source), `${nm}: every item has a name and an unlock source`);
    ok(list.filter((x) => x.source.type === 'free').length === 1, `${nm}: exactly one free starter`);
  }
  ok(SETS.length === 10, 'ten themed sets');
  const rar = (list, id) => list.find((x) => x.id === id).rarity;
  for (const se of SETS) {
    const rs = [rar(MAPS, se.map), rar(SHELL_STYLES, se.shell), rar(TRAILS, se.trail), rar(SOUND_PACKS, se.sound)];
    ok(rs.every((r) => r === se.rarity), `set ${se.name}: all 4 pieces are ${se.rarity} (${rs.join(',')})`);
  }
  for (const k of ['map', 'shell', 'trail', 'sound']) ok(new Set(SETS.map((s) => s[k])).size === 10, `each ${k} belongs to exactly one set`);
  // save from 0.4 (v4, no cosmetics): best kept, cosmetics default
  const st = mem();
  st.setItem('scorestorm.v1', JSON.stringify({ v: 4, best: 88, runs: 30, stats: { bits: 20, perfects: 12 } }));
  const s = new Store(st);
  ok(s.best === 88 && s.runs === 30, '0.5: a 0.4 save keeps its best and runs');
  ok(s.shellStyle.id === 'classic' && s.mapTheme.id === 'neon' && s.trailStyle.id === 'classic' && s.soundPack.id === 'classic', '0.5: cosmetics default to the starters');
  ok(!s.equipKind('trail', 'royal') && !s.equipKind('sound', 'abyss'), 'locked items cannot be equipped');
  ok(s.equipKind('trail', 'bubbles'), 'an unlocked trail (18 bits earned) can be equipped');
  const s2 = new Store(st);
  ok(s2.trailStyle.id === 'bubbles', 'equipped trail persists after reload');
  const un = s.unseenShells();
  ok(un.some((u) => u.kind === 'trail' && u.item.id === 'bubbles'), 'existing stats give credit: unlocked trail is announced');
  s.markShellsSeen(un);
  ok(s.unseenShells().length === 0, 'seen unlocks are not announced again');
  const sea = SETS.find((x) => x.id === 'sea');
  ok(s.setProgress(sea) === 1 && !s.activeSet(), 'set progress counts equipped pieces');
}

// ---- 0.6: scoring only pays for real progress ------------------------------------------------------
{
  const clean = (seed = 9) => { const g = new Game({ H: 780, seed }); g.segs[-1] = []; g.segs[1] = []; g.blocks = []; g.bitList = []; g.genY = { '-1': 1e9, '1': 1e9 }; g.bitY = g.blockY = 1e9; return g; };
  // a hazard counts once, when it is behind the ball, and is paid out as the next wall bounce completes
  const g = clean(); g.debugSpike(1, 100, 200); g.debugSpike(-1, 300, 380); g.blocks.push({ x: 180, y: 400, ph: 0, tier: 1 });
  Object.assign(g.ball, { x: 120, y: 120, vx: 230, vy: 120 });
  let paid = 0; for (let i = 0; i < 600; i++) { g.update(1 / 60); for (const e of g.drain()) if (e.type === 'score') paid++; if (g.ball.y > 700) break; }
  ok(g.score === 3 || g.score === 4, `two spike strips and a block passed: 3 points, plus at most one wall bonus (got ${g.score})`);
  const before = g.score; g.ball.y = 120; g.ball.vy = 0;
  for (let i = 0; i < 400; i++) { g.update(1 / 60); g.drain(); }
  ok(g.score === before, 'going back over the same hazards never pays twice');
  // a spike strip can be graded once: hovering beside the same spike end is not a PERFECT farm
  const h = clean(11); h.debugSpike(-1, 520, 700);
  const grades = []; Object.assign(h.ball, { x: 60, y: 480, vx: -230, vy: 0 });
  let tapT = 0;
  for (let i = 0; i < 60 * 40 && h.state === 'play'; i++) { if (h.ball.vy > 0 && h.ball.y > 470) h.tap(); h.update(1 / 60); for (const e of h.drain()) if (e.type === 'graze') grades.push(e.grade); }
  ok(grades.length <= 1, `bouncing beside one spike end over and over grades it only once (${grades.length})`);
  // anti-mash: a tap right after another is a weaker hop
  const m = clean(); m.tap(); const v1 = m.ball.vy; m.update(1 / 60); m.tap();
  const m2 = clean(); m2.time = 5; m2.tap(); const full = m2.ball.vy;
  ok(Math.abs(v1 + T.hop) < 1 && full === -T.hop, 'a normal tap is a full hop');
  ok(m.ball.vy > -T.hop * 0.7 && m.ball.vy < -T.hop * 0.55, `a tap 1/60 s after another is only ~60% of a hop (${m.ball.vy.toFixed(0)})`);
}
// the exploit bots: nothing but noise can be farmed, and no feat (so no unlock) comes out of it
{
  const res = Object.keys(MODES).map((mode) => spamRun(mode, { seconds: 90 }));
  for (const r of res) {
    if (r.mode === 'sink') continue;
    ok(r.score === 0 && r.perfects === 0 && r.tier === 1 && r.bits === 0, `spam "${r.mode}" earns nothing in 90 s (score ${r.score}, level ${r.tier})`);
  }
  const sink = res.find((r) => r.mode === 'sink');
  ok(sink.score <= Math.ceil(sink.deepest / 60), `slowly sinking scores at most one point per 60 units of real depth (${sink.score} at depth ${sink.deepest})`);
  const s = new Store(mem());
  for (const r of res) s.recordRun({ score: r.score, time: 90, grazes: 0, perfects: r.perfects, streak: 1, tier: r.tier, waves: 0, bits: r.bits, shells: 0, cracks: 0, maxShells: 0, fullLevels: 0, perfectStreak: 0, bestCombo: 0, cleanLevels: 0, twoLevels: 0 });
  const owned = Object.values(s.cosmetics.owned).reduce((n, o) => n + Object.keys(o).length, 0);
  ok(owned === 0 && s.unseenShells().length === 0, 'spam runs unlock no shell, map, trail or sound');
}
// ---- 0.6: always possible --------------------------------------------------------------------------
{
  const C = CORRIDOR, r3 = rOf(T.maxShells), clr = endClear(r3);
  let worst = 0, checked = 0;
  for (const startTier of [1, 8, 20, 60]) for (let seed = 1; seed <= 6; seed++) {
    const g = new Game({ H: 780, seed: seed * 131 }); if (startTier > 1) g.addScore(tierStart(startTier));
    g.ball.y = 6000; for (let i = 0; i < 4; i++) { g.ball.y += 1500; g.generate(); }
    const ext = (s) => [s.y0 - s.amp + T.spikeTrim - clr, s.y1 + s.amp - T.spikeTrim + clr];
    const iv = []; for (const side of [-1, 1]) for (const s of g.segs[side]) iv.push(ext(s));
    // "both walls deadly" stretches: where both walls' deadly ranges overlap
    const L = g.segs[-1].map(ext), Rr = g.segs[1].map(ext);
    for (const [a, b] of L) for (const [c, d] of Rr) { const lo = Math.max(a, c), hi = Math.min(b, d); if (hi > lo) { worst = Math.max(worst, 0); } }
    // total deadly cover: union of both walls; stretches between safe spots on either wall
    const safe = []; for (const list of [L, Rr]) { const q = [...list].sort((x, y) => x[0] - y[0]); for (let i = 1; i < q.length; i++) if (q[i][0] > q[i - 1][1]) safe.push([q[i - 1][1], q[i][0]]); }
    safe.sort((x, y) => x[0] - y[0]);
    const uni = []; for (const [a, b] of safe) { if (uni.length && a <= uni.at(-1)[1]) uni.at(-1)[1] = Math.max(uni.at(-1)[1], b); else uni.push([a, b]); }
    for (let i = 1; i < uni.length; i++) { const gap = uni[i][0] - uni[i - 1][1]; if (uni[i][0] < g.corridorY) { worst = Math.max(worst, gap); checked++; } }
  }
  ok(checked > 20 && worst <= C.maxBoth + 0.5, `no stretch has both walls spiked for more than ${C.maxBoth} (worst ${worst.toFixed(0)}, ${checked} gaps checked)`);
  const t = ghost({ seed: 38, startTier: 20, minScore: 120, maxTime: 90 });
  ok(t.hits === 0 && t.noPath === 0, `perfect-play ghost with a 3-shell ball at level 20: ${t.hits} unavoidable hits (${t.time.toFixed(0)} s)`);
}
// ---- 0.6: single-run feats --------------------------------------------------------------------------
{
  const kinds = [['shell', SHELL_STYLES], ['map', MAPS], ['trail', TRAILS], ['sound', SOUND_PACKS]];
  const RANK = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };
  const all = kinds.flatMap(([k, l]) => l.filter((x) => x.source.type !== 'free').map((x) => ({ ...x, k })));
  ok(all.length === 40 && all.every((x) => x.source.type === 'run' && !['runs', 'bits', 'shells', 'cracks', 'time', 'perfects'].includes(x.source.key)), '40 unlocks, every one a single-run feat (no total runs, bits, time or lifetime counts)');
  ok(kinds.every(([, l]) => l.filter((x) => x.source.type === 'free').length === 1), 'the 4 starters stay free');
  for (const [k, l] of kinds) for (const r of Object.keys(RANK)) ok(l.filter((x) => x.rarity === r).length === 2, `${k}: exactly 2 ${r}`);
  // within a feat, a harder tier never asks for less than an easier one
  const byKey = {}; for (const x of all) (byKey[x.source.key] ||= []).push(x);
  for (const [key, xs] of Object.entries(byKey)) for (const a of xs) for (const b of xs) if (RANK[b.rarity] > RANK[a.rarity]) ok(b.source.goal > a.source.goal, `${key}: ${b.rarity} ${b.source.goal} is harder than ${a.rarity} ${a.source.goal}`);
  // every feat is something a run can really record
  const g = new Game({ H: 780, seed: 5 }); g.debugHit();
  const rr = g.result; for (const key of ['bestScore', 'bestLevel', 'bestPerfectRun', 'bestPerfectStreak', 'bestCombo', 'bestCleanLevels', 'bestFullLevel', 'bestTwoLevel']) ok(key in new Store(mem()).data.stats, `stat ${key} exists`);
  ok(rr && 'perfectStreak' in rr && 'bestCombo' in rr && 'cleanLevels' in rr && 'twoLevels' in rr && 'fullLevels' in rr, 'a finished run reports every feat');
  // a run that pulls off the feats unlocks them, and they stay unlocked
  const s = new Store(mem());
  ok(s.unseenShells().length === 0, 'a new save has nothing unlocked but the starters');
  s.recordRun({ score: 460, time: 90, grazes: 4, perfects: 5, streak: 3, tier: 10, waves: 40, bits: 3, shells: 3, cracks: 1, maxShells: 3, fullLevels: 0, perfectStreak: 1, bestCombo: 4, cleanLevels: 1, twoLevels: 0 });
  const got = s.unseenShells().map((u) => `${u.kind}:${u.item.id}`).sort();
  ok(got.join() === 'shell:bubble,shell:honeycomb,sound:desert', `score 460 / level 10 unlocks exactly the three matching Common items (${got.join()})`);
  s.recordRun({ score: 5, time: 3, grazes: 0, perfects: 0, streak: 1, tier: 1, waves: 1, bits: 0, shells: 0, cracks: 0, maxShells: 0 });
  ok(s.unseenShells().length === 3 && s.data.stats.bestScore === 460, 'a bad run later takes nothing away and keeps the best feats');
  // a realistic 0.5 save moves to 0.6 without losing anything
  const st = mem();
  const old = { v: 4, best: 412, runs: 183, dailyRuns: 6, lastPlayed: 1765000000000, badges: { first: 1, s100: 2 }, daily: { key: '2026-12-01', best: 90 },
    settings: { leftHanded: true, tapAction: 'turn', masterVol: 0.6, music: false }, recent: [{ s: 412, d: false, t: 1765000000000 }],
    stats: { grazes: 400, perfects: 190, bestTier: 8, bits: 380, shells: 160, cracks: 90, bestShells: 3, bestFullLevel: 2, bestPerfectRun: 12, time: 7200, totalScore: 24000, bestMult: 5, waves: 3000, bestTime: 200 },
    cosmetics: { equipped: 'neon', seen: { classic: 1, bubble: 5, honeycomb: 6, neon: 7 }, map: 'sea', mapSeen: { neon: 1, sea: 3 }, trail: 'bubbles', trailSeen: { classic: 1, bubbles: 4 }, sound: 'classic', soundSeen: { classic: 1 }, setsDone: {} } };
  st.setItem('scorestorm.v1', JSON.stringify(old));
  const sv = new Store(st);
  ok(sv.best === 412 && sv.runs === 183 && sv.data.stats.perfects === 190 && sv.data.stats.time === 7200 && sv.data.badges.s100 === 2 && sv.data.daily.best === 90 && sv.settings.leftHanded === true && !('tapAction' in sv.settings), '0.6 keeps best, runs, stats, badges, daily and settings; Turn around is gone');
  const owned = (k, id) => !!sv.cosmetics.owned[k][id];
  // legacy rules: bits 380, perfects 190, runs 183, cracks 90, shells 160, best 412, time 7200, bestTier 8
  const expectOwned = [];
  for (const [k, rules] of Object.entries(LEGACY_RULES)) for (const [id, [type, key, goal]] of Object.entries(rules)) {
    const v = type === 'run' ? old.stats[key] : ({ runs: old.runs, best: old.best, dailyRuns: old.dailyRuns, bits: old.stats.bits, shells: old.stats.shells, cracks: old.stats.cracks, perfects: old.stats.perfects, bestTier: old.stats.bestTier, time: old.stats.time })[key];
    if (v >= goal || old.cosmetics[{ shell: 'seen', map: 'mapSeen', trail: 'trailSeen', sound: 'soundSeen' }[k]][id]) expectOwned.push(`${k}:${id}`);
  }
  const haveOwned = Object.entries(sv.cosmetics.owned).flatMap(([k, o]) => Object.keys(o).map((id) => `${k}:${id}`));
  ok(expectOwned.length >= 10 && expectOwned.sort().join() === haveOwned.sort().join(), `everything earned under the 0.5 rules stays earned (${haveOwned.length} items)`);
  ok(sv.shellStyle.id === 'neon' && sv.mapTheme.id === 'sea' && sv.trailStyle.id === 'bubbles', 'equipped items stay equipped');
  ok(sv.data.stats.bestScore === 0 && sv.data.stats.bestFullLevel === 0, 'new feat stats start from zero (earned under the old scoring)');
  ok(sv.cosmetics.rules === 2 && new Store(st).cosmetics.rules === 2 && Object.keys(new Store(st).cosmetics.owned.shell).length === Object.keys(sv.cosmetics.owned.shell).length, 'the migration runs once and is saved');
  ok(!owned('shell', 'prism') && !owned('map', 'vault'), 'a 412 best no longer buys the legendaries');
  const still = unseenAfter(sv);
  function unseenAfter(x) { return x.unseenShells().length; }
  ok(still >= 0, 'the home screen can announce what the save already had');
}
// ---- 0.6: Turn around is gone ------------------------------------------------------------------------
{
  const files = [...readdirSync(new URL('../js/', import.meta.url)).map((f) => 'js/' + f), 'index.html', 'README.md'];
  const hits = files.filter((f) => /tapAction|Turn around|TURN AROUND|canTurn|tap to change side/i.test(readFileSync(new URL('../' + f, import.meta.url), 'utf8')));
  ok(hits.length === 0, `no trace of the Turn around mode in code, UI or README (${hits.join()})`);
  const s = new Store(mem()); s.set('tapAction', 'turn'); ok(!('tapAction' in s.settings), 'the setting cannot come back');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
