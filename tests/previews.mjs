// Renders the preview screenshots into previews/. Starts from a genuine 0.1.0 save to show the upgrade path.
import { createRequire } from 'node:module';
const require = createRequire('/workspace/cookbook/tools/');
const { webkit } = require('playwright');
import { serve } from '../tools/serve.mjs';
import fs from 'node:fs';
const OUT = 'previews';
fs.mkdirSync(OUT, { recursive: true });
const srv = await serve(8127);
const b = await webkit.launch();
const oldSave = () => localStorage.setItem('scorestorm.v1', JSON.stringify({ v: 1, best: 42, runs: 23, settings: { musicOn: false, masterOn: false }, stats: { sparks: 480, hot: 12, near: 31, time: 1830, bestChain: 9, bestTime: 112, totalScore: 640 }, badges: { first: 1, s10: 1, s25: 1, chain5: 1, hot1: 1, near3: 1, runs10: 1 }, daily: { key: '', best: 0 }, dailyRuns: 2, lastPlayed: Date.now() - 3600000, recent: [31, 12, 42, 25, 8, 19, 33, 27, 14, 38].map((s) => ({ s, d: false, t: 0 })) }));
async function open(w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', (e) => page.errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && page.errs.push(m.text()));
  await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { window.__seed = true; } });
  await page.addInitScript(oldSave);
  await page.goto('http://localhost:8127/', { waitUntil: 'load' });
  return page;
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const wait = (page, ms) => page.waitForTimeout(ms);
async function botOn(page, skill = 'skilled', seed = 5) {
  await page.evaluate(async ([skill, seed]) => {
    const { Bot } = await import('/tools/bot.mjs');
    __ss.play.auto = new Bot(skill, seed);
  }, [skill, seed]);
}
async function playUntil(page, pred, max = 300) {
  for (let i = 0; i < max; i++) {
    await wait(page, 50);
    const r = await page.evaluate(pred);
    if (r === 'dead') return false;
    if (r) return true;
  }
  return false;
}
async function startRun(page, daily = false) {
  await page.click(daily ? '#btnDaily' : '#btnPlay', { force: true }); await wait(page, 200);
}
// a death on the spot, optionally with a pre-set score / stats
const dieWith = (page, o) => page.evaluate((o) => {
  const p = __ss.play, g = p.game; p.auto = null; Object.assign(g, o); __ss.store.data.best = o.prevBest; g.ball.shells = 0; g.debugHit();
}, o);

for (const [w, h, tag] of [[393, 852, ''], [430, 932, '-430'], [360, 740, '-360']]) {
  const page = await open(w, h);
  if (!tag) {
    await wait(page, 100);
    await page.evaluate(() => { window.__ssFrozen = true; });
    const times = [0.2, 0.42, 0.6, 0.78, 0.95, 1.12, 1.3];
    for (let i = 0; i < times.length; i++) { await page.evaluate((t) => { __ss.menu.t = t; }, times[i]); await wait(page, 120); await shot(page, `loading-${i + 1}`); }
    await page.evaluate(() => { window.__ssFrozen = false; });
  }
  await page.evaluate(() => __ss.menu.skip()); await wait(page, 1200);
  await shot(page, `home${tag}`);
  await startRun(page); await botOn(page);
  await playUntil(page, () => __ss.play.game.time > 5.5 ? true : __ss.play.game.state === 'dead' ? 'dead' : false);
  await shot(page, `gameplay${tag}`);
  // a PERFECT bounce, caught right as its words pop
  const revive = () => page.evaluate(() => { __ss.play.restart(); });
  await revive(); await botOn(page, 'expert', 7);
  if (await playUntil(page, () => __ss.play.fxs.pop.some((q) => q.str.startsWith('PERFECT') && q.life > q.max - 0.2) ? true : __ss.play.game.state === 'dead' ? 'dead' : false, 900)) await shot(page, `perfect${tag}`);
  // a full set of shells: grant 2 and catch the third growing from a glow bit or a perfect run
  await revive(); await botOn(page, 'expert', 9);
  await page.evaluate(() => { const g = __ss.play.game; if (g.ball.shells < 2) { while (g.ball.shells < 2) g.gainShell('bit'); g.drain(); } });
  if (await playUntil(page, () => __ss.play.game.ball.shells === 3 && __ss.play.grow < 0.6 ? true : __ss.play.game.state === 'dead' ? 'dead' : false, 600)) await shot(page, `shells${tag}`);
  // a level change: push the score to the edge of level 2 and let the next bounce tip it over
  await revive(); await botOn(page, 'expert', 11);
  await page.evaluate(() => { const g = __ss.play.game; if (g.state === 'play' && g.score < 9) g.score = 9; });
  if (await playUntil(page, () => __ss.play.tierBanner && __ss.play.tierBanner.t > 0.3 ? true : __ss.play.game.state === 'dead' ? 'dead' : false, 300)) await shot(page, `level-up${tag}`);
  // game over: so close
  await page.evaluate(() => { const p = __ss.play; if (p.game.state === 'dead') p.restart(); });
  await botOn(page); await wait(page, 100);
  await wait(page, 1800);
  await dieWith(page, { score: 17, prevBest: 20, best: 20, grazes: 9, perfects: 2, bestMult: 3, tier: 2, shellsEarned: 2 });
  await wait(page, 1200);
  await shot(page, `gameover-so-close${tag}`);
  await page.mouse.click(w / 2, h * 0.4); await wait(page, 200);
  await wait(page, 1800);
  await dieWith(page, { score: 34, prevBest: 20, best: 20, grazes: 21, perfects: 5, bestMult: 4, tier: 3, shellsEarned: 3 });
  await wait(page, 1500);
  await shot(page, `gameover-new-best${tag}`);
  if (!tag) {
    await page.mouse.click(w / 2, h * 0.4); await wait(page, 200);
    await page.evaluate(() => { __ss.play.game.score = 12; });
    await page.tap('#btnPause', { force: true }); await wait(page, 350);
    await shot(page, 'pause');
    await page.tap('#btnPauseMenu', { force: true }); await wait(page, 300);
    await shot(page, 'home-after-run');
    await page.tap('#btnGear', { force: true }); await wait(page, 500);
    await shot(page, 'settings-1-controls-sound');
    for (const [i, y] of [[2, 640], [3, 1330]]) { await page.evaluate((y) => { settingsBody.scrollTop = y; }, y); await wait(page, 150); await shot(page, `settings-${i}-${i === 2 ? 'haptics-accessibility' : 'more'}`); }
    await page.tap('#btnSettingsDone', { force: true });
    await page.tap('#btnStats', { force: true }); await wait(page, 500);
    await shot(page, 'stats');
    await page.evaluate(() => { statsBody.scrollTop = 560; }); await wait(page, 150);
    await shot(page, 'badges');
    await page.tap('#btnStatsDone', { force: true });
    await startRun(page, true); await botOn(page, 'average', 3);
    await playUntil(page, () => __ss.play.game.time > 4.5 ? true : __ss.play.game.state === 'dead' ? 'dead' : false);
    await shot(page, 'daily-run');
    for (const pal of ['colorblind', 'contrast']) {
      await page.evaluate((p) => __ss.store.set('palette', p), pal); await wait(page, 250);
      await shot(page, `palette-${pal}`);
    }
    await page.evaluate(() => __ss.store.set('palette', 'neon'));
  }
  console.log(w, h, 'errors', JSON.stringify(page.errs));
  await page.context().close();
}
await b.close(); srv.close();
