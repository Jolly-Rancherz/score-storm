// Loading animation and the home backdrop: a counter rolls 000 -> 999, the digits shatter and snap into the title.
import { glyphLines, drawLines, drawGlyph, sprite, blit } from './segments.js';
import { Ambient } from './ambient.js';

const TITLE = ['SHELL', 'FALL'];
const INTRO_LEN = 1.45;
const LOAD = 2.0;    // the loading sweep takes about 2 s
const BURST = 0.7;   // then the shell cracks open into the home screen
// percentage over the 2 s sweep: quick start, a breather, a surge, a small pause, then a snap to 100
const CURVE = [[0, 0], [0.3, 20], [0.55, 27], [0.95, 55], [1.2, 60], [1.6, 86], [1.85, 93], [2.0, 100]];
function curveAt(t) {
  for (let i = 1; i < CURVE.length; i++) {
    const [t1, p1] = CURVE[i], [t0, p0] = CURVE[i - 1];
    if (t <= t1) { const q = (t - t0) / (t1 - t0); return p0 + (p1 - p0) * (q * q * (3 - 2 * q)); }
  }
  return 100;
}
const ease = {
  out: (t) => 1 - Math.pow(1 - t, 3),
  back: (t) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
};
const FONT = 'ui-rounded, "SF Pro Rounded", system-ui, -apple-system, sans-serif';

export class MenuScene {
  constructor(app) {
    this.app = app;
    this.mode = 'intro';
    this.t = 0;
    this.done = false;
    this.flicker = { at: 2.2, letter: -1, t: 0 };
    this.px = 0; this.pxTarget = 0;
    this.amb = null;
    this.ambient = new Ambient();
    this.layout();
  }
  get s() { return this.app.store.settings; }

  start({ intro }) {
    this.mode = intro ? 'intro' : 'home';
    this.t = this.mode === 'intro' ? 0 : INTRO_LEN;
    this.done = this.mode === 'home';
    this.introUI = false;
    this.layout();
    this.buildAmbient();
    if (this.mode === 'home') this.app.ui.showHome();
  }
  skip() { if (this.mode === 'intro' && this.burst < 0) { this.pct = 100; this.curveT = LOAD; this.ringPop = [1, 1, 1]; this.burst = 0; this.makeShards(); } }
  finishIntro() { if (this.mode !== 'home') { this.mode = 'home'; this.app.ui.showHome(); } }

  /** Title geometry in screen pixels, shared by the animation and the resting title. */
  layout() {
    const v = this.app.view;
    const w = v.cssW, h = v.cssH;
    const cwid = Math.min(54, (w * 0.84) / 6.2);
    this.cw = cwid; this.gap = cwid * 0.3; this.ch = cwid * 1.7; this.thick = cwid * 0.17;
    this.rowW = TITLE.map((word) => word.length * this.cw + (word.length - 1) * this.gap);
    this.y1 = Math.max(v.safeTop + 40, h * 0.17);
    this.y2 = this.y1 + this.ch + this.cw * 0.7;
    this.titleBottom = this.y2 + this.ch;
    this.app.view.stage.style.setProperty('--tb', Math.round(this.titleBottom) + 'px');
    // target lines per letter
    this.letters = [];
    TITLE.forEach((word, row) => {
      [...word].forEach((c, i) => {
        const x = (w - this.rowW[row] - this.ch * 0.1) / 2 + i * (this.cw + this.gap), y = row ? this.y2 : this.y1;
        this.letters.push({ c, row, lines: glyphLines(c, x, y, this.cw, this.ch, { thick: this.thick }) });
      });
    });
    if (this.mode === 'intro' && !this.ready) this.buildIntro();   // re-layouts (resize) must not restart the loading sweep
  }

  buildIntro() {
    this.curveT = 0; this.curveStart = null; this.pct = 0; this.burst = -1; this.ringPop = [0, 0, 0]; this.snapFx = false;
    // honest readiness: the page's own load (fonts, images) and the offline cache being installed
    this.ready = { page: document.readyState === 'complete', sw: false };
    if (!this.ready.page) window.addEventListener('load', () => { this.ready.page = true; }, { once: true });
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.ready.then(() => { this.ready.sw = true; }).catch(() => { this.ready.sw = true; });
      setTimeout(() => { this.ready.sw = true; }, 6000);   // never hang on a service worker that fails to install
    } else this.ready.sw = true;
    // glow bits drifting up the shaft
    this.loadBits = Array.from({ length: 5 }, (_, i) => ({ x: 70 + ((i * 71) % 220), y: (i * 173) % 800, v: 18 + (i * 13) % 26, ph: i * 1.7 }));
    this.streaks = Array.from({ length: 14 }, (_, i) => ({ x: ((i * 97) % 340) + 10, len: 30 + ((i * 53) % 60), k: 0.7 + ((i * 29) % 10) / 10, o: (i * 211) % 1000 }));
    this.shards = [];
  }
  get assetsReady() { return this.ready.page && this.ready.sw; }

  buildAmbient() {
    const v = this.app.view;
    this.amb = [];
    for (let i = 0; i < 16; i++) {
      const d = 0.25 + Math.random() * 0.75;
      this.amb.push({
        ch: String(Math.floor(Math.random() * 10)), d, x: Math.random() * v.cssW, y: Math.random() * v.cssH,
        h: 34 + 110 * d * d, vy: 8 + 38 * d, col: i % 3 === 0 ? 'c' : 'p', ph: Math.random() * 6,
      });
    }
    this.amb.sort((a, b) => a.d - b.d);
  }

  onPointerDown() { if (this.mode === 'intro') this.skip(); }
  onPointerMove(e) { const r = this.app.view.stage.getBoundingClientRect(); this.pxTarget = ((e.clientX - r.left) / r.width - 0.5) * 2; }

  updateIntro(dt) {
    const calm = this.s.reduceMotion;
    if (this.burst < 0) {
      // wall-clock based, so the sweep takes ~2 s even when early frames are slow (clamped dt)
      const nowS = performance.now() / 1000;
      if (this.curveStart === undefined || this.curveStart === null) this.curveStart = nowS - dt;
      this.curveT = nowS - this.curveStart;
      let p = curveAt(Math.min(this.curveT, LOAD));
      // honest: hold just under 100 until everything is really loaded, then snap
      if (this.curveT >= LOAD && !this.assetsReady) p = Math.min(p, 96);
      this.pct = Math.max(this.pct, p);
      for (let i = 0; i < 3; i++) if (this.pct >= [33, 66, 100][i] - 0.01) this.ringPop[i] = Math.min(1, this.ringPop[i] + dt * 3.2);
      if (this.pct >= 100) { this.burst = 0; this.makeShards(); }
    } else {
      this.burst += dt;
      if (this.burst > (calm ? 0.3 : 0.18) && !this.introUI) { this.introUI = true; this.app.ui.showHome(true); }
      if (this.burst >= (calm ? 0.35 : BURST)) this.finishIntro();
    }
    for (const q of this.shards) { q.life -= dt; q.vy += 520 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; }
    this.shards = this.shards.filter((q) => q.life > 0);
  }
  makeShards() {
    const v = this.app.view, cx = v.cssW / 2, cy = this.ballY();
    const n = this.s.reduceMotion ? 0 : 46, cols = ['#FFD23F', '#5CFFB0', '#B98CFF', '#ffffff', '#19E6FF'];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3, sp = 180 + Math.random() * 320;
      this.shards.push({ x: cx + Math.cos(a) * 60, y: cy + Math.sin(a) * 60, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 16, size: 4 + Math.random() * 9, life: 0.5 + Math.random() * 0.3, max: 0.8, color: cols[i % cols.length] });
    }
  }
  ballY() { return this.app.view.cssH * 0.53; }

  update(dt) {
    this.t += dt;
    if (this.mode === 'intro') this.updateIntro(dt);
    if (!this.s.reduceMotion) for (const b of this.loadBits || []) { b.y -= b.v * dt; if (b.y < -30) b.y += this.app.view.cssH + 60; }
    this.px += (this.pxTarget - this.px) * (1 - Math.exp(-3 * dt));
    if (this.mode === 'home') {
      const calm = this.s.reduceMotion, v = this.app.view;
      if (!calm) {
        for (const a of this.amb) { a.y += a.vy * dt; if (a.y - a.h > v.cssH) { a.y = -a.h; a.x = Math.random() * v.cssW; a.ch = String(Math.floor(Math.random() * 10)); } }
        const f = this.flicker;
        f.at -= dt;
        if (f.at <= 0 && f.letter < 0) { f.letter = Math.floor(Math.random() * this.letters.length); f.t = 0; }
        if (f.letter >= 0) { f.t += dt; if (f.t > 0.42) { f.letter = -1; f.at = 2.4 + Math.random() * 3; } }
      }
    }
  }

  render() {
    const v = this.app.view, ctx = v.ctx, pal = v.pal;
    v.drawBackground(ctx, this.mode === 'home' && !this.s.reduceMotion ? this.t * 12 : 0, this.mode === 'intro' ? Math.min(1, this.t / 0.4) : 1);
    if (pal.map) {
      this.ambient.set(pal.map.ambient); this.ambient.update(1 / 60, this.s.reduceMotion);
      ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
      this.ambient.draw(ctx, v.cssW, v.cssH, this.s.reduceMotion ? 0 : this.t * 30 * v.scale, pal.map, this.s.reduceMotion, 0);
    }
    if (this.mode === 'intro') this.drawIntro(ctx, pal);
    else this.drawHome(ctx, pal);
  }

  colors(pal) { return [pal.player, pal.threat]; }

  /** The loading scene: the Shellfall shaft, spiked walls, drifting glow bits and speed lines, the wordmark up top,
   *  and a glowing outline ball in the middle that fills with liquid light from the bottom as the % climbs.
   *  Gold, mint and lavender shell rings trace in at 33 / 66 / 100 %, then the shell cracks open into the home screen. */
  drawIntro(ctx, pal) {
    const v = this.app.view, w = v.cssW, h = v.cssH, calm = this.s.reduceMotion;
    const sc = v.scale, WL = 26 * sc, WR = 334 * sc;   // the same shaft as gameplay (world is 360 wide)
    const cx = w / 2, cy = this.ballY();
    const burst = this.burst;
    const fade = burst >= 0 ? Math.min(1, burst / (calm ? 0.3 : 0.45)) : 0;   // loading extras fade out into home
    // speed lines rushing up
    if (!calm) {
      ctx.save(); ctx.strokeStyle = pal.player; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
      const span = h + 160;
      for (const q of this.streaks) {
        const y = h + 80 - ((((this.t * 90 * q.k) + q.o) % span) + span) % span;
        ctx.globalAlpha = (0.05 + 0.06 * q.k) * (1 - fade);
        ctx.beginPath(); ctx.moveTo(q.x * sc, y); ctx.lineTo(q.x * sc, y + q.len); ctx.stroke();
      }
      ctx.restore();
    }
    // neon walls with pink spikes
    const themed = !pal.solid && pal.map && pal.map.id !== 'neon';
    const spike = pal.solid ? pal.threat : themed ? pal.threat : '#FF2E93', edge = pal.solid ? pal.text : themed ? (pal.spikeHi || '#FF7DBE') : '#FF7DBE';
    ctx.save();
    ctx.fillStyle = pal.solid ? '#000' : (pal.wall || 'rgba(10,14,44,0.92)');
    ctx.fillRect(0, 0, WL, h); ctx.fillRect(WR, 0, w - WR, h);
    ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.globalAlpha = 0.8;
    if (!pal.solid) { ctx.shadowColor = spike; ctx.shadowBlur = 10; }
    ctx.beginPath(); ctx.moveTo(WL, 0); ctx.lineTo(WL, h); ctx.moveTo(WR, 0); ctx.lineTo(WR, h); ctx.stroke();
    ctx.restore();
    const tooth = 15 * sc, th = 30 * sc, off = calm ? 0 : (this.t * 40) % th;
    ctx.save();
    for (const side of [-1, 1]) {
      const x = side < 0 ? WL : WR;
      for (let y = -th + off - th; y < h + th; y += th) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - side * tooth, y + th / 2); ctx.lineTo(x, y + th); ctx.closePath();
        const gr = ctx.createLinearGradient(0, y, 0, y + th);
        gr.addColorStop(0, pal.solid ? spike : '#ff8cc6'); gr.addColorStop(0.5, spike); gr.addColorStop(1, pal.solid ? spike : '#8c0f4c');
        if (!pal.solid) { ctx.shadowColor = spike; ctx.shadowBlur = 9; }
        ctx.fillStyle = gr; ctx.fill(); ctx.shadowBlur = 0;
      }
    }
    ctx.restore();
    // glow bits drifting up
    for (const b of this.loadBits) {
      const x = b.x * sc + (calm ? 0 : Math.sin(this.t * 1.5 + b.ph) * 6), y = b.y;
      ctx.save(); ctx.globalAlpha = (0.55 + 0.35 * Math.sin(this.t * 4 + b.ph)) * (1 - fade);
      if (!pal.solid) { ctx.shadowColor = pal.spark; ctx.shadowBlur = 14; }
      ctx.beginPath(); ctx.moveTo(x, y - 11); ctx.lineTo(x + 8, y); ctx.lineTo(x, y + 11); ctx.lineTo(x - 8, y); ctx.closePath();
      ctx.fillStyle = pal.spark; ctx.fill(); ctx.strokeStyle = '#fff8c8'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
    }
    // wordmark: drawn where it rests on the home screen, so the hand-off is seamless
    this.drawTitle(ctx, pal, 1);

    // ---- the filling ball ------------------------------------------------------------------------
    const R0 = Math.min(46, w * 0.125), rings = [R0 + 16, R0 + 31, R0 + 46];
    const RING_COLS = pal.solid ? [pal.spark, '#FFFFFF', pal.warn] : ['#FFD23F', '#5CFFB0', '#B98CFF'];
    const pct = this.pct, fill = pct / 100;
    const ballFade = 1 - fade;
    const zoom = burst >= 0 && !calm ? 1 + 0.25 * Math.sin(Math.min(1, burst / 0.3) * Math.PI) : 1;
    ctx.save(); ctx.globalAlpha = ballFade; ctx.translate(cx, cy); ctx.scale(zoom, zoom);
    // shell rings tracing in clockwise from the top at 33 / 66 / 100
    rings.forEach((rr, i) => {
      const pop = this.ringPop[i], col = RING_COLS[i];
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, rr, 0, Math.PI * 2); ctx.strokeStyle = col; ctx.globalAlpha = ballFade * 0.16; ctx.lineWidth = 2; ctx.stroke();
      if (pop > 0) {
        const e = ease.out(pop), burstOut = burst >= 0 ? (calm ? 0 : burst * 160) : 0;
        ctx.globalAlpha = ballFade * (0.6 + 0.4 * pop);
        ctx.beginPath(); ctx.arc(0, 0, rr + burstOut, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e);
        ctx.strokeStyle = col; ctx.lineWidth = 4.5;
        if (!pal.solid) { ctx.shadowColor = col; ctx.shadowBlur = 14; }
        ctx.stroke();
      }
      ctx.restore();
    });
    // outline ball
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, R0, 0, 6.3);
    ctx.strokeStyle = pal.player; ctx.lineWidth = 3.5;
    if (!pal.solid) { ctx.shadowColor = pal.player; ctx.shadowBlur = 16; }
    ctx.stroke();
    // liquid light fill from the bottom
    ctx.clip();
    const top = R0 - 2 * R0 * fill;
    ctx.beginPath();
    const amp = calm ? 0 : 3.2 * (1 - Math.abs(fill - 0.5) * 1.2);
    for (let x = -R0 - 4; x <= R0 + 4; x += 3) ctx.lineTo(x, top + Math.sin(x * 0.09 + this.t * 6) * amp + Math.sin(x * 0.04 - this.t * 3.5) * amp * 0.6);
    ctx.lineTo(R0 + 4, R0 + 4); ctx.lineTo(-R0 - 4, R0 + 4); ctx.closePath();
    const lg = ctx.createLinearGradient(0, top, 0, R0);
    lg.addColorStop(0, '#b9f7ff'); lg.addColorStop(0.25, pal.player); lg.addColorStop(1, pal.solid ? pal.player : '#0b7fa8');
    ctx.fillStyle = lg; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let x = -R0 - 4; x <= R0 + 4; x += 3) ctx.lineTo(x, top + Math.sin(x * 0.09 + this.t * 6) * amp + Math.sin(x * 0.04 - this.t * 3.5) * amp * 0.6);
    ctx.stroke();
    // rising bubbles in the liquid
    if (!calm && fill > 0.05) for (let i = 0; i < 5; i++) {
      const by = R0 - ((this.t * (22 + i * 7) + i * 31) % (2 * R0 * fill)), bx = Math.sin(i * 2.1) * R0 * 0.55;
      ctx.globalAlpha = ballFade * 0.5; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(bx, by, 2 + (i % 3), 0, 6.3); ctx.stroke();
    }
    ctx.restore();
    // glass highlight
    ctx.save(); ctx.globalAlpha = ballFade * 0.8; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, R0 - 8, Math.PI * 1.12, Math.PI * 1.4); ctx.stroke(); ctx.restore();
    ctx.restore();

    // shards from the crack
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const q of this.shards) {
      ctx.globalAlpha = Math.min(1, q.life / q.max * 1.5); ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
      ctx.fillStyle = q.color; ctx.beginPath(); ctx.moveTo(-q.size / 2, q.size / 3); ctx.lineTo(0, -q.size / 2); ctx.lineTo(q.size / 2, q.size / 4); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    if (burst >= 0 && burst < 0.25 && !calm) {   // flash as it cracks
      ctx.save(); ctx.globalAlpha = 0.35 * (1 - burst / 0.25); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.restore();
    }

    // ---- percentage in the game's segment font ---------------------------------------------------
    const str = String(Math.floor(pct + 1e-6));
    const dw = Math.min(30, w * 0.08), dh = dw * 1.7, gap = dw * 0.3, pw = dw * 0.78;
    const total = str.length * dw + (str.length - 1) * gap + gap * 1.2 + pw;
    let x = cx - total / 2;
    const py = Math.min(h - dh - 60, cy + rings[2] + 46);
    const snap = pct >= 100 ? 1 : 0;
    const bump = snap && burst >= 0 ? 1 + 0.18 * Math.max(0, 1 - burst / 0.25) : 1;
    ctx.save(); ctx.globalAlpha = ballFade; ctx.translate(cx, py + dh / 2); ctx.scale(bump, bump); ctx.translate(-cx, -(py + dh / 2));
    for (const ch of str) { drawGlyph(ctx, ch, x, py, dw, dh, { color: snap ? pal.spark : pal.text, ghost: pal.dim, core: '#ffffff', glow: 1 }); x += dw + gap; }
    // percent sign to the right of the digits: two rings and a slash
    ctx.save(); ctx.strokeStyle = snap ? pal.spark : pal.text; ctx.lineCap = 'round';
    if (!pal.solid) { ctx.shadowColor = snap ? pal.spark : pal.player; ctx.shadowBlur = 10; }
    const px0 = x + gap * 0.2, lr = pw * 0.2;
    ctx.lineWidth = dw * 0.12;
    ctx.beginPath(); ctx.moveTo(px0 + pw - lr * 0.6, py + dh * 0.1); ctx.lineTo(px0 + lr * 0.6, py + dh * 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(px0 + lr * 1.1, py + dh * 0.2, lr, 0, 6.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(px0 + pw - lr * 1.1, py + dh * 0.8, lr, 0, 6.3); ctx.stroke();
    ctx.restore();
    ctx.restore();
    ctx.save(); ctx.globalAlpha = ballFade * 0.6; ctx.textAlign = 'center'; ctx.font = `800 11px ${FONT}`;
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '4px';
    ctx.fillStyle = pal.text; ctx.fillText(snap ? 'READY' : 'LOADING', cx, py + dh + 22);
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '0px';
    ctx.restore();
  }

  /** The Shellfall wordmark (SHELL in cyan over FALL in pink) with its tagline. */
  drawTitle(ctx, pal) {
    const v = this.app.view, calm = this.s.reduceMotion;
    const breathe = calm ? 1 : 0.92 + 0.12 * Math.sin(this.t * 1.7);
    const f = this.flicker;
    let n = 0;
    for (const L of this.letters) {
      let alpha = 1, glow = breathe;
      if (!calm && f.letter === n) {
        const k = Math.floor(f.t * 30) % 5;
        alpha = [0.25, 1, 0.15, 0.8, 0.4][k]; glow = 0.4;
      }
      drawLines(ctx, L.lines, { color: L.row ? pal.threat : pal.player, thick: this.thick, glow, alpha });
      n++;
    }
    ctx.textAlign = 'center'; ctx.font = `800 ${Math.max(11, Math.round(this.cw * 0.25))}px ${FONT}`;
    ctx.fillStyle = 'rgba(234,242,255,0.6)';
    const tag = 'BOUNCE · GROW SHELLS · FALL';
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '3px';
    ctx.fillText(tag, v.cssW / 2, this.titleBottom + this.cw * 0.7);
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '0px';
  }

  drawHome(ctx, pal) {
    const v = this.app.view, calm = this.s.reduceMotion;
    // ambient digits with parallax
    ctx.globalCompositeOperation = 'source-over';
    for (const a of this.amb) {
      const col = a.col === 'c' ? pal.player : pal.threat;
      const w = a.h * 0.5;
      const sp = sprite(`amb|${a.ch}|${Math.round(a.h)}|${col}`, w, a.h, v.dpr, 18, (g) => drawGlyph(g, a.ch, 0, 0, w, a.h, { color: col, thick: w * 0.2, glow: 1 }));
      const ox = calm ? 0 : this.px * 22 * a.d + Math.sin(this.t * 0.35 + a.ph) * 9 * a.d;
      ctx.globalAlpha = 0.07 + 0.2 * a.d * a.d;
      blit(ctx, sp, a.x + ox - w / 2, a.y - a.h, w, a.h);
    }
    ctx.globalAlpha = 1;
    this.drawTitle(ctx, pal);
  }
}

function lerpAngle(a, b, t) { let d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a + d * t; }
