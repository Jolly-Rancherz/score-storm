// A bot plays the real page in real time using real pointer events (drag mode), at a phone size.
import { createRequire } from 'node:module';
const require = createRequire('/workspace/cookbook/tools/');
const { webkit } = require('playwright');
import { serve } from '../tools/serve.mjs';
const srv = await serve(8125);
const b = await webkit.launch();
const [w, h, mode, secs] = [+(process.argv[2] || 393), +(process.argv[3] || 852), process.argv[4] || 'drag', +(process.argv[5] || 30)];
const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.addInitScript((mode) => localStorage.setItem('scorestorm.v1', JSON.stringify({ v: 1, settings: { controlMode: mode, musicOn: false } })), mode);
await page.goto('http://localhost:8125/');
await page.evaluate(() => __ss.menu.skip());
await page.waitForTimeout(100);
await page.click('#btnPlay', { force: true });
const res = await page.evaluate(async ([secs, mode]) => {
  const { Bot } = await import('/tools/bot.mjs');
  const stage = document.getElementById('stage');
  const r = stage.getBoundingClientRect();
  const bot = new Bot('casual', 5);
  const ev = (type, x) => stage.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', clientX: r.left + x, clientY: r.top + r.height * 0.7, bubbles: true, isPrimary: true }));
  let finger = r.width / 2, down = false, runs = 0, lastScores = [], t0 = performance.now(), prev = performance.now();
  while ((performance.now() - t0) / 1000 < secs) {
    await new Promise((res) => requestAnimationFrame(res));
    const g = __ss.play.game, now = performance.now(), dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    if (g.state === 'dead') {
      if (down) { ev('pointerup', finger); down = false; }
      lastScores.push(g.score); runs++;
      await new Promise((res) => setTimeout(res, 400));
      ev('pointerdown', r.width / 2); ev('pointerup', r.width / 2); // one tap restarts
      bot.nextThink = 0; bot.targetX = null; bot.lastScore = 0;
      continue;
    }
    const want = bot.next(g, dt);
    if (mode === 'drag') {
      if (!down) { ev('pointerdown', finger); down = true; }
      finger += (want - g.ship.targetX) * __ss.view.scale;
      finger = Math.max(8, Math.min(r.width - 8, finger));
      ev('pointermove', finger);
    } else {
      const dir = want - g.ship.x;
      const x = Math.abs(dir) < 6 ? null : dir > 0 ? r.width * 0.8 : r.width * 0.2;
      if (x === null) { if (down) { ev('pointerup', finger); down = false; } }
      else { if (down) ev('pointerup', finger); finger = x; ev('pointerdown', x); down = true; }
    }
  }
  return { runs, lastScores, cur: __ss.play.game.score, perf: { avg: __ss.perf.sum / __ss.perf.frames, upd: __ss.perf.upd / __ss.perf.frames, ren: __ss.perf.ren / __ss.perf.frames } };
}, [secs, mode]);
console.log(`${w}x${h} ${mode}:`, JSON.stringify(res), 'errors', JSON.stringify(errs));
await page.screenshot({ path: `tests/out/bot-${w}-${mode}.png` });
await b.close(); srv.close();
