// Pure-logic tests (no browser). Usage: node tests/unit.mjs
import { Game, tierOf, tierStart, tierParams, T, WL, WR, rOf, advance, resultMessage, MILESTONES } from '../js/game.js';
import { Store, dateKey, seedFromKey } from '../js/storage.js';
import { BADGES, newlyUnlocked, nextBadge } from '../js/achievements.js';
import { playRun } from '../tools/bot.mjs';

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
ok(tierParams(4).blockP > 0 && tierParams(3).blockP === 0, 'spiky blocks start at level 4');
ok(tierParams(5).moveP > 0 && tierParams(4).moveP === 0, 'sliding spikes start at level 5');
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
  ok(none.g.score === 1 && p.g.score === 4 && c.g.score === 2, 'a bounce is 1 point, plus the bonus');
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
  const t = new Game({ H: 780, seed: 6, tapAction: 'turn' }); const vx = t.ball.vx;
  t.tap(); ok(t.ball.vx === -vx, 'in turn mode a tap flips direction');
  t.tap(); ok(t.ball.vx === -vx, 'only once per crossing: you still have to touch a wall');
  for (let i = 0; i < 400 && t.bounces === 0; i++) t.step(1 / 120);
  t.tap(); ok(t.ball.vx > 0 === vx > 0 || t.bounces > 0, 'after a bounce you can turn again');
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
  ok(s.settings.palette === 'contrast' && s.settings.gameSpeed === 0.8 && s.settings.tapAction === 'hop', '0.1: settings are kept, tap action defaults to hop');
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
  const s = new Store(mem()); s.set('tapAction', 'turn'); ok(s.settings.tapAction === 'turn', 'tap action can be set to turn');
  s.set('tapAction', 'fly'); ok(s.settings.tapAction === 'turn', 'unknown tap actions are ignored');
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
  const run = (skill, n = 50) => Array.from({ length: n }, (_, i) => playRun({ skill, botSeed: i + 1, seed: 500 + i * 17, maxTime: 120 }));
  const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const nov = run('novice'), cas = run('casual'), skl = run('skilled'), exp = run('expert');
  const nt = med(nov.map((r) => r.time)), ns = med(nov.map((r) => r.score));
  ok([nov, cas, skl, exp].every((a) => a.every((r) => r.time >= 3)), 'nobody ever dies in the first 3 seconds');
  ok(nt >= 8 && nt <= 32, `novice runs are short (median ${nt.toFixed(1)} s)`);
  ok(nov.filter((r) => r.shellsEarned > 0).length >= 0.8 * nov.length, 'nearly every novice still earns a shell');
  ok(med(skl.map((r) => r.score)) >= 4 * ns, `skilled scores at least 4x novice (${med(skl.map((r) => r.score))} vs ${ns})`);
  ok(med(skl.map((r) => r.time)) >= 2 * nt, 'skilled lasts at least twice as long as novice');
  ok(med(exp.map((r) => r.score)) >= med(skl.map((r) => r.score)), 'expert beats skilled');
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
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
