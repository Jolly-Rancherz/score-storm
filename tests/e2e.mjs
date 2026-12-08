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
const OLD = { v: 1, best: 42, runs: 23, settings: { palette: 'contrast', gameSpeed: 0.8, musicOn: false }, stats: { sparks: 480, hot: 12, near: 31, time: 1830, bestChain: 9, bestTime: 112, totalScore: 640 }, badges: { first: 1, s10: 1, chain5: 1 }, daily: { key: '', best: 0 }, dailyRuns: 2, lastPlayed: Date.now() - 3600000, recent: [31, 12, 42].map((s) => ({ s, d: false, t: 0 })) };

async function open(w, h, save = null) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.errs = [];
  page.on('pageerror', (e) => page.errs.push('pageerror ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errs.push(m.text()); });
  if (save) await page.addInitScript((s) => { if (!localStorage.getItem('scorestorm.v1')) localStorage.setItem('scorestorm.v1', JSON.stringify(s)); }, save);
  await page.goto(URL, { waitUntil: 'load' });
  return { ctx, page };
}
const st = (page) => page.evaluate(() => ({ state: __ss.play.game?.state, score: __ss.play.game?.score, scene: __ss.scene }));
async function drag(page, fromX, toX, y = 600, steps = 8) {
  await page.mouse.move(fromX, y); await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(fromX + ((toX - fromX) * i) / steps, y);
  await page.mouse.up();
}
async function skipIntroAndPlay(page, daily = false) {
  await page.evaluate(() => __ss.menu.skip());
  await page.waitForTimeout(900);
  await page.click(daily ? '#btnDaily' : '#btnPlay', { force: true });
  await page.waitForTimeout(150);
}
async function bot(page, skill, seed = 3) {
  await page.evaluate(async ([skill, seed]) => {
    const { Bot } = await import('/tools/bot.mjs');
    __ss.play.auto = new Bot(skill, seed);
  }, [skill, seed]);
}
// die on the spot, with a chosen score and best
const die = (page, score, prev = 0, extra = {}) => page.evaluate(([s, p, ex]) => {
  const pl = __ss.play, g = pl.game; pl.auto = null; Object.assign(g, { score: s, prevBest: p, best: p }, ex);
  g.ball.shells = 0; g.debugHit(); pl.update(0.02);
}, [score, prev, extra]).then(() => page.waitForTimeout(1000));

for (const [w, h] of [[393, 852], [430, 932], [360, 740]]) {
  console.log(`\n=== viewport ${w}x${h} ===`);
  const { ctx, page } = await open(w, h);
  ok(await page.evaluate(() => __ss.menu.mode) === 'intro', 'loading animation starts');
  await page.mouse.click(w / 2, h / 2);
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => __ss.menu.mode) === 'home', 'tap skips the loading animation (through the shell burst)');
  await page.waitForTimeout(200);
  const lay = await page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, play: r('#btnPlay'), board: r('#scoreboard'), daily: r('#btnDaily'), tb: parseFloat(getComputedStyle(document.getElementById('stage')).getPropertyValue('--tb')), welcome: r('#welcome') };
  });
  ok(lay.sw <= lay.iw, 'no horizontal overflow');
  ok(lay.play.bottom <= h && lay.daily.bottom <= h && lay.play.width > 200, 'PLAY and row fit on screen, PLAY is big');
  ok(lay.board.top >= lay.tb, 'scoreboard sits below the title');
  ok(lay.welcome.bottom < lay.play.top - 8, 'welcome line does not touch PLAY');
  ok(lay.play.top > h * 0.55, 'PLAY is in the thumb zone (lower half)');

  await skipIntroAndPlay(page);
  let s = await st(page);
  ok(s.scene === 'play' && s.state === 'play', 'Play starts a run instantly');
  const info = await page.evaluate(() => ({ x: __ss.play.game.ball.x, scale: __ss.view.scale, H: __ss.play.game.H, sy: __ss.play.game.shipY, cy: __ss.play.game.counterY }));
  ok(info.sy > 150 && info.sy < info.H * 0.45 && info.cy > 20 && info.cy < 90, `orb row (${info.sy.toFixed(0)}) and counter row (${info.cy.toFixed(0)}) sit on screen in a ${info.H.toFixed(0)}-high world`);
  // one tap anywhere is a hop; the pause button is not a tap
  const hop = await page.evaluate(() => { const g = __ss.play.game; return g.lastTap; });
  await page.mouse.click(w * 0.3, h * 0.7); await page.waitForTimeout(30);
  const hop2 = await page.evaluate(() => { const g = __ss.play.game; return { t: g.lastTap, vy: g.ball.vy }; });
  ok(hop2.t > hop && hop2.vy < 0, `a tap makes the ball hop (vy ${hop2.vy.toFixed(0)})`);
  await page.tap('#btnPause', { force: true }); await page.waitForTimeout(60);
  const hop3 = await page.evaluate(() => ({ t: __ss.play.game.lastTap, paused: __ss.play.paused }));
  ok(hop3.paused && hop3.t === hop2.t, 'tapping pause pauses without a hop');
  await page.click('#btnResume', { force: true });
  await page.keyboard.press('Space'); await page.waitForTimeout(30);
  ok(await page.evaluate((t) => __ss.play.game.lastTap > t, hop2.t), 'space bar hops too');
  // hold to charge: the ring fills while a thumb is down, and letting go gives the big jump
  await page.mouse.move(w * 0.3, h * 0.7); await page.waitForTimeout(260);   // let the last hop's anti-mash window pass
  await page.mouse.down(); await page.waitForTimeout(160);
  const mid = await page.evaluate(() => { const g = __ss.play.game; return { c: g.charging, ch: g.charge }; });
  await page.waitForTimeout(500);
  const fullc = await page.evaluate(() => { const g = __ss.play.game; return { c: g.charging, ch: g.charge }; });
  await page.mouse.up(); await page.waitForTimeout(20);
  const big = await page.evaluate(() => { const g = __ss.play.game; return { c: g.charging, vy: g.ball.vy }; });
  ok(mid.c && mid.ch > 0 && mid.ch < 1 && fullc.ch === 1 && !big.c && big.vy < -430, `holding charges (${mid.ch.toFixed(2)} then ${fullc.ch}) and letting go makes the big jump (vy ${big.vy.toFixed(0)})`);
  await page.mouse.down(); await page.waitForTimeout(120);
  await page.evaluate(() => __ss.pause()); await page.mouse.up(); await page.waitForTimeout(30);
  ok(await page.evaluate(() => !__ss.play.game.charging && __ss.play.paused), 'pausing mid-charge cancels the charge');
  await page.click('#btnResume', { force: true });

  // real play with bots: the HUD, gems and effects all render, nothing throws
  await page.evaluate(() => __ss.play.restart());
  await bot(page, 'skilled', 11);
  await page.waitForTimeout(6500);
  const live = await page.evaluate(() => { const g = __ss.play.game; return { state: g.state, score: g.score, t: g.time, bits: g.bits, shells: g.shellsEarned }; });
  ok(live.t > 3 || live.state === 'dead', `a bot-driven run progresses (t=${live.t.toFixed(1)}s, score ${live.score}, bits ${live.bits}, shells ${live.shells})`);
  ok(live.shells >= 1, 'the bot grew a shell from a glow bit');

  // death, result text and restart
  await page.evaluate(() => { const p = __ss.play; if (p.game.state === 'dead') p.restart(); });
  await die(page, 17, 20, { grazes: 9, perfects: 2, bestMult: 3, tier: 2, shellsEarned: 4 });
  s = await st(page);
  ok(s.state === 'dead', 'a spike with no shell ends the run');
  const res = await page.evaluate(() => ({ vis: !document.getElementById('result').hidden, head: resHead.textContent, msg: resMsg.textContent, sub: resSub.textContent, hl: resHl.textContent, next: resNext.textContent, score: resScore.textContent }));
  ok(res.vis && res.head === 'SO CLOSE!' && res.msg === '3 off your best', `result: "${res.head}" / "${res.msg}"`);
  ok(/Level 2 · 8 more for Level 3/.test(res.sub), `level progress: "${res.sub}"`);
  ok(/×3/.test(res.hl) && /4shells/.test(res.hl) && /2perfects/.test(res.hl), `highlights: ${res.hl}`);
  ok(/Next badge/.test(res.next), `next badge line: "${res.next}"`);
  ok(res.score === '17', 'score shown and run saved');
  const rest = await page.evaluate(() => { const t0 = performance.now(); const r = document.getElementById('stage').getBoundingClientRect(); __ss.play.onPointerDown({ pointerId: 77, clientX: r.left + 100, clientY: 400 }); return { ms: performance.now() - t0, state: __ss.play.game.state, vis: !document.getElementById('result').hidden, score: __ss.play.game.score }; });
  ok(await page.evaluate(() => !document.getElementById('hud').hidden && document.getElementById('btnPause').getBoundingClientRect().width > 0), 'pause button is back after restarting');
  ok(rest.state === 'play' && !rest.vis && rest.score === 0 && rest.ms < 30, `one tap restarts instantly (${rest.ms.toFixed(1)} ms)`);
  const guard = await page.evaluate(() => {
    const p = __ss.play, r = document.getElementById('stage').getBoundingClientRect();
    p.onPointerDown({ pointerId: 5, clientX: r.left + 150, clientY: 500 });
    const g = p.game; g.ball.shells = 0; g.debugHit(); p.update(0.05);
    const dead = g.state;
    p.onPointerDown({ pointerId: 5, clientX: r.left + 150, clientY: 500 });
    const still = g.state;
    p.onPointerUp({ pointerId: 5 });
    p.onPointerDown({ pointerId: 6, clientX: r.left + 150, clientY: 500 });
    return [dead, still, g.state];
  });
  ok(guard[0] === 'dead' && guard[1] === 'dead' && guard[2] === 'play', 'a thumb already down at death does not skip the result; a fresh tap restarts');
  // events: tiers, milestones, the instant best
  const ev = await page.evaluate(() => {
    const g = __ss.play.game; g.prevBest = 30; g.best = 30;
    g.score = 9; g.addScore(1); const a = g.drain().map((e) => e.type); const t1 = g.tier;
    g.score = 28; g.addScore(3); const c = g.drain().map((e) => e.type);
    return { a, c, tier: t1 };
  });
  ok(ev.a.includes('tier') && ev.tier === 2, 'reaching 10 starts Level 2 ' + JSON.stringify(ev));
  ok(ev.c.includes('beat') && ev.c.includes('milestone'), 'passing your best fires the instant NEW BEST (and the 25 milestone here)');
  await page.evaluate(() => __ss.play.restart());
  // --- pause
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  ok(await page.evaluate(() => __ss.play.paused && !document.getElementById('pause').hidden), 'pause when the app goes to the background');
  const frozen = await page.evaluate(async () => { const g = __ss.play.game; const t = g.time; await new Promise((r) => setTimeout(r, 300)); return t === g.time; });
  ok(frozen, 'game time is frozen while paused');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.click('#btnResume', { force: true });
  ok(await page.evaluate(() => !__ss.play.paused), 'Resume continues the run');
  ok((await page.evaluate(() => __ss.perf.worst)) < 1200, 'no huge frame hitches so far');
  ok(page.errs.length === 0, 'no console errors ' + JSON.stringify(page.errs));
  await ctx.close();
}

// ---------------- 0.1 save upgrades cleanly ----------------
console.log('\n=== upgrade from a 0.1.0 save ===');
{
  const { ctx, page } = await open(393, 852, OLD);
  await page.evaluate(() => __ss.menu.skip()); await page.waitForTimeout(900);
  const d = await page.evaluate(() => ({ best: hBest.textContent, d: JSON.parse(localStorage.getItem('scorestorm.v1')), pal: document.documentElement.dataset.palette }));
  ok(d.best === '0' && d.d.v === 4 && d.d.legacyBest === 42 && d.d.runs === 23 && d.d.stats.time === 1830 && d.d.badges.first === 1, 'old best moved to legacyBest; runs, time and badges kept');
  ok(d.pal === 'contrast', 'old settings still apply');
  await page.tap('#btnStats', { force: true }); await page.waitForTimeout(200);
  ok(/earlier versions \(42\)/.test(await page.evaluate(() => statsBody.textContent)), 'stats screen explains the fresh scores and keeps the old best');
  await page.tap('#btnStatsDone', { force: true });
  await page.click('#btnPlay', { force: true }); await page.waitForTimeout(100);
  await die(page, 14, 0, { grazes: 4, perfects: 1, bestMult: 3, tier: 1 });
  const e = await page.evaluate(() => ({ head: resHead.textContent, saved: JSON.parse(localStorage.getItem('scorestorm.v1')) }));
  ok(e.saved.best === 14 && e.saved.runs === 24 && e.saved.legacyBest === 42 && e.saved.stats.grazes === 4, 'new run saves on the new scale without losing anything: ' + e.head);
  ok(page.errs.length === 0, 'no console errors ' + JSON.stringify(page.errs));
  await ctx.close();
}

// ---------------- settings take effect and persist ----------------
console.log('\n=== settings ===');
{
  const { ctx, page } = await open(393, 852);
  await page.evaluate(() => __ss.menu.skip());
  await page.waitForTimeout(900);
  await page.tap('#btnGear', { force: true });
  const clickSeg = (label, text) => page.evaluate(([l, t]) => { const g = document.querySelector(`[aria-label="${l}"]`); [...g.children].find((b) => b.textContent === t).click(); }, [label, text]);
  const clickSwitch = (label) => page.evaluate((l) => document.querySelector(`input[aria-label="${l}"]`).click(), label);
  await clickSeg('Colours', 'High contrast');
  await clickSwitch('Larger text');
  await clickSwitch('Left-handed layout');
  await clickSwitch('Reduce motion');
  await clickSwitch('Reduce screen shake');
  await clickSeg('Game speed', 'Slower');
  await page.evaluate(() => { const i = document.querySelector('input[aria-label="Master volume"]'); i.value = 0.3; i.dispatchEvent(new Event('input')); });
  await clickSwitch('Vibration');
  const eff = await page.evaluate(() => ({ pal: document.documentElement.dataset.palette, ui: getComputedStyle(document.documentElement).getPropertyValue('--ui').trim(), lefty: document.body.classList.contains('lefty'), rm: document.documentElement.classList.contains('rm'), fontPx: getComputedStyle(document.documentElement).fontSize, theme: document.querySelector('meta[name=theme-color]').content, bg: __ss.view.pal.bg }));
  ok(eff.pal === 'contrast' && eff.bg === '#000000' && eff.theme === '#000000', 'high contrast palette applied');
  ok(eff.ui === '1.2' && Math.abs(parseFloat(eff.fontPx) - 19.2) < 0.01, 'larger text applied');
  ok(eff.lefty && eff.rm, 'left-handed and reduce motion applied');
  await page.tap('#btnSettingsDone', { force: true });
  await page.click('#btnPlay', { force: true });
  const sp = await page.evaluate(() => { const g = __ss.play.game; return { mul: g.speedMul, calm: __ss.play.fx.calm, noShake: __ss.play.fx.noShake }; });
  ok(sp.mul === 0.65 && sp.calm && sp.noShake, 'game speed 65%, reduced motion and no-shake reach the game');
  const vy0 = await page.evaluate(() => __ss.play.game.ball.vy);
  await page.mouse.click(200, 600); await page.waitForTimeout(30);
  const tr = await page.evaluate(() => __ss.play.game.ball.vy);
  ok(tr < vy0 - 200, `a tap is a hop (${vy0.toFixed(0)} → ${tr.toFixed(0)})`);
  // slow mode really gives you more time: the first wall bounce comes later
  const arr = await page.evaluate(() => { const g = __ss.play.game; const run = (m) => { const q = new g.constructor({ H: 780, seed: 4, speedMul: m }); for (let i = 0; i < 2400 && q.bounces === 0; i++) q.step(1 / 120); return q.realTime; }; return [run(1), run(0.65)]; });
  ok(arr[1] > arr[0] * 1.3, `slow mode gives more time (${arr[0].toFixed(2)} s vs ${arr[1].toFixed(2)} s to the first bounce)`);
  await page.reload({ waitUntil: 'load' });
  const persisted = await page.evaluate(() => ({ s: __ss.store.settings, pal: document.documentElement.dataset.palette, rm: document.documentElement.classList.contains('rm') }));
  ok(persisted.s.palette === 'contrast' && persisted.s.largeText && persisted.s.leftHanded && persisted.s.reduceMotion && persisted.s.reduceShake && persisted.s.gameSpeed === 0.65 && Math.abs(persisted.s.masterVol - 0.3) < 0.01 && persisted.s.haptics === false, 'all settings persist after reload');
  ok(persisted.pal === 'contrast' && persisted.rm, 'persisted settings are applied on boot');
  const rmIntro = await page.evaluate(() => __ss.menu.mode);
  await page.waitForTimeout(3500);
  ok(rmIntro === 'intro' && await page.evaluate(() => __ss.menu.mode) === 'home', 'reduce motion still shows the calm loading animation, then home');
  ok(page.errs.length === 0, 'no console errors ' + JSON.stringify(page.errs));
  await ctx.close();
}

// ---------------- best score, daily, stats, welcome back, offline ----------------
console.log('\n=== scores, daily, stats ===');
{
  const { ctx, page } = await open(393, 852);
  await skipIntroAndPlay(page);
  await die(page, 12, 0);
  let d = await page.evaluate(() => ({ best: __ss.store.best, head: resHead.textContent, last: __ss.store.lastScore }));
  ok(d.best === 12 && d.last === 12, 'first run saves best 12 (message: ' + d.head + ')');
  await page.mouse.click(200, 400); await page.waitForTimeout(80);
  await die(page, 9, 12);
  d = await page.evaluate(() => ({ msg: resMsg.textContent, best: __ss.store.best }));
  ok(d.msg === '3 off your best' && d.best === 12, `near-miss text: "${d.msg}"`);
  await page.mouse.click(200, 400); await page.waitForTimeout(80);
  await die(page, 15, 12);
  d = await page.evaluate(() => ({ head: resHead.textContent, card: resCard.className, best: __ss.store.best, msg: resMsg.textContent, badges: resBadges.textContent }));
  ok(d.head === 'NEW BEST!' && d.best === 15 && /best/.test(d.card), `NEW BEST celebration: "${d.msg}", chips: ${d.badges}`);
  await page.tap('#btnMenu', { force: true }); await page.waitForTimeout(150);
  d = await page.evaluate(() => ({ last: hLast.textContent, best: hBest.textContent }));
  ok(d.last === '15' && d.best === '15', 'home shows last score and best');
  await page.click('#btnDaily', { force: true }); await page.waitForTimeout(100);
  const seed = await page.evaluate(() => [__ss.play.game.seed, __ss.play.game.daily]);
  ok(seed[1] === true && seed[0] === seedFromKey(dateKey()), 'daily run uses the date seed');
  const lay = () => page.evaluate(() => { const g = __ss.play.game; g.reset(g.seed); for (let i = 0; i < 40; i++) g.step(1 / 60); return g.segs[-1][0].y0 + g.segs[1][0].y1 * 7 + g.bitList[1].x; });
  const layout1 = await lay();
  await die(page, 30, 0);
  d = await page.evaluate(() => ({ best: __ss.store.best, db: __ss.store.dailyBest(), tag: resTag.textContent }));
  ok(d.best === 15 && d.db === 30 && d.tag === 'DAILY RUN', 'daily has its own best; normal best unchanged');
  await page.mouse.click(200, 400); await page.waitForTimeout(80);
  ok(near(layout1, await lay(), 0.0001), 'restarting the daily replays the same layout');
  await page.evaluate(() => __ss.play.paused = false);
  await die(page, 5, 30);
  await page.tap('#btnMenu', { force: true }); await page.waitForTimeout(100);
  await page.tap('#btnStats', { force: true }); await page.waitForTimeout(200);
  const stats = await page.evaluate(() => ({ bars: document.querySelectorAll('.recent .bar').length, text: statsBody.textContent, on: document.querySelectorAll('.badge.on').length }));
  ok(stats.bars === 5 && /Total runs/i.test(stats.text) && /Average/i.test(stats.text) && /Glow bits/.test(stats.text) && /Shells grown/.test(stats.text) && /Best combo/.test(stats.text), `stats list recent runs (${stats.bars}), totals and shell stats`);
  ok(stats.on >= 2, `badges unlocked locally (${stats.on})`);
  await page.tap('#btnStatsDone', { force: true });
  await page.evaluate(() => { __ss.store.data.lastPlayed = Date.now() - 5 * 86400000; __ss.store.save(); });
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(100);
  await page.evaluate(() => __ss.menu.skip()); await page.waitForTimeout(900);
  ok(/Welcome back/.test(await page.evaluate(() => welcome.textContent)), 'welcome-back line after days away');
  await page.evaluate(() => localStorage.setItem('scorestorm.v1', '{oops')); await page.reload({ waitUntil: 'load' });
  ok(await page.evaluate(() => __ss.store.best === 0 && !!__ss.menu), 'corrupt save falls back to defaults');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForTimeout(1200);
  const cached = await page.evaluate(async () => (await caches.keys()).length > 0 && (await (await caches.open((await caches.keys())[0])).keys()).length);
  ok(cached > 20, `service worker cached ${cached} files`);
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'load' }).catch(() => {});
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => !!window.__ss && __ss.menu.mode), 'loads with no network');
  await page.evaluate(() => __ss.menu.skip()); await page.waitForTimeout(900);
  await page.click('#btnPlay', { force: true }); await page.waitForTimeout(200);
  ok((await st(page)).state === 'play', 'plays offline');
  ok(page.errs.length === 0, 'no console errors ' + JSON.stringify(page.errs));
  await ctx.close();
}

// ---------------- performance: a busy late-game screen ----------------
console.log('\n=== performance ===');
{
  const { ctx, page } = await open(430, 932);
  await skipIntroAndPlay(page);
  await page.evaluate(async () => { const g = __ss.play.game; g.score = 700; g.tier = 8; });
  await bot(page, 'expert', 2);
  const perf = await page.evaluate(async () => {
    const g = __ss.play.game;
    __ss.perf.frames = 0; __ss.perf.sum = 0; __ss.perf.worst = 0; __ss.perf.upd = 0; __ss.perf.ren = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < 6000) {
      if (g.state !== 'play') { __ss.play.restart(); g.score = 700; g.tier = 8; }
      await new Promise((r) => requestAnimationFrame(r));
    }
    return { frames: __ss.perf.frames, avg: __ss.perf.sum / __ss.perf.frames, worst: __ss.perf.worst, upd: __ss.perf.upd / __ss.perf.frames, ren: __ss.perf.ren / __ss.perf.frames, particles: __ss.play.fx.p.length, spikes: g.segs[-1].length + g.segs[1].length };
  });
  console.log('  perf', JSON.stringify(perf));
  ok(perf.upd + perf.ren < 8, `CPU cost per frame ${(perf.upd + perf.ren).toFixed(1)} ms (update ${perf.upd.toFixed(2)} + draw ${perf.ren.toFixed(2)}); headless pacing ${(1000 / perf.avg).toFixed(0)} fps`);
  await ctx.close();
}
await b.close(); srv.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
