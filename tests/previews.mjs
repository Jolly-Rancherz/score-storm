// Renders the preview screenshots into /workspace/game/score-storm/previews
import { createRequire } from 'node:module';
const require = createRequire('/workspace/cookbook/tools/');
const { webkit } = require('playwright');
import { serve } from '../tools/serve.mjs';
import fs from 'node:fs';
const OUT = 'previews';
fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(8126);
const b = await webkit.launch();
const save = (best = 42) => () => localStorage.setItem('scorestorm.v1', JSON.stringify({ v: 1, best: 42, runs: 23, settings: { musicOn: false, masterOn: false }, stats: { sparks: 480, hot: 12, near: 31, time: 1830, bestChain: 9, bestTime: 112, totalScore: 640 }, badges: { first: 1, s10: 1, s25: 1, chain5: 1, hot1: 1, near3: 1, runs10: 1 }, daily: { key: '', best: 0 }, dailyRuns: 2, lastPlayed: Date.now() - 3600000, recent: [31, 12, 42, 25, 8, 19, 33, 27, 14, 38].map((s) => ({ s, d: false, t: 0 })) }));
async function open(w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', (e) => page.errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && page.errs.push(m.text()));
  await page.addInitScript(save());
  await page.goto('http://localhost:8126/', { waitUntil: 'load' });
  return page;
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
async function scene(page, daily = false) {
  await page.evaluate(() => __ss.menu.skip()); await page.waitForTimeout(200);
  await page.click(daily ? '#btnDaily' : '#btnPlay', { force: true }); await page.waitForTimeout(300);
}
for (const [w, h, tag] of [[393, 852, ''], [430, 932, '-430'], [360, 740, '-360']]) {
  const page = await open(w, h);
  if (!tag) { // loading sequence: freeze time and render exact frames
    await page.waitForTimeout(100);
    await page.evaluate(() => { window.__ssFrozen = true; });
    const times = [0.2, 0.42, 0.6, 0.78, 0.95, 1.12, 1.3];
    for (let i = 0; i < times.length; i++) {
      await page.evaluate((t) => { __ss.menu.t = t; }, times[i]);
      await page.waitForTimeout(120);
      await shot(page, `loading-${i + 1}`);
    }
    await page.evaluate(() => { window.__ssFrozen = false; });
  }
  await page.evaluate(() => __ss.menu.skip()); await page.waitForTimeout(1200);
  await shot(page, `home${tag}`);
  await page.click('#btnPlay', { force: true }); await page.waitForTimeout(250);
  await page.evaluate(() => {
    const g = __ss.play.game;
    g.score = 37; g.prevBest = 42; g.best = 42; g.sparks = 37; g.digits.length = 0;
    g.debugDrop('3', 90, 300); g.debugDrop('7', 250, 120); g.debugDrop('1', 170, 470);
    g.ship.x = g.ship.targetX = 215; g.chain = 4; g.chainT = 2;
    g.spark = { x: 70, hot: false, value: 1, blocks: 1, age: 1 }; g.hot = { x: 300, hot: true, value: 3, blocks: 1, age: 1 };
    __ss.play.fx.dots(215, g.shipY, '#FFD23F', 10, 120, 0.6);
  });
  await page.waitForTimeout(160);
  await shot(page, `gameplay${tag}`);
  if (!tag) {
    // roll-over warning at 99
    await page.evaluate(() => { const g = __ss.play.game; g.score = 98; g.digits.length = 0; g.debugDrop('4', 285, 330); g.debugDrop('8', 70, 150); g.ship.x = g.ship.targetX = 200; g.spark = { x: 120, hot: false, value: 1, blocks: 1, age: 1 }; g.hot = null; g.update(0.01); g.ship.targetX = 120; g.ship.x = 118; g.update(0.02); g.drain(); });
    await page.waitForTimeout(350);
    await shot(page, 'rollover-warning');
    // near miss, frozen at the flash
    await page.evaluate(() => {
      window.__ssFrozen = true; const p = __ss.play; if (p.game.state !== 'play') p.restart(); const g = p.game;
      g.digits.length = 0; g.score = 31; g.ship.x = g.ship.targetX = 180; g.spark = { x: 40, hot: false, value: 1, blocks: 1, age: 1 }; g.hot = null;
      g.debugDrop('6', 180 + 0.44 * 56 + 11 + 7, g.shipY - 180); g.debugDrop('2', 60, 260);
      let hit = false;
      for (let i = 0; i < 400 && !hit; i++) { p.update(1 / 60); hit = !!(p.fx.flash && p.fx.flash.color); if (g.slowT > 0) hit = true; }
      for (let i = 0; i < 2; i++) p.update(1 / 60);
    });
    await page.waitForTimeout(150);
    await shot(page, 'near-miss');
    await page.evaluate(() => { window.__ssFrozen = false; });
    // game over: so close
    await page.evaluate(() => { const g = __ss.play.game; g.digits.length = 0; g.score = 40; g.debugDrop('8', g.ship.x, g.shipY - 30); });
    await page.waitForTimeout(1100);
    await shot(page, 'gameover-so-close');
    await page.mouse.click(200, 400); await page.waitForTimeout(150);
    await page.evaluate(() => { const g = __ss.play.game; g.digits.length = 0; g.score = 47; g.prevBest = 42; g.debugDrop('8', g.ship.x, g.shipY - 30); });
    await page.waitForTimeout(1100);
    await shot(page, 'gameover-new-best');
    await page.mouse.click(200, 400); await page.waitForTimeout(150);
    await page.evaluate(() => { const g = __ss.play.game; g.score = 12; g.digits.length = 0; });
    await page.tap('#btnPause', { force: true }); await page.waitForTimeout(350);
    await shot(page, 'pause');
    await page.tap('#btnPauseMenu', { force: true }); await page.waitForTimeout(300);
    await shot(page, 'home-after-run');
    await page.tap('#btnGear', { force: true }); await page.waitForTimeout(500);
    await shot(page, 'settings-1-controls-sound');
    for (const [i, y] of [[2, 640], [3, 1330]]) { await page.evaluate((y) => { settingsBody.scrollTop = y; }, y); await page.waitForTimeout(150); await shot(page, `settings-${i}-${i === 2 ? 'haptics-accessibility' : 'more'}`); }
    await page.tap('#btnSettingsDone', { force: true });
    await page.tap('#btnStats', { force: true }); await page.waitForTimeout(500);
    await shot(page, 'stats');
    await page.evaluate(() => { statsBody.scrollTop = 560; }); await page.waitForTimeout(150);
    await shot(page, 'badges');
    await page.tap('#btnStatsDone', { force: true });
    // daily run + colour-blind and high-contrast looks
    await page.click('#btnDaily', { force: true }); await page.waitForTimeout(300);
    await page.evaluate(() => { const g = __ss.play.game; g.score = 24; g.prevBest = 30; g.digits.length = 0; g.debugDrop('2', 120, 280); g.debugDrop('5', 240, 470); g.ship.x = g.ship.targetX = 190; g.spark = { x: 80, hot: false, value: 1, blocks: 1, age: 1 }; });
    await page.waitForTimeout(200);
    await shot(page, 'daily-run');
    for (const pal of ['colorblind', 'contrast']) {
      await page.evaluate((p) => __ss.store.set('palette', p), pal); await page.waitForTimeout(250);
      await shot(page, `palette-${pal}`);
    }
    await page.evaluate(() => __ss.store.set('palette', 'neon'));
  }
  console.log(w, h, 'errors', JSON.stringify(page.errs));
  await page.context().close();
}
await b.close(); srv.close();
