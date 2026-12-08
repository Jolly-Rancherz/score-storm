// Screenshots + scenario play. Usage: node tests/shots.mjs [outdir]
import { createRequire } from 'node:module';
const require = createRequire('/workspace/cookbook/tools/');
const { webkit } = require('playwright');
import { serve } from '../tools/serve.mjs';
const out = process.argv[2] || 'tests/out';
const srv = await serve(8123);
const b = await webkit.launch();
async function newPage(w = 393, h = 852, init) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.errs = [];
  page.on('pageerror', (e) => page.errs.push('pageerror ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errs.push(m.text()); });
  if (init) await page.addInitScript(init);
  await page.goto('http://localhost:8123/', { waitUntil: 'load' });
  return page;
}
const saved = () => localStorage.setItem('scorestorm.v1', JSON.stringify({ v: 1, best: 42, runs: 23, settings: { musicOn: false, masterOn: false }, stats: { sparks: 480, hot: 12, near: 31, time: 1830, bestChain: 9, bestTime: 112, totalScore: 640 }, badges: { first: 1, s10: 1, s25: 1, chain5: 1, hot1: 1, near3: 1, runs10: 1 }, daily: { key: '', best: 0 }, dailyRuns: 2, lastPlayed: Date.now() - 4 * 86400000, recent: [31, 12, 42, 25, 8, 19, 33, 27, 14, 38].map((s) => ({ s, d: false, t: 0 })) }));
const page = await newPage(393, 852, saved);
await page.waitForTimeout(2200);
await page.screenshot({ path: `${out}/01-home.png` });
await page.click('#btnPlay', { force: true });
await page.waitForTimeout(300);
// set up a lively moment: score 37, a few blocks falling, a risky spark
await page.evaluate(() => {
  window.__ssFrozen = false;
  const g = __ss.play.game;
  g.score = 37; g.prevBest = 42; g.sparks = 37; g.best = 42;
  g.digits.length = 0;
  g.debugDrop('3', 90, 300); g.debugDrop('7', 250, 120); g.debugDrop('1', 170, 480, 1);
  g.ship.x = g.ship.targetX = 200; g.chain = 4; g.chainT = 2;
  g.spark = { x: 80, hot: false, value: 1, blocks: 1, age: 1 }; g.hot = { x: 290, hot: true, value: 3, blocks: 1, age: 1 };
});
await page.waitForTimeout(250);
await page.screenshot({ path: `${out}/02-play.png` });
// roll-over warning
await page.evaluate(() => {
  const g = __ss.play.game; g.score = 98; g.digits.length = 0; g.ship.x = g.ship.targetX = g.spark.x - 5; g.update(0.02);
});
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/03-warn.png` });
// die
await page.evaluate(() => { const g = __ss.play.game; g.digits.length = 0; g.score = 40; g.debugDrop('8', g.ship.x, g.shipY - 30); });
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/04-gameover.png` });
await page.tap('#btnMenu', { force: true });
await page.waitForTimeout(300);
await page.tap('#btnGear', { force: true });
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/05-settings.png` });
await page.evaluate(() => { document.getElementById('settingsBody').scrollTop = 560; });
await page.waitForTimeout(150);
await page.screenshot({ path: `${out}/05b-settings.png` });
await page.evaluate(() => { document.getElementById('settingsBody').scrollTop = 1250; });
await page.waitForTimeout(150);
await page.screenshot({ path: `${out}/05c-settings.png` });
await page.tap('#btnSettingsDone', { force: true });
await page.tap('#btnStats', { force: true });
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/06-stats.png` });
await page.evaluate(() => { document.getElementById('statsBody').scrollTop = 600; });
await page.waitForTimeout(150);
await page.screenshot({ path: `${out}/06b-stats.png` });
console.log('errors', JSON.stringify(page.errs));
await b.close(); srv.close();
