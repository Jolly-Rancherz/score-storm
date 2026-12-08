// Plays with a bot in WebKit and saves screenshots at interesting moments. Usage: node tests/shots.mjs [skill] [w] [h] [prefix]
import { createRequire } from 'node:module';
const require = createRequire('/workspace/cookbook/tools/');
const { webkit } = require('playwright');
import { serve } from '../tools/serve.mjs';
const [skill = 'skilled', W = '393', H = '852', prefix = 'shot'] = process.argv.slice(2);
const srv = await serve(8126);
const b = await webkit.launch();
const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto('http://localhost:8126/', { waitUntil: 'load' });
await page.evaluate(() => __ss.menu.skip());
await page.waitForTimeout(200);
await page.click('#btnPlay', { force: true });
await page.evaluate(async (skill) => {
  const { Bot } = await import('/tools/bot.mjs');
  const bot = new Bot(skill, 5);
  const play = __ss.play;
  play.steer = (dt) => { play.game.setTarget(bot.next(play.game, dt)); };
  window.__log = [];
  const g = play.game;
  const orig = g.emit.bind(g);
  g.emit = (t, d) => { if (['tier', 'graze', 'beat', 'milestone'].includes(t)) window.__log.push([t, Math.round(g.time * 10) / 10]); return orig(t, d); };
}, skill);
const want = { graze: 0, tier: 0 };
let n = 0, tierShots = 0, grazeShots = 0;
for (let i = 0; i < 400; i++) {
  await page.waitForTimeout(60);
  const st = await page.evaluate(() => ({ s: __ss.play.game.state, t: __ss.play.game.time, tb: !!__ss.play.tierBanner, bb: !!__ss.play.bestBanner, mp: __ss.play.multPulse, mult: __ss.play.game.mult, tier: __ss.play.game.tier, score: __ss.play.game.score }));
  if (st.s === 'dead') break;
  if (st.t > 1.2 && n === 0) { n++; await page.screenshot({ path: `previews/${prefix}-early.png` }); }
  if (st.t > 4 && n === 1) { n++; await page.screenshot({ path: `previews/${prefix}-play.png` }); }
  if (st.mp > 0.7 && st.mult >= 3 && grazeShots < 1) { grazeShots++; await page.screenshot({ path: `previews/${prefix}-multiplier.png` }); }
  if (st.tb && tierShots < 1 && st.tier >= 3) { tierShots++; await page.waitForTimeout(250); await page.screenshot({ path: `previews/${prefix}-tier.png` }); }
}
console.log(await page.evaluate(() => JSON.stringify({ state: __ss.play.game.state, score: __ss.play.game.score, t: __ss.play.game.time, tier: __ss.play.game.tier, log: window.__log.slice(-12) })));
await page.waitForTimeout(900);
await page.screenshot({ path: `previews/${prefix}-over.png` });
console.log('errors', JSON.stringify(errs));
await b.close(); srv.close();
