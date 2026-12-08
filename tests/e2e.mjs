// End-to-end test in WebKit at phone sizes. Usage: node tests/e2e.mjs
import { createRequire } from 'node:module';
const require = createRequire('/workspace/cookbook/tools/');
const { webkit } = require('playwright');
import { serve } from '../tools/serve.mjs';
import { seedFromKey, dateKey } from '../js/storage.js';

const srv = await serve(8124);
const URL = 'http://localhost:8124/';
const b = await webkit.launch();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };
const near = (a, bb, tol) => Math.abs(a - bb) <= tol;

async function open(w, h, { fresh = true } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.errs = [];
  page.on('pageerror', (e) => page.errs.push('pageerror ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errs.push(m.text()); });
  await page.goto(URL, { waitUntil: 'load' });
  return { ctx, page };
}
const st = (page) => page.evaluate(() => ({ state: __ss.play.game?.state, score: __ss.play.game?.score, digits: __ss.play.game?.digits.map((d) => d.ch), scene: __ss.scene }));
async function drag(page, fromX, toX, y = 600, steps = 8) {
  await page.mouse.move(fromX, y); await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(fromX + ((toX - fromX) * i) / steps, y);
  await page.mouse.up();
}
async function skipIntroAndPlay(page, daily = false) {
  await page.evaluate(() => __ss.menu.skip());
  await page.waitForTimeout(100);
  await page.click(daily ? '#btnDaily' : '#btnPlay', { force: true });
  await page.waitForTimeout(150);
}

for (const [w, h] of [[393, 852], [430, 932], [360, 740]]) {
  console.log(`\n=== viewport ${w}x${h} ===`);
  const { ctx, page } = await open(w, h);
  // --- loading screen
  ok(await page.evaluate(() => __ss.menu.mode) === 'intro', 'loading animation starts');
  await page.mouse.click(w / 2, h / 2);
  ok(await page.evaluate(() => __ss.menu.mode) === 'home', 'tap skips the loading animation');
  await page.waitForTimeout(200);
  const lay = await page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, play: r('#btnPlay'), board: r('#scoreboard'), daily: r('#btnDaily'), tb: parseFloat(getComputedStyle(document.getElementById('stage')).getPropertyValue('--tb')), gear: r('#btnGear'), welcome: r('#welcome') };
  });
  ok(lay.sw <= lay.iw, 'no horizontal overflow');
  ok(lay.play.bottom <= h && lay.daily.bottom <= h && lay.play.width > 200, 'PLAY and row fit on screen, PLAY is big');
  ok(lay.board.top >= lay.tb, `scoreboard (${Math.round(lay.board.top)}) sits below the title (${Math.round(lay.tb)})`);
  ok(lay.welcome.bottom < lay.play.top - 8, 'welcome line does not touch PLAY');
  ok(lay.play.top > h * 0.55, 'PLAY is in the thumb zone (lower half)');

  // --- play, controls
  await skipIntroAndPlay(page);
  let s = await st(page);
  ok(s.scene === 'play' && s.state === 'play', 'Play starts a run instantly');
  const info = await page.evaluate(() => ({ x: __ss.play.game.ship.x, scale: __ss.view.scale, sparkX: __ss.play.game.spark.x }));
  await drag(page, 100, 160, 600);
  await page.waitForTimeout(250);
  const x1 = await page.evaluate(() => __ss.play.game.ship.x);
  ok(near(x1 - info.x, 60 / info.scale, 3), `drag moves ship 1:1 (${(x1 - info.x).toFixed(1)} vs ${(60 / info.scale).toFixed(1)})`);
  await page.evaluate(() => __ss.store.set('sensitivity', 2));
  const x1b = await page.evaluate(() => __ss.play.game.ship.x);
  await drag(page, 100, 130, 600);
  await page.waitForTimeout(250);
  const x2 = await page.evaluate(() => __ss.play.game.ship.x);
  ok(near(x2 - x1b, 60 / info.scale, 3), 'sensitivity 200% doubles the movement');
  await page.evaluate(() => __ss.store.set('sensitivity', 1));
  // collect the spark with real drags
  const g0 = await page.evaluate(() => ({ x: __ss.play.game.ship.x, sx: __ss.play.game.spark.x, scale: __ss.view.scale }));
  const dx = (g0.sx - g0.x) * g0.scale;
  await drag(page, 200, 200 + dx, 600, 10);
  await page.waitForTimeout(80);
  s = await st(page);
  ok(s.score >= 1, `collecting a spark scores (score ${s.score})`);
  await page.waitForTimeout(50);
  // digits on score change
  const dg = await page.evaluate(() => { const g = __ss.play.game; g.digits.length = 0; g.score = 9; g.spawnSpark(); g.ship.x = g.ship.targetX = g.spark.x; g.update(0.02); return g.digits.map((d) => d.ch).sort().join(''); });
  ok(dg === '01', '9 -> 10 drops a 1 and a 0');
  const dg3 = await page.evaluate(() => { const g = __ss.play.game; g.digits.length = 0; g.score = 98; g.spawnSpark(); g.ship.x = g.ship.targetX = g.spark.x; g.update(0.02); g.drain(); g.digits.length = 0; const warn = g.spark.blocks; g.ship.x = g.ship.targetX = g.spark.x; g.update(0.02); return [warn, g.score, g.digits.map((d) => d.ch).join('')]; });
  ok(dg3[0] === 3 && dg3[1] === 100 && dg3[2] === '100', '99 -> 100 is warned (3 blocks) then drops three blocks');
  // death, result text and restart
  await page.evaluate(() => { const g = __ss.play.game; g.digits.length = 0; g.best = 20; g.prevBest = 20; g.score = 18; g.debugDrop('5', g.ship.x, g.shipY - 30); });
  await page.waitForTimeout(150);
  s = await st(page);
  ok(s.state === 'dead', 'a block hit ends the run');
  await page.waitForTimeout(900);
  const res = await page.evaluate(() => ({ vis: !document.getElementById('result').hidden, head: resHead.textContent, msg: resMsg.textContent, score: resScore.textContent, best: resBest.textContent, bestSaved: JSON.parse(localStorage.getItem('scorestorm.v1')).best }));
  ok(res.vis && /off your best/.test(res.msg) || /NEW BEST/.test(res.head), `game over shows message: "${res.head}" / "${res.msg}"`);
  ok(res.score === '18' && res.bestSaved >= 0, 'score shown and run saved');
  await page.waitForTimeout(900);
  const rest = await page.evaluate(() => { const t0 = performance.now(); const r = document.getElementById('stage').getBoundingClientRect(); __ss.play.onPointerDown({ pointerId: 77, clientX: r.left + 100, clientY: 400 }); return { ms: performance.now() - t0, state: __ss.play.game.state, vis: !document.getElementById('result').hidden, score: __ss.play.game.score }; });
  ok(await page.evaluate(() => !document.getElementById('hud').hidden && document.getElementById('btnPause').getBoundingClientRect().width > 0), 'pause button is back after restarting');
  ok(rest.state === 'play' && !rest.vis && rest.score === 0 && rest.ms < 30, `one tap restarts instantly (${rest.ms.toFixed(1)} ms)`);
  // finger held at the moment of death does not instantly restart
  const guard = await page.evaluate(() => {
    const p = __ss.play, r = document.getElementById('stage').getBoundingClientRect();
    p.onPointerDown({ pointerId: 5, clientX: r.left + 150, clientY: 500 });
    const g = p.game; g.digits.length = 0; g.debugDrop('1', g.ship.x, g.shipY - 30); p.update(0.05);
    const dead = g.state;
    p.onPointerDown({ pointerId: 5, clientX: r.left + 150, clientY: 500 }); // same finger still down: ignore
    const still = g.state;
    p.onPointerUp({ pointerId: 5 });
    p.onPointerDown({ pointerId: 6, clientX: r.left + 150, clientY: 500 });
    return [dead, still, g.state];
  });
  ok(guard[0] === 'dead' && guard[1] === 'dead' && guard[2] === 'play', 'a thumb already down at death does not skip the result; a fresh tap restarts');
  // --- pause
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  ok(await page.evaluate(() => __ss.play.paused && !document.getElementById('pause').hidden), 'pause when the app goes to the background');
  const frozen = await page.evaluate(async () => { const g = __ss.play.game; const y = g.digits[0]?.y; const t = g.time; await new Promise((r) => setTimeout(r, 300)); return [y === g.digits[0]?.y, t === g.time]; });
  ok(frozen[1], 'game time is frozen while paused');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.click('#btnResume', { force: true });
  ok(await page.evaluate(() => !__ss.play.paused), 'Resume continues the run');
  ok((await page.evaluate(() => __ss.perf.worst)) < 1200, 'no huge frame hitches so far');
  ok(page.errs.length === 0, 'no console errors ' + JSON.stringify(page.errs));
  await ctx.close();
}

// ---------------- settings take effect and persist ----------------
console.log('\n=== settings ===');
{
  const { ctx, page } = await open(393, 852);
  await page.evaluate(() => __ss.menu.skip());
  await page.waitForTimeout(100);
  await page.tap('#btnGear', { force: true });
  const clickSeg = (label, text) => page.evaluate(([l, t]) => { const g = document.querySelector(`[aria-label="${l}"]`); [...g.children].find((b) => b.textContent === t).click(); }, [label, text]);
  const clickSwitch = (label) => page.evaluate((l) => document.querySelector(`input[aria-label="${l}"]`).click(), label);
  await clickSeg('Colours', 'High contrast');
  await clickSwitch('Larger text');
  await clickSwitch('Left-handed layout');
  await clickSwitch('Reduce motion');
  await clickSwitch('Reduce screen shake');
  await clickSeg('Game speed', 'Slower');
  await clickSeg('Control style', 'Hold left / right');
  await page.evaluate(() => { const i = document.querySelector('input[aria-label="Master volume"]'); i.value = 0.3; i.dispatchEvent(new Event('input')); });
  await clickSwitch('Vibration');
  const eff = await page.evaluate(() => ({ pal: document.documentElement.dataset.palette, ui: getComputedStyle(document.documentElement).getPropertyValue('--ui').trim(), lefty: document.body.classList.contains('lefty'), rm: document.documentElement.classList.contains('rm'), fontPx: getComputedStyle(document.documentElement).fontSize, theme: document.querySelector('meta[name=theme-color]').content, bg: __ss.view.pal.bg }));
  ok(eff.pal === 'contrast' && eff.bg === '#000000' && eff.theme === '#000000', 'high contrast palette applied');
  ok(eff.ui === '1.2' && Math.abs(parseFloat(eff.fontPx) - 19.2) < 0.01, 'larger text applied ' + JSON.stringify(eff));
  ok(eff.lefty && eff.rm, 'left-handed and reduce motion applied');
  await page.tap('#btnSettingsDone', { force: true });
  const corner = await page.evaluate(() => document.getElementById('btnGear').getBoundingClientRect().left);
  ok(corner < 40, 'left-handed moves the corner button to the left');
  await page.click('#btnPlay', { force: true });
  const sp = await page.evaluate(() => { const g = __ss.play.game; return { fs: g.fallSpeed, mul: g.speedMul, calm: __ss.play.fx.calm, noShake: __ss.play.fx.noShake }; });
  ok(sp.mul === 0.65 && sp.calm && sp.noShake, 'game speed 65%, reduced motion and no-shake reach the game');
  // tap mode: hold right half then left half
  await page.evaluate(() => __ss.play.game.ship.x = __ss.play.game.ship.targetX = 180);
  await page.mouse.move(350, 600); await page.mouse.down(); await page.waitForTimeout(350);
  const xr = await page.evaluate(() => __ss.play.game.ship.x);
  await page.mouse.up();
  await page.mouse.move(40, 600); await page.mouse.down(); await page.waitForTimeout(350);
  const xl = await page.evaluate(() => __ss.play.game.ship.x);
  await page.mouse.up();
  ok(xr > 180 + 60, `hold-right moves ship right (${xr.toFixed(0)})`);
  ok(xl < xr - 60, `hold-left moves ship left (${xl.toFixed(0)})`);
  // slow option really slows blocks
  const v = await page.evaluate(() => { const g = __ss.play.game; const a = g.fallSpeed; g.speedMul = 1; const bb = g.fallSpeed; g.speedMul = 0.65; return [a, bb]; });
  ok(near(v[0] / v[1], 0.65, 0.001), 'slow mode scales fall speed by 0.65');
  // reload: settings persist
  await page.reload({ waitUntil: 'load' });
  const persisted = await page.evaluate(() => ({ s: __ss.store.settings, pal: document.documentElement.dataset.palette, rm: document.documentElement.classList.contains('rm') }));
  ok(persisted.s.palette === 'contrast' && persisted.s.largeText && persisted.s.leftHanded && persisted.s.reduceMotion && persisted.s.reduceShake && persisted.s.gameSpeed === 0.65 && persisted.s.controlMode === 'tap' && Math.abs(persisted.s.masterVol - 0.3) < 0.01 && persisted.s.haptics === false, 'all settings persist after reload');
  ok(persisted.pal === 'contrast' && persisted.rm, 'persisted settings are applied on boot');
  ok(await page.evaluate(() => __ss.menu.mode) === 'home', 'reduce motion skips the loading animation');
  ok(page.errs.length === 0, 'no console errors ' + JSON.stringify(page.errs));
  await ctx.close();
}

// ---------------- best score, daily, stats, welcome back, offline ----------------
console.log('\n=== scores, daily, stats ===');
{
  const { ctx, page } = await open(393, 852);
  await skipIntroAndPlay(page);
  const die = (score, prev) => page.evaluate(([s, p]) => { const g = __ss.play.game; g.digits.length = 0; g.score = s; g.debugDrop('5', g.ship.x, g.shipY - 30); g.update(0.02); return true; }, [score, prev]).then(() => page.waitForTimeout(1000));
  await die(12);
  let d = await page.evaluate(() => ({ best: __ss.store.best, head: resHead.textContent, last: __ss.store.lastScore }));
  ok(d.best === 12 && d.last === 12, 'first run saves best 12 (message: ' + d.head + ')');
  await page.mouse.click(200, 400); await page.waitForTimeout(80);
  await die(9);
  d = await page.evaluate(() => ({ msg: resMsg.textContent, head: resHead.textContent, best: __ss.store.best }));
  ok(d.msg === '3 points off your best!' && d.best === 12, `near-miss text: "${d.msg}"`);
  await page.mouse.click(200, 400); await page.waitForTimeout(80);
  await die(15);
  d = await page.evaluate(() => ({ head: resHead.textContent, card: resCard.className, best: __ss.store.best, msg: resMsg.textContent, badges: resBadges.textContent }));
  ok(d.head === 'NEW BEST!' && d.best === 15 && /best/.test(d.card), `NEW BEST celebration: "${d.msg}", chips: ${d.badges}`);
  // go menu: home shows last + best
  await page.tap('#btnMenu', { force: true }); await page.waitForTimeout(150);
  d = await page.evaluate(() => ({ last: hLast.textContent, best: hBest.textContent }));
  ok(d.last === '15' && d.best === '15', 'home shows last score and best');
  // daily
  await page.click('#btnDaily', { force: true }); await page.waitForTimeout(100);
  const seed = await page.evaluate(() => [__ss.play.game.seed, __ss.play.game.daily]);
  ok(seed[1] === true && seed[0] === seedFromKey(dateKey()), 'daily run uses the date seed');
  const layout1 = await page.evaluate(() => { const g = __ss.play.game; return g.spark.x; });
  await die(30);
  d = await page.evaluate(() => ({ best: __ss.store.best, db: __ss.store.dailyBest(), tag: resTag.textContent }));
  ok(d.best === 15 && d.db === 30 && d.tag === 'DAILY RUN', 'daily has its own best; normal best unchanged');
  await page.mouse.click(200, 400); await page.waitForTimeout(80);
  const layout2 = await page.evaluate(() => __ss.play.game.spark.x);
  ok(near(layout1, layout2, 0.0001), 'restarting the daily replays the same layout');
  await page.evaluate(() => __ss.play.paused = false);
  await die(5);
  await page.tap('#btnMenu', { force: true }); await page.waitForTimeout(100);
  // stats screen
  await page.tap('#btnStats', { force: true }); await page.waitForTimeout(200);
  const stats = await page.evaluate(() => ({ bars: document.querySelectorAll('.recent .bar').length, text: statsBody.textContent, on: document.querySelectorAll('.badge.on').length }));
  ok(stats.bars === 5 && /Total runs/i.test(stats.text) && /Average/i.test(stats.text), `stats list recent runs (${stats.bars}), total runs and average`);
  ok(stats.on >= 3, `badges unlocked locally (${stats.on})`);
  await page.tap('#btnStatsDone', { force: true });
  // welcome back after days away
  await page.evaluate(() => { __ss.store.data.lastPlayed = Date.now() - 5 * 86400000; __ss.store.save(); });
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(100);
  await page.evaluate(() => __ss.menu.skip()); await page.waitForTimeout(100);
  ok(/Welcome back/.test(await page.evaluate(() => welcome.textContent)), 'welcome-back line after days away');
  // corrupt storage does not break boot
  await page.evaluate(() => localStorage.setItem('scorestorm.v1', '{oops')); await page.reload({ waitUntil: 'load' });
  ok(await page.evaluate(() => __ss.store.best === 0 && !!__ss.menu), 'corrupt save falls back to defaults');
  // offline
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForTimeout(1200);
  const cached = await page.evaluate(async () => (await caches.keys()).length > 0 && (await (await caches.open((await caches.keys())[0])).keys()).length);
  ok(cached > 20, `service worker cached ${cached} files`);
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'load' }).catch(() => {});
  await page.waitForTimeout(500);
  const offline = await page.evaluate(() => !!window.__ss && __ss.menu.mode);
  ok(offline, 'loads with no network');
  await page.evaluate(() => __ss.menu.skip()); await page.waitForTimeout(80);
  await page.click('#btnPlay', { force: true }); await page.waitForTimeout(200);
  ok((await st(page)).state === 'play', 'plays offline');
  ok(page.errs.length === 0, 'no console errors ' + JSON.stringify(page.errs));
  await ctx.close();
}

// ---------------- performance ----------------
console.log('\n=== performance ===');
{
  const { ctx, page } = await open(430, 932);
  await skipIntroAndPlay(page);
  const perf = await page.evaluate(async () => {
    const g = __ss.play.game;
    g.score = 60; g.prevBest = 0;
    __ss.perf.frames = 0; __ss.perf.sum = 0; __ss.perf.worst = 0; __ss.perf.upd = 0; __ss.perf.ren = 0;
    const t0 = performance.now();
    let i = 0;
    while (performance.now() - t0 < 6000) {
      if (g.state !== 'play') g.reset();
      // keep the sky busy: a big roll-over every half second, and a steered ship that never dies
      if (i++ % 30 === 0) { g.score = 99; g.spawnSpark(); g.ship.x = g.ship.targetX = g.spark.x; g.update(0.02); g.score = 60; }
      g.digits = g.digits.filter((d) => Math.abs(d.x - g.ship.x) > 80 || d.y < 0);
      await new Promise((r) => requestAnimationFrame(r));
    }
    return { frames: __ss.perf.frames, avg: __ss.perf.sum / __ss.perf.frames, worst: __ss.perf.worst, upd: __ss.perf.upd / __ss.perf.frames, ren: __ss.perf.ren / __ss.perf.frames, particles: __ss.play.fx.p.length, digits: g.digits.length };
  });
  console.log('  perf', JSON.stringify(perf));
  ok(perf.upd + perf.ren < 8, `CPU cost per frame ${(perf.upd + perf.ren).toFixed(1)} ms (update ${perf.upd.toFixed(2)} + draw ${perf.ren.toFixed(2)}); headless pacing ${(1000 / perf.avg).toFixed(0)} fps; ${perf.digits} blocks`);
  await ctx.close();
}
await b.close(); srv.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
