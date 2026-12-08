// Loading animation and the home backdrop: a counter rolls 000 -> 999, the digits shatter and snap into the title.
import { glyphLines, drawLines, drawGlyph, sprite, blit } from './segments.js';

const TITLE = ['SCORE', 'STORM'];
const INTRO_LEN = 1.45;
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
    this.layout();
  }
  get s() { return this.app.store.settings; }

  start({ intro }) {
    this.mode = intro && !this.s.reduceMotion ? 'intro' : 'home';
    this.t = this.mode === 'intro' ? 0 : INTRO_LEN;
    this.done = this.mode === 'home';
    this.introUI = false;
    this.layout();
    this.buildAmbient();
    if (this.mode === 'home') this.app.ui.showHome();
  }
  skip() { if (this.mode === 'intro') { this.t = INTRO_LEN; this.finishIntro(); } }
  finishIntro() { if (this.mode !== 'home') { this.mode = 'home'; this.app.ui.showHome(); } }

  /** Title geometry in screen pixels, shared by the animation and the resting title. */
  layout() {
    const v = this.app.view;
    const w = v.cssW, h = v.cssH;
    const cwid = Math.min(54, (w * 0.84) / 6.2);
    this.cw = cwid; this.gap = cwid * 0.3; this.ch = cwid * 1.7; this.thick = cwid * 0.17;
    const rowW = 5 * this.cw + 4 * this.gap;
    this.x0 = (w - rowW - this.ch * 0.1) / 2;
    this.y1 = Math.max(v.safeTop + 40, h * 0.17);
    this.y2 = this.y1 + this.ch + this.cw * 0.7;
    this.titleBottom = this.y2 + this.ch;
    this.app.view.stage.style.setProperty('--tb', Math.round(this.titleBottom) + 'px');
    // target lines per letter
    this.letters = [];
    TITLE.forEach((word, row) => {
      [...word].forEach((c, i) => {
        const x = this.x0 + i * (this.cw + this.gap), y = row ? this.y2 : this.y1;
        this.letters.push({ c, row, lines: glyphLines(c, x, y, this.cw, this.ch, { thick: this.thick }) });
      });
    });
    if (this.mode === 'intro') this.buildIntro();
  }

  buildIntro() {
    const v = this.app.view;
    const rolling = '999';
    const cw = this.cw * 1.25, ch = this.ch * 1.25, gap = cw * 0.3;
    const total = 3 * cw + 2 * gap;
    this.rollBox = { cw, ch, gap, x: (v.cssW - total) / 2, y: v.cssH * 0.34 };
    // source segments (the three lit 9s)
    const src = [];
    for (let i = 0; i < 3; i++) {
      for (const l of glyphLines('9', this.rollBox.x + i * (cw + gap), this.rollBox.y, cw, ch, { thick: this.thick * 1.25 })) src.push(l);
    }
    const targets = [];
    for (const L of this.letters) for (const l of L.lines) targets.push({ l, row: L.row });
    // shuffle targets
    for (let i = targets.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [targets[i], targets[j]] = [targets[j], targets[i]]; }
    const mid = (l) => [(l[0] + l[2]) / 2, (l[1] + l[3]) / 2];
    const ang = (l) => Math.atan2(l[3] - l[1], l[2] - l[0]);
    const len = (l) => Math.hypot(l[2] - l[0], l[3] - l[1]);
    this.segs = targets.map((tg, i) => {
      const [tx, ty] = mid(tg.l);
      const s = i < src.length ? src[i] : null;
      const o = { tx, ty, ta: ang(tg.l), len: len(tg.l), row: tg.row, delay: Math.random() * 0.1 };
      if (s) {
        const [sx, sy] = mid(s);
        o.sx = sx; o.sy = sy; o.sa = ang(s); o.slen = len(s);
        o.vx = (Math.random() - 0.5) * 140; o.vy = -60 - Math.random() * 120; o.spin = (Math.random() - 0.5) * 12; o.rain = false;
      } else {
        o.sx = tx + (Math.random() - 0.5) * 120; o.sy = -60 - Math.random() * 260; o.sa = ang(tg.l) + (Math.random() - 0.5) * 3; o.slen = len(tg.l);
        o.rain = true; o.delay = 0.12 + Math.random() * 0.3;
      }
      return o;
    });
    this.srcCount = src.length;
  }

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

  update(dt) {
    this.t += dt;
    if (this.mode === 'intro') {
      if (this.t >= INTRO_LEN) this.finishIntro();
      else if (this.t > INTRO_LEN - 0.22 && !this.introUI) { this.introUI = true; this.app.ui.showHome(true); }
    }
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
    if (this.mode === 'intro') this.drawIntro(ctx, pal);
    else this.drawHome(ctx, pal);
  }

  colors(pal) { return [pal.player, pal.threat]; }

  drawIntro(ctx, pal) {
    const t = this.t, cols = this.colors(pal), b = this.rollBox;
    const rollEnd = 0.42, breakAt = 0.48;
    if (t < breakAt) {
      const p = Math.min(1, t / rollEnd);
      const val = Math.floor(999 * ease.out(p)) + (p >= 1 ? 0 : 0);
      const str = String(val).padStart(3, '0');
      const heat = Math.min(1, t / rollEnd);
      for (let i = 0; i < 3; i++) {
        drawGlyph(ctx, str[i], b.x + i * (b.cw + b.gap), b.y, b.cw, b.ch, {
          color: i === 1 ? pal.threat : pal.player, ghost: pal.dim, thick: this.thick * 1.25, glow: 0.8 + heat * 0.8,
        });
      }
      if (t > rollEnd) { ctx.fillStyle = '#fff'; ctx.globalAlpha = (1 - (t - rollEnd) / (breakAt - rollEnd)) * 0.25; ctx.fillRect(0, b.y - 20, this.app.view.cssW, b.ch + 40); ctx.globalAlpha = 1; }
      return;
    }
    const tt = t - breakAt; // seconds since the break
    for (const s of this.segs) {
      let x, y, a, len = s.len, alpha = 1;
      const T0 = tt - s.delay;
      if (!s.rain) {
        const fall = 0.2;
        if (T0 < fall) { const q = Math.max(0, T0); x = s.sx + s.vx * q; y = s.sy + s.vy * q + 900 * q * q * 0.5; a = s.sa + s.spin * q; len = s.slen; }
        else {
          const q = Math.min(1, (T0 - fall) / 0.32), e = ease.back(q);
          const fx = s.sx + s.vx * fall, fy = s.sy + s.vy * fall + 450 * fall * fall;
          x = fx + (s.tx - fx) * e; y = fy + (s.ty - fy) * e; a = lerpAngle(s.sa + s.spin * fall, s.ta, ease.out(q)); len = s.slen + (s.len - s.slen) * q;
          if (q >= 1) { x = s.tx; y = s.ty; a = s.ta; }
        }
      } else {
        const q = Math.max(0, Math.min(1, T0 / 0.38)), e = ease.back(q);
        x = s.sx + (s.tx - s.sx) * e; y = s.sy + (s.ty - s.sy) * e; a = lerpAngle(s.sa, s.ta, ease.out(q));
        alpha = Math.min(1, q * 3);
      }
      const dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2;
      const settled = T0 > 0.55 || (s.rain && T0 > 0.4);
      drawLines(ctx, [[x - dx, y - dy, x + dx, y + dy]], { color: s.row ? pal.threat : pal.player, thick: this.thick, glow: settled ? 1 : 1.4, alpha });
    }
    // flash as the title locks in
    const lock = tt - 0.8;
    if (lock > 0 && lock < 0.22) {
      const g = ctx.createRadialGradient(this.app.view.cssW / 2, (this.y1 + this.titleBottom) / 2, 0, this.app.view.cssW / 2, (this.y1 + this.titleBottom) / 2, this.app.view.cssW * 0.7);
      g.addColorStop(0, `rgba(255,255,255,${0.25 * (1 - lock / 0.22)})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, this.app.view.cssW, this.app.view.cssH);
    }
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
    // title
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
    const tag = 'BOUNCE THROUGH THE STORM';
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '3px';
    ctx.fillText(tag, v.cssW / 2, this.titleBottom + this.cw * 0.7);
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '0px';
  }
}

function lerpAngle(a, b, t) { let d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a + d * t; }
