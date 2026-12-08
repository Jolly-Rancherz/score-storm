// Frame-time, tap-latency and audio-pop checks in WebKit at the three phone widths. Usage: node tests/perf.mjs [seconds per width]
import { createRequire } from 'node:module';
const require = createRequire('/workspace/cookbook/tools/');
const { webkit } = require('playwright');
import { serve } from '../tools/serve.mjs';

const SECS = +(process.argv[2] ?? 45);
const srv = await serve(8125);
const b = await webkit.launch();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };
const pct = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];

for (const [w, h] of [[360, 740], [393, 852], [430, 932]]) {
  console.log(`\n=== ${w}x${h}: ${SECS} s of play ===`);
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://localhost:8125/', { waitUntil: 'load' });
  await page.evaluate(() => __ss.menu.skip()); await page.waitForTimeout(900);
  await page.click('#btnPlay', { force: true }); await page.waitForTimeout(200);
  // an expert bot plays on and on: when it dies the run restarts through the real retry path, and every 3rd run starts deep
  await page.evaluate(async () => { const { Bot } = await import('/tools/bot.mjs'); __ss.bot = Bot; __ss.play.auto = new Bot('expert', 7); });
  const r = await page.evaluate(async (secs) => {
    const frames = [], work = [], P = __ss.perf; let last = performance.now(), u0 = P.upd + P.ren, runs = 1, tapLat = [];
    const t0 = last;
    while (performance.now() - t0 < secs * 1000) {
      await new Promise((res) => requestAnimationFrame(res));
      const now = performance.now(); frames.push(now - last); last = now;
      const u = P.upd + P.ren; work.push(u - u0); u0 = u;
      const g = __ss.play.game;
      if (g.state !== 'play' && g.deadT > 0.9) { __ss.play.restart(); runs++; if (runs % 3 === 0) g.addScore(g.nextTierAt * 0 + 260); __ss.play.auto = new __ss.bot(['expert', 'skilled', 'average'][runs % 3], runs); }
      if (frames.length % 90 === 0 && g.state === 'play') {   // tap latency: the hop must be applied inside the pointer event itself
        const el = document.getElementById('stage'), rc = el.getBoundingClientRect();
        const before = g.lastTap, t = performance.now();
        __ss.play.onPointerDown({ pointerId: 5, clientX: rc.left + 40, clientY: rc.top + 300, preventDefault() {}, stopPropagation() {} });
        tapLat.push({ ms: performance.now() - t, applied: g.lastTap !== before || g.ball.vy < -200 });
      }
    }
    return { frames, work, runs, tapLat, particles: __ss.play.fx.p.length, tier: __ss.play.game.tier };
  }, SECS);
  const f = r.frames.slice(10), wk = r.work.slice(10).filter((x) => x >= 0);
  const over = (a, t) => a.filter((x) => x > t).length;
  console.log(`  frames ${f.length}, runs ${r.runs}, frame ms: median ${pct(f, .5).toFixed(1)} p95 ${pct(f, .95).toFixed(1)} p99 ${pct(f, .99).toFixed(1)} worst ${Math.max(...f).toFixed(1)} | CPU ms/frame: median ${pct(wk, .5).toFixed(2)} p99 ${pct(wk, .99).toFixed(2)} worst ${Math.max(...wk).toFixed(2)} | tap handler worst ${Math.max(...r.tapLat.map((x) => x.ms)).toFixed(2)} ms`);
  ok(pct(f, .5) < 17.5 && pct(f, .95) < 20, `steady ~60 fps: median ${pct(f, .5).toFixed(1)} ms, p95 ${pct(f, .95).toFixed(1)} ms`);
  ok(over(f, 25) / f.length < 0.005 && over(f, 50) === 0, `no stutter: ${over(f, 25)} frames over 25 ms, ${over(f, 50)} over 50 ms (of ${f.length})`);
  ok(pct(wk, .99) < 8 && Math.max(...wk) < 16, `CPU work per frame stays far below the 16.7 ms budget (p99 ${pct(wk, .99).toFixed(2)}, worst ${Math.max(...wk).toFixed(2)} ms): no GC hitch`);
  ok(r.tapLat.length > 10 && r.tapLat.every((x) => x.applied && x.ms < 3), `taps apply instantly inside the touch event (worst ${Math.max(...r.tapLat.map((x) => x.ms)).toFixed(2)} ms, ${r.tapLat.length} taps)`);
  ok(r.particles < 400, `particle count stays bounded (${r.particles})`);
  ok(errs.length === 0, 'no console errors ' + JSON.stringify(errs.slice(0, 3)));
  await ctx.close();
}

// ---- audio pops: render every sound of every pack offline and look at the first and last samples -----------------------
console.log('\n=== audio: onset clicks and tail pops ===');
{
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 } }); const page = await ctx.newPage();
  await page.goto('http://localhost:8125/', { waitUntil: 'load' });
  const res = await page.evaluate(async () => {
    const { Sound } = await import('/js/audio.js'); const { SOUND_PACKS } = await import('/js/soundpacks.js');
    const out = [];
    const events = ['hop', 'bounce', 'graze', 'perfect', 'bit', 'shell', 'crack', 'death', 'newBest', 'tier', 'click'];
    for (const pack of SOUND_PACKS) for (const ev of events) {
      const store = { settings: { masterOn: true, masterVol: 1, sfxOn: true, sfxVol: 1, musicOn: false, musicVol: 0 }, on() {} };
      const RealAC = window.AudioContext; const SR = 44100;
      window.AudioContext = function () { return new OfflineAudioContext(1, SR * 2.5, SR); };
      const s = new Sound(store); s.init(); window.AudioContext = RealAC;
      Object.defineProperty(s, 'live', { get: () => true });
      s.pack = pack;
      s.applyVolumes();
      try {
        if (ev === 'graze') s.graze('close', 1); else if (ev === 'perfect') s.graze('perfect', 3);
        else if (ev === 'bounce') s.bounce(1); else if (ev === 'bit') s.bit(1); else if (ev === 'shell') s.shell(1); else if (typeof s[ev] === 'function') s[ev](1);
      } catch (e) { out.push({ pack: pack.id, ev, err: String(e) }); continue; }
      const buf = await s.ctx.startRendering(); const d = buf.getChannelData(0);
      let peak = 0, maxJump = 0, first = -1; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); peak = Math.max(peak, a); if (first < 0 && a > 0.0005) first = i; if (i && Math.abs(d[i] - d[i - 1]) > maxJump) maxJump = Math.abs(d[i] - d[i - 1]); }
      const onset = first < 0 ? 0 : Math.max(...Array.from(d.slice(first, first + 12), Math.abs));
      let tail = 0; for (let i = d.length - 2000; i < d.length; i++) tail = Math.max(tail, Math.abs(d[i]));
      out.push({ pack: pack.id, ev, peak, maxJump, onset, tail, silent: first < 0 });
    }
    return out;
  });
  const errs = res.filter((x) => x.err), sounded = res.filter((x) => !x.err && !x.silent);
  console.log(`  rendered ${res.length} sounds (${sounded.length} audible)`, errs.length ? JSON.stringify(errs.slice(0, 3)) : '');
  ok(errs.length === 0 && sounded.length > 60, 'every sound renders');
  const clip = sounded.filter((x) => x.peak > 1.0), tail = sounded.filter((x) => x.tail > 0.002), jump = sounded.filter((x) => x.maxJump > 0.35);
  ok(clip.length === 0, `nothing clips (loudest ${Math.max(...sounded.map((x) => x.peak)).toFixed(2)})`);
  ok(tail.length === 0, `every sound fades to silence, no pop at the end (${tail.slice(0, 3).map((x) => x.pack + '/' + x.ev + ' ' + x.tail.toFixed(4)).join(', ')})`);
  ok(jump.length === 0, `no sample-to-sample jump above 0.35, i.e. no click (${jump.slice(0, 4).map((x) => x.pack + '/' + x.ev + ' ' + x.maxJump.toFixed(2)).join(', ')})`);
  await ctx.close();
}
await b.close(); srv.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
