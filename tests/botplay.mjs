// Real-time bot play in WebKit at three phone sizes: a novice and a skilled player in the actual app.
import { createRequire } from 'node:module';
const require = createRequire('/workspace/cookbook/tools/');
const { webkit } = require('playwright');
import { serve } from '../tools/serve.mjs';
const srv = await serve(8128);
const b = await webkit.launch();
async function one(w, h, skill, seed) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto('http://localhost:8128/', { waitUntil: 'load' });
  await page.evaluate(() => __ss.menu.skip()); await page.waitForFunction(() => __ss.menu.mode === 'home', null, { timeout: 15000 }); await page.waitForTimeout(100);
  await page.click('#btnPlay', { force: true });
  await page.evaluate(async ([skill, seed]) => {
    const { Bot } = await import('/tools/bot.mjs'); __ss.play.auto = new Bot(skill, seed);
  }, [skill, seed]);
  const t0 = Date.now(); let r;
  while (Date.now() - t0 < 45000) { await page.waitForTimeout(250); r = await page.evaluate(() => { const g = __ss.play.game; return { dead: g.state === 'dead', score: g.score, t: g.time, tier: g.tier, shells: g.shellsEarned, cracks: g.cracks }; }); if (r.dead) break; }
  await ctx.close();
  return { w, skill, ...r, errs: errs.length };
}
const jobs = [];
for (const [w, h] of [[393, 852], [430, 932], [360, 740]]) for (const [skill, seed] of [['novice', 1], ['casual', 2], ['skilled', 3], ['expert', 4]]) jobs.push(one(w, h, skill, seed));
const out = await Promise.all(jobs);
for (const r of out) console.log(`${String(r.w).padEnd(4)} ${r.skill.padEnd(8)} ${r.dead ? 'died' : 'alive'} at ${r.t.toFixed(1)}s score ${r.score} level ${r.tier} shells ${r.shells} cracks ${r.cracks} errors ${r.errs}`);
await b.close(); srv.close();
