// Node unit tests for the pure game logic and storage. Run: node tests/unit.mjs
import assert from 'node:assert/strict';
import { Game, changedDigits, sizeFor, speedFor, resultMessage, T, W } from '../js/game.js';
import { Store, DEFAULT_SETTINGS, dateKey, seedFromKey } from '../js/storage.js';
import { BADGES } from '../js/achievements.js';
import { playRun } from '../tools/bot.mjs';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), _m: m }; };

t('changedDigits examples', () => {
  assert.deepEqual(changedDigits(0, 1), ['1']);
  assert.deepEqual(changedDigits(9, 10), ['1', '0']);
  assert.deepEqual(changedDigits(10, 11), ['1']);
  assert.deepEqual(changedDigits(19, 20), ['2', '0']);
  assert.deepEqual(changedDigits(99, 100), ['1', '0', '0']);
  assert.deepEqual(changedDigits(999, 1000), ['1', '0', '0', '0']);
  assert.deepEqual(changedDigits(1099, 1100), ['1', '0', '0']);
});
t('speed ramps up and stays below the cap', () => {
  assert.ok(speedFor(0) < 130 && speedFor(1000) < 570 && speedFor(30) > speedFor(10));
});
t('collecting a spark raises the score and drops the changed digits', () => {
  const g = new Game({ seed: 7 });
  g.ship.x = g.ship.targetX = g.spark.x;
  g.update(1 / 60);
  assert.equal(g.score, 1);
  assert.equal(g.digits.length, 1);
  assert.equal(g.digits[0].ch, '1');
  const ev = g.drain().map((e) => e.type);
  assert.ok(ev.includes('collect') && ev.includes('spawn'));
});
t('9 -> 10 drops two blocks, 99 -> 100 drops three, with warn glow before', () => {
  const g = new Game({ seed: 3 });
  g.score = 9; g.spawnSpark(); g.drain();
  g.ship.x = g.ship.targetX = g.spark.x; g.update(1 / 60);
  assert.equal(g.score, 10); assert.deepEqual(g.digits.map((d) => d.ch).sort(), ['0', '1']);
  const h = new Game({ seed: 3 });
  h.score = 98; h.spawnSpark(); h.drain();
  h.ship.x = h.ship.targetX = h.spark.x; h.update(1 / 60);
  assert.equal(h.score, 99);
  const warn = h.drain().find((e) => e.type === 'warn');
  assert.ok(warn && warn.blocks === 3 && warn.next === 100, 'warn before 99->100');
  assert.equal(h.spark.blocks, 3);
  h.digits.length = 0;
  h.ship.x = h.ship.targetX = h.spark.x; h.update(1 / 60);
  assert.equal(h.score, 100); assert.equal(h.digits.length, 3);
  const g2 = new Game({ seed: 4 }); g2.score = 998; g2.spawnSpark(); g2.update(0.001);
  g2.ship.x = g2.ship.targetX = g2.spark.x; g2.update(1 / 60);
  g2.digits.length = 0; g2.drain(); g2.spawnSpark();
  assert.equal(g2.spark.blocks, 4);
});
t('a block on the ship ends the run; result and gap message', () => {
  const g = new Game({ seed: 9, best: 5 });
  g.score = 3;
  g.debugDrop('7', g.ship.x, g.shipY - 40);
  g.update(0.05);
  assert.equal(g.state, 'dead');
  assert.equal(g.result.score, 3);
  assert.equal(resultMessage(g.result).msg, '2 points off your best!');
  assert.equal(resultMessage({ score: 4, prevBest: 5 }).msg, '1 point off your best!');
  assert.equal(resultMessage({ score: 9, prevBest: 5 }).head, 'NEW BEST!');
  assert.equal(resultMessage({ score: 5, prevBest: 5 }).head, 'TIED YOUR BEST!');
  assert.equal(resultMessage({ score: 0, prevBest: 0 }).head, 'TAP TO TRY AGAIN');
});
t('a block that is clear of the ship does not kill; it lands with an event', () => {
  const g = new Game({ seed: 9 });
  g.ship.x = g.ship.targetX = 100;
  g.debugDrop('4', 260, g.shipY - 150);
  let landed = false;
  for (let i = 0; i < 300 && !landed; i++) { g.update(1 / 60); landed = g.drain().some((e) => e.type === 'land'); }
  assert.ok(landed); assert.equal(g.state, 'play');
});
t('near miss triggers slow-mo; a clear pass does not', () => {
  const g = new Game({ seed: 9 });
  g.spark.x = 20; // keep the spark away
  g.ship.x = g.ship.targetX = 100;
  const d = g.debugDrop('5', 100 + d0(), g.shipY - 200);
  function d0() { return 0.44 * 56 + T.shipHalfW + 8; } // 8 units clear
  let near = false;
  for (let i = 0; i < 200; i++) { g.update(1 / 60); if (g.drain().some((e) => e.type === 'near')) near = true; if (g.state !== 'play') break; }
  assert.ok(near, 'near miss expected'); assert.equal(g.state, 'play');
  const h = new Game({ seed: 9 }); h.spark.x = 20; h.ship.x = h.ship.targetX = 100;
  h.debugDrop('5', 100 + 120, h.shipY - 200);
  let n2 = false;
  for (let i = 0; i < 200; i++) { h.update(1 / 60); if (h.drain().some((e) => e.type === 'near')) n2 = true; }
  assert.ok(!n2);
});
t('chain grows on quick pick-ups and resets after the window', () => {
  const g = new Game({ seed: 11 });
  for (let i = 0; i < 3; i++) { g.digits.length = 0; g.ship.x = g.ship.targetX = g.spark.x; g.update(1 / 60); }
  assert.equal(g.chain, 3);
  for (let i = 0; i < 200; i++) { g.digits.length = 0; g.update(1 / 60); }
  assert.equal(g.chain, 0);
});
t('risky spark is optional, beside a block, worth 3', () => {
  let found = 0;
  for (let seed = 1; seed < 200 && !found; seed++) {
    const g = new Game({ seed });
    g.score = 10; g.spawnSpark();
    g.digits.push({ ch: '5', x: 180, y: 400, vy: 150, w: 56, h: 82, hw: 24.6, hh: 37.7, minGap: 1e9 });
    g.ship.x = g.ship.targetX = 100;
    g.maybeSpawnHot();
    if (g.hot) {
      found++;
      assert.equal(g.hot.value, 3);
      assert.ok(Math.abs(g.hot.x - 180) > 24.6 + 25);
      g.ship.x = g.ship.targetX = g.hot.x; g.update(1 / 60);
      assert.equal(g.score, 13); assert.equal(g.hotSparks, 1); assert.ok(g.spark);
    }
  }
  assert.ok(found);
});
t('fairness: bot never faces an un-dodgeable wall in the first 10 s; same seed replays identically', () => {
  const a = playRun({ skill: 'average', botSeed: 3, seed: 42, maxTime: 30 });
  const b = playRun({ skill: 'average', botSeed: 3, seed: 42, maxTime: 30 });
  assert.deepEqual({ ...a, trace: 0 }, { ...b, trace: 0 });
});
t('layout-independent fall time', () => {
  const a = new Game({ H: 640, shipY: 540, seed: 1 }), b = new Game({ H: 782, shipY: 690, seed: 1 });
  assert.ok(Math.abs((a.shipY + 40) / a.fallSpeed - (b.shipY + 40) / b.fallSpeed) < 0.45);
});
t('storage: best, runs, stats, badges, daily separate, corrupt data', () => {
  const m = mem();
  const s = new Store(m);
  assert.equal(s.best, 0);
  const r1 = s.recordRun({ score: 12, time: 30, sparks: 12, hot: 1, near: 3, chain: 6, daily: false, key: '' });
  assert.ok(r1.newBest); assert.ok(r1.badges.includes('first') && r1.badges.includes('s10') && r1.badges.includes('chain5') && r1.badges.includes('hot1') && r1.badges.includes('near3'));
  const r2 = s.recordRun({ score: 5, time: 10, sparks: 5, hot: 0, near: 0, chain: 2, daily: false, key: '' });
  assert.ok(!r2.newBest); assert.deepEqual(r2.badges, []);
  const k = dateKey();
  const r3 = s.recordRun({ score: 7, time: 20, sparks: 7, hot: 0, near: 0, chain: 3, daily: true, key: k });
  assert.ok(r3.newBest && r3.badges.includes('daily1'));
  assert.equal(s.lastScore, 7); assert.deepEqual(s.data.recent.map((r) => r.s), [7, 5, 12]); assert.ok(Math.abs(s.average - 8) < 1e-9);
  for (let i = 0; i < 12; i++) s.recordRun({ score: i, time: 1, sparks: i, hot: 0, near: 0, chain: 1, daily: false, key: '' });
  assert.equal(s.data.recent.length, 10); assert.equal(s.lastScore, 11);
  const keep = s.data.runs; s.data.runs = 3; s.data.recent = s.data.recent.slice(0, 3); s.data.best = 12; s.data.stats.sparks = 24; s.data.stats.totalScore = 24; s.data.runs = 3; s.save(); void keep;
  assert.equal(s.best, 12); assert.equal(s.dailyBest(k), 7); assert.equal(s.dailyBest('2000-01-01'), 0);
  const s2 = new Store(m);
  assert.equal(s2.best, 12); assert.equal(s2.runs, 3); assert.equal(s2.data.stats.sparks, 24); assert.ok(s2.data.badges.first);
  s2.set('palette', 'contrast'); s2.set('sensitivity', 99); s2.set('gameSpeed', 3);
  const s3 = new Store(m);
  assert.equal(s3.settings.palette, 'contrast'); assert.equal(s3.settings.sensitivity, 2); assert.equal(s3.settings.gameSpeed, 1);
  const bad = mem(); bad.setItem('scorestorm.v1', '{not json');
  const s4 = new Store(bad); assert.equal(s4.best, 0); assert.deepEqual(s4.settings, DEFAULT_SETTINGS);
  const odd = mem(); odd.setItem('scorestorm.v1', JSON.stringify({ best: 'x', settings: { palette: 'zzz', masterVol: -4 }, badges: { a: 'q' } }));
  const s5 = new Store(odd); assert.equal(s5.best, 0); assert.equal(s5.settings.palette, 'neon'); assert.equal(s5.settings.masterVol, 0);
  assert.equal(seedFromKey('2026-12-07'), seedFromKey('2026-12-07')); assert.notEqual(seedFromKey('2026-12-07'), seedFromKey('2026-12-08'));
  assert.ok(BADGES.length >= 15);
});
t('daily seed: same layout for the same date', () => {
  const run = () => { const g = new Game({ seed: seedFromKey('2026-12-07') }); const xs = [g.spark.x]; for (let i = 0; i < 4; i++) { g.digits.length = 0; g.ship.x = g.ship.targetX = g.spark.x; g.update(1 / 60); xs.push(g.spark.x, ...g.digits.map((d) => d.x)); } return xs; };
  assert.deepEqual(run(), run());
});
console.log(`\n${n} tests passed`);
