// The game scene: owns a Game, turns its events into juice (particles, shake, sound, haptics) and draws it.
import { Game, T, W, WL, WR, rOf, tierStart, resultMessage } from './game.js';
import { TIERS } from './config.js';
import { FX } from './fx.js';
import { drawGlyph, blit, sprite } from './segments.js';
import { dateKey, seedFromKey } from './storage.js';

const HUD = { cw: 26, ch: 44, gap: 7 };
const FONT = 'ui-rounded, "SF Pro Rounded", system-ui, -apple-system, sans-serif';
const SHELL_COLS = ['#FFD23F', '#5CFFB0', '#B98CFF'];   // gold, mint, lavender: never the pink of danger
const TOOTH = 13;   // spike tooth height along the wall

export class PlayScene {
  constructor(app) {
    this.app = app;
    this.fx = new FX();      // world space: sparks, shards, rings, shake and flash
    this.fxs = new FX();     // screen space: floating words and confetti
    this.game = null;
    this.paused = false;
    this.pointers = new Map();
    this.primary = null;
    this.keys = { left: false, right: false };
    this.bump = 0; this.phase = 0; this.tierBanner = null; this.bestBanner = null; this.mile = null; this.jolt = 0; this.cflash = 0; this.shown = 0; this.multPulse = 0;
    this.trail = []; this.squash = 0; this.squashSide = 0; this.grow = 0;
    this.deadPointers = new Set();
    this.dailyMode = false;
    this.lastKey = '';
  }
  get s() { return this.app.store.settings; }

  start({ daily = false } = {}) {
    const { view, store } = this.app;
    this.dailyMode = daily;
    this.lastKey = dateKey();
    const seed = daily ? seedFromKey(this.lastKey) : undefined;
    const best = daily ? store.dailyBest(this.lastKey) : store.best;
    if (!this.game) this.game = new Game({ H: view.H, shipY: this.shipRow(), counterY: this.counterRow(), best, seed, speedMul: this.s.gameSpeed, daily, tapAction: this.s.tapAction });
    else { this.game.best = best; this.game.speedMul = this.s.gameSpeed; this.game.tapAction = this.s.tapAction; this.game.setLayout(view.H, this.shipRow(), this.counterRow()); }
    this.game.daily = daily;
    this.game.reset(daily ? seed : (Math.random() * 4294967296) >>> 0);
    this.paused = false;
    for (const f of [this.fx, this.fxs]) { f.clear(); f.calm = this.s.reduceMotion; f.noShake = this.s.reduceShake; }
    this.tierBanner = null; this.bestBanner = null; this.mile = null; this.bump = 0; this.jolt = 0; this.cflash = 0; this.shown = 0; this.multPulse = 0;
    this.trail = []; this.squash = 0; this.grow = 0; this.crackFx = null;
    view.setTier(1);
    this.pointers.clear(); this.primary = null; this.deadPointers.clear();
    this.hintOn = true;
    this.app.sound.setIntensity(1);
  }
  /** The ball sits a little above the middle so you can see the walls coming up. */
  shipRow() { return this.app.view.H * T.playerFrac; }
  counterRow() { const v = this.app.view; return v.safeTop / v.scale + 16 + HUD.ch / 2; }
  relayout() {
    if (!this.game) return;
    const v = this.app.view;
    this.game.setLayout(v.H, this.shipRow(), this.counterRow());
  }
  restart() { this.start({ daily: this.dailyMode }); this.app.ui.hideResult(); this.app.ui.showHud(); }

  // ---- input: one tap is the whole control -------------------------------------------------------
  onPointerDown(e) {
    const g = this.game;
    if (!g || this.paused) return;
    if (g.state === 'dead') {
      if (!this.deadPointers.has(e.pointerId)) this.restart();
      return;
    }
    this.pointers.set(e.pointerId, {});
    if (this.primary === null) this.primary = e.pointerId;
    g.tapAction = this.s.tapAction;
    g.tap();
  }
  onPointerMove() {}
  onPointerUp(e) {
    this.pointers.delete(e.pointerId);
    this.deadPointers.delete(e.pointerId);
    if (this.primary === e.pointerId) this.primary = this.pointers.size ? this.pointers.keys().next().value : null;
  }
  onKey(e, down) {
    const k = e.key, g = this.game;
    if (!down || !g) return;
    if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'Enter') {
      if (g.state === 'dead') this.restart(); else if (!this.paused) { g.tapAction = this.s.tapAction; g.tap(); }
      e.preventDefault && e.preventDefault();
    }
  }

  // ---- update ----------------------------------------------------------------------------------
  update(dtReal) {
    const g = this.game;
    if (!g || this.paused) return;
    const dt = Math.min(dtReal, 0.1);
    if (this.auto && g.state === 'play' && this.auto.next(g, dt)) g.tap();   // tests and previews plug a bot in here
    g.update(dt);
    this.handle(g.drain());
    const dead = g.state === 'dead';
    const k = dt * (dead && g.deadT < 0.08 ? 0.2 : 1) * (dead ? 1 : g.timeScale);
    this.fx.update(k); this.fxs.update(k);
    this.bump = Math.max(0, this.bump - dt * 5);
    this.jolt = Math.max(0, this.jolt - dt * 4);
    this.cflash = Math.max(0, this.cflash - dt * 3.5);
    this.multPulse = Math.max(0, this.multPulse - dt * 3);
    this.squash = Math.max(0, this.squash - dt * 7);
    this.grow = Math.max(0, this.grow - dt * 3);
    this.phase += dt;
    this.shown += (g.score - this.shown) * Math.min(1, dt * 18);
    if (!dead) {
      this.trail.push({ x: g.ball.x, y: g.ball.y });
      if (this.trail.length > 16) this.trail.shift();
    }
    for (const key of ['tierBanner', 'bestBanner', 'mile']) { const b = this[key]; if (b) { b.t += dt; if (b.t > b.max) this[key] = null; } }
  }

  /** World y to screen y. */
  sy(y) { return y - this.game.camY; }

  handle(events) {
    const { sound, haptics, view } = this.app;
    const g = this.game, fx = this.fx, fxs = this.fxs, pal = view.pal;
    const col = (t) => this.tierColorOf(t, pal);
    for (const e of events) {
      switch (e.type) {
        case 'hop':
          fx.dots(e.x, e.y + rOf(g.shells) * 0.8, pal.player, 5, 70, 0.35, 5, 60);
          sound.hop(); break;
        case 'bounce': {
          this.squash = 1; this.squashSide = e.side;
          if (!e.grade) { fx.dots(e.x, e.y, pal.player, 6, 120, 0.35, 5, 80); sound.bounce(g.ball.shells); }
          break;
        }
        case 'graze': {
          const perfect = e.grade === 'perfect';
          const c = perfect ? pal.spark : pal.player;
          const off = g.r + 78, sx = e.side < 0 ? WL + off : WR - off, sy = this.sy(e.y);
          fxs.text(`${e.label} +${e.pts}`, sx, sy - 6, c, perfect ? 24 : 18, perfect ? 1.0 : 0.8, -42);
          fx.dots(e.x, e.y, c, perfect ? 22 : 12, perfect ? 240 : 150, 0.55, perfect ? 8 : 6, 160);
          fx.ring(g.ball.x, g.ball.y, c, perfect ? 80 : 54, 0.45, perfect ? 5 : 3);
          if (perfect) { fx.shake(3.5); fx.flashScreen(pal.spark, 0.14, 0.22); }
          else fx.shake(1.2);
          if (e.mult > 1 && e.grade) this.multPulse = 1;
          this.bump = 1;
          sound.graze(e.grade, e.mult); haptics.graze(e.grade);
          break;
        }
        case 'combo-lost':
          fxs.text('COMBO LOST', g.ball.x, this.sy(g.ball.y) - 52, '#ff8aa8', 13, 0.8, -24); sound.multDrop(); break;
        case 'bit': {
          fx.dots(e.x, e.y, pal.spark, 18, 200, 0.6, 7, 40);
          fx.ring(e.x, e.y, pal.spark, 46, 0.4, 3);
          fxs.text(`+${e.pts}`, e.x, this.sy(e.y) - 22, pal.spark, 17, 0.8, -40);
          sound.bit(g.ball.shells); haptics.graze('close');
          this.bump = 0.7;
          break;
        }
        case 'shell': {
          const c = SHELL_COLS[Math.max(0, e.shells - 1)];
          if (e.full) fxs.text('SHELLS FULL +10', g.ball.x, this.sy(g.ball.y) - 60, pal.spark, 16, 0.9, -30);
          else {
            this.grow = 1;
            fx.ring(g.ball.x, g.ball.y, c, 70, 0.5, 4);
            fxs.text(e.source === 'perfect' ? '3 PERFECT · SHELL!' : e.shells === 3 ? 'MAX SHELLS!' : 'SHELL +1', g.ball.x, this.sy(g.ball.y) - 60, c, e.shells === 3 ? 20 : 17, 1.0, -30);
            sound.shell(e.shells); haptics.land(0.9);
          }
          break;
        }
        case 'crack': {
          const c = SHELL_COLS[e.shells] || pal.player, x = g.ball.x, y = g.ball.y;
          fx.shards(x, y, '#ffffff', 10, 300, 0.8); fx.shards(x, y, c, 14, 260, 0.9);
          fx.dots(x, y, c, 16, 220, 0.6, 7, 200);
          fx.ring(x, y, '#ffffff', 90, 0.45, 5);
          fx.shake(7); fx.flashScreen('#ff3b6b', 0.22, 0.3);
          fxs.text(e.shells ? `CRACK! ${e.shells} LEFT` : 'CRACK! LAST CHANCE', W / 2, this.sy(y) - 70, '#ff8aa8', 18, 1.0, -26);
          this.jolt = 1;
          sound.crack(); haptics.death();
          break;
        }
        case 'score': this.hintOn = this.hintOn && g.time < 2.5; break;
        case 'tier': {
          view.setTier(e.tier);
          const c = col(e.tier);
          this.tierBanner = { t: 0, max: 2.1, tier: e.tier, note: e.note, color: c };
          fx.shake(5); fx.flashScreen(c, 0.26, 0.5);
          fx.dots(W / 2, g.ball.y + 90, c, 26, 260, 0.9, 7, 120);
          sound.tier(); haptics.tier(); sound.setIntensity(e.tier);
          break;
        }
        case 'milestone':
          this.mile = { n: e.score, t: 0, max: 1.5 };
          sound.milestone();
          break;
        case 'beat':
          this.bestBanner = { t: 0, max: 1.7 };
          fxs.confetti(W, pal.spark); fx.flashScreen(pal.spark, 0.2, 0.35);
          sound.newBest(); haptics.best();
          break;
        case 'death': {
          const x = e.x, y = e.y;
          fx.dots(x, y, pal.player, 34, 320, 0.9, 9, 300);
          fx.shards(x, y, pal.player, 16, 380, 1.0);
          fx.dots(x, y, col(g.tier), 16, 240, 0.8, 8, 300);
          fx.ring(x, y, '#ffffff', 130, 0.6, 6);
          fx.shake(12); fx.flashScreen('#ffffff', 0.35, 0.3);
          sound.death(); haptics.death();
          this.finishRun(e.result);
          break;
        }
      }
    }
  }

  finishRun(r) {
    const { store, ui, sound, haptics } = this.app;
    const key = this.lastKey;
    const rec = store.recordRun({ score: r.score, time: r.time, grazes: r.grazes, perfects: r.perfects, streak: r.streak, tier: r.tier, waves: r.waves, bits: r.bits, shells: r.shellsEarned, cracks: r.cracks, maxShells: r.maxShells, daily: this.dailyMode, key, prevBest: r.prevBest, newBest: r.newBest });
    const m = resultMessage(r);
    this.deadPointers = new Set(this.pointers.keys());
    ui.showResult({ r, m, daily: this.dailyMode, badges: rec.badges, best: this.dailyMode ? store.dailyBest(key) : store.best });
    if (rec.badges.length) setTimeout(() => sound.badge(), 900);
    if (r.newBest && r.prevBest > 0) setTimeout(() => { sound.newBest(); haptics.best(); this.fxs.confetti(W, this.app.view.pal.spark); }, 160);
  }

  // ---- drawing --------------------------------------------------------------------------------
  render() {
    const { view } = this.app, ctx = view.ctx, g = this.game, pal = view.pal, fx = this.fx;
    if (!g) return;
    view.drawBackground(ctx, -g.camY * 0.35 * view.scale);
    const sc = view.scale, d = view.dpr;
    ctx.setTransform(d * sc, 0, 0, d * sc, fx.sx * d, fx.sy * d);
    this.drawWalls(ctx, g, pal);
    ctx.save(); ctx.translate(0, -g.camY);
    this.drawSpikes(ctx, g, pal);
    this.drawBlocks(ctx, g, pal);
    this.drawBits(ctx, g, pal);
    if (g.state === 'play') this.drawBall(ctx, g, pal);
    if (g.state === 'dead') this.drawKiller(ctx, g, pal);
    fx.draw(ctx);
    ctx.restore();
    this.fxs.draw(ctx);
    this.fxs.drawText(ctx);
    ctx.setTransform(d * sc, 0, 0, d * sc, 0, 0);
    if (g.state === 'play') this.drawHUD(ctx, g, pal);
    this.drawOverlays(ctx, g, pal);
  }

  /** The two side walls: dark glass panels with a neon inner edge and slow rivets scrolling past. */
  drawWalls(ctx, g, pal) {
    const H = g.H, col = this.tierColor(g, pal);
    ctx.save();
    ctx.fillStyle = pal.solid ? '#000' : 'rgba(10,14,44,0.92)';
    ctx.fillRect(-20, -20, WL + 20, H + 40); ctx.fillRect(WR, -20, W - WR + 20, H + 40);
    ctx.fillStyle = pal.solid ? pal.text : 'rgba(120,150,255,0.10)';
    const step = 64, off = ((-g.camY % step) + step) % step;
    if (!pal.solid) for (let y = off - step; y < H + step; y += step) { ctx.fillRect(6, y, WL - 14, 2); ctx.fillRect(WR + 8, y, W - WR - 14, 2); }
    ctx.strokeStyle = pal.solid ? pal.text : lighten(col, 0.25); ctx.lineWidth = 2;
    if (!pal.solid) { ctx.shadowColor = col; ctx.shadowBlur = 10; }
    ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.moveTo(WL, -20); ctx.lineTo(WL, H + 20); ctx.moveTo(WR, -20); ctx.lineTo(WR, H + 20); ctx.stroke();
    ctx.restore();
  }

  tooth(side, col, pal) {
    const v = this.app.view, D = T.spikeD;
    return sprite(`tooth|${side}|${col}|${pal.solid}`, D, TOOTH, v.dpr * v.scale, 10, (c) => {
      const path = () => { c.beginPath(); if (side < 0) { c.moveTo(0, 0); c.lineTo(D, TOOTH / 2); c.lineTo(0, TOOTH); } else { c.moveTo(D, 0); c.lineTo(0, TOOTH / 2); c.lineTo(D, TOOTH); } c.closePath(); };
      if (!pal.solid) { c.save(); c.shadowColor = col; c.shadowBlur = 9; path(); c.fillStyle = col; c.fill(); c.restore(); }
      const gr = c.createLinearGradient(0, 0, 0, TOOTH);
      if (pal.solid) { gr.addColorStop(0, col); gr.addColorStop(1, col); } else { gr.addColorStop(0, lighten(col, 0.55)); gr.addColorStop(0.5, col); gr.addColorStop(1, lighten(col, -0.45)); }
      path(); c.fillStyle = gr; c.fill();
      c.lineWidth = 1; c.strokeStyle = pal.solid ? '#000' : lighten(col, 0.7); path(); c.stroke();
    });
  }
  drawSpikes(ctx, g, pal) {
    const top = g.camY - 30, bot = g.camY + g.H + 30;
    const dead = g.state === 'dead' && g.result && g.result.killer && g.result.killer.kind === 'spike' ? g.result.killer : null;
    for (const side of [-1, 1]) {
      for (const s of g.segs[side]) {
        const [a0, b0] = g.segY(s, g.time); const a = a0 - T.spikeTrim, b = b0 + T.spikeTrim;
        if (b < top || a > bot) continue;
        let col = this.tierColorOf(s.tier, pal);
        if (dead && dead.side === side && Math.abs(dead.y0 - a0) < 1) col = '#ffffff';
        const spr = this.tooth(side, col, pal), x = side < 0 ? WL : WR - T.spikeD;
        const n = Math.max(1, Math.round((b - a) / TOOTH)), h = (b - a) / n;
        ctx.fillStyle = col; ctx.globalAlpha = 0.9;
        ctx.fillRect(side < 0 ? WL - 3 : WR, a, 3, b - a);
        ctx.globalAlpha = 1;
        for (let i = 0; i < n; i++) blit(ctx, spr, x, a + i * h, T.spikeD, h);
        if (s.amp) { // sliding spikes show their track
          ctx.save(); ctx.globalAlpha = 0.35; ctx.strokeStyle = col; ctx.setLineDash([3, 5]); ctx.lineWidth = 2;
          const tx = side < 0 ? WL - 8 : WR + 8;
          ctx.beginPath(); ctx.moveTo(tx, s.y0 - s.amp); ctx.lineTo(tx, s.y1 + s.amp); ctx.stroke(); ctx.restore();
        }
      }
    }
  }
  blockSprite(col, pal) {
    const v = this.app.view, R = T.blockR, S = R * 2 + 12;
    return sprite(`block|${col}|${pal.solid}`, S, S, v.dpr * v.scale, 10, (c) => {
      c.translate(S / 2, S / 2);
      const path = () => { c.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, rr = i % 2 ? R * 0.72 : R + 6; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath(); };
      if (!pal.solid) { c.save(); c.shadowColor = col; c.shadowBlur = 12; path(); c.fillStyle = col; c.fill(); c.restore(); }
      const gr = c.createRadialGradient(-4, -5, 1, 0, 0, R + 6);
      if (pal.solid) { gr.addColorStop(0, col); gr.addColorStop(1, col); } else { gr.addColorStop(0, lighten(col, 0.6)); gr.addColorStop(0.5, col); gr.addColorStop(1, lighten(col, -0.5)); }
      path(); c.fillStyle = gr; c.fill(); c.lineWidth = 1.2; c.strokeStyle = pal.solid ? '#000' : lighten(col, 0.7); c.stroke();
    });
  }
  drawBlocks(ctx, g, pal) {
    const dead = g.state === 'dead' && g.result && g.result.killer && g.result.killer.kind === 'block' ? g.result.killer : null;
    for (const k of g.blocks) {
      if (k.y < g.camY - 40 || k.y > g.camY + g.H + 40) continue;
      const col = dead && dead.bx === k.x && dead.by === k.y ? '#ffffff' : this.tierColorOf(k.tier, pal);
      const spr = this.blockSprite(col, pal), S = T.blockR * 2 + 12;
      ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(k.ph + (this.s.reduceMotion ? 0 : g.time * 1.2));
      blit(ctx, spr, -S / 2, -S / 2, S, S); ctx.restore();
    }
  }
  bitSprite(pal) {
    const v = this.app.view;
    return sprite(`bit|${pal.spark}|${pal.solid}`, 24, 24, v.dpr * v.scale, 14, (c) => {
      c.translate(12, 12);
      const path = () => { c.beginPath(); c.moveTo(0, -11); c.lineTo(8, 0); c.lineTo(0, 11); c.lineTo(-8, 0); c.closePath(); };
      if (!pal.solid) { const gr = c.createRadialGradient(0, 0, 0, 0, 0, 24); gr.addColorStop(0, pal.spark + '88'); gr.addColorStop(1, pal.spark + '00'); c.fillStyle = gr; c.fillRect(-26, -26, 52, 52); }
      const gr = c.createLinearGradient(0, -11, 0, 11); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, pal.spark); gr.addColorStop(1, lighten(pal.spark, -0.35));
      path(); c.fillStyle = gr; c.fill(); c.lineWidth = 1.2; c.strokeStyle = pal.solid ? '#000' : '#fff8c8'; c.stroke();
    });
  }
  drawBits(ctx, g, pal) {
    const spr = this.bitSprite(pal), calm = this.s.reduceMotion;
    for (const b of g.bitList) {
      if (b.taken || b.y < g.camY - 30 || b.y > g.camY + g.H + 30) continue;
      const bob = calm ? 0 : Math.sin(this.phase * 3 + b.ph) * 3, pul = 1 + (calm ? 0 : 0.08 * Math.sin(this.phase * 6 + b.ph));
      ctx.save(); ctx.translate(b.x, b.y + bob); ctx.scale(pul, pul);
      blit(ctx, spr, -12, -12, 24, 24);
      if (!calm) { // a twinkle orbiting the bit
        const a = this.phase * 2.4 + b.ph; ctx.globalAlpha = 0.8; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(Math.cos(a) * 14, Math.sin(a) * 14, 1.6, 0, 6.3); ctx.fill();
      }
      ctx.restore();
    }
  }
  coreSprite(pal) {
    const v = this.app.view, R = T.r0;
    return sprite(`core|${pal.player}|${pal.solid}`, R * 2, R * 2, v.dpr * v.scale, 16, (c) => {
      c.translate(R, R);
      if (!pal.solid) { c.save(); c.shadowColor = pal.player; c.shadowBlur = 16; c.beginPath(); c.arc(0, 0, R - 1, 0, 6.3); c.fillStyle = pal.player; c.fill(); c.restore(); }
      const gr = c.createRadialGradient(-R * 0.35, -R * 0.4, 1, 0, 0, R);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, pal.solid ? pal.player : lighten(pal.player, 0.5)); gr.addColorStop(1, pal.player);
      c.beginPath(); c.arc(0, 0, R - 1, 0, 6.3); c.fillStyle = gr; c.fill();
    });
  }
  shellSprite(k, pal) {
    const v = this.app.view, R = rOf(k), c = pal.solid ? [pal.spark, '#FFFFFF', pal.warn][k - 1] : SHELL_COLS[k - 1];
    return sprite(`shell|${k}|${c}|${pal.solid}`, R * 2, R * 2, v.dpr * v.scale, 12, (x) => {
      x.translate(R, R);
      const gr = x.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R);
      gr.addColorStop(0, c + '14'); gr.addColorStop(0.7, c + '30'); gr.addColorStop(1, c + '80');
      x.beginPath(); x.arc(0, 0, R - 1.5, 0, 6.3); x.fillStyle = gr; x.fill();
      if (!pal.solid) { x.save(); x.shadowColor = c; x.shadowBlur = 12; x.lineWidth = 2.8; x.strokeStyle = c; x.stroke(); x.restore(); }
      x.lineWidth = pal.solid ? 3 : 1.6; x.strokeStyle = pal.solid ? c : lighten(c, 0.4); x.beginPath(); x.arc(0, 0, R - 1.5, 0, 6.3); x.stroke();
      x.lineCap = 'round'; x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = 2;
      x.beginPath(); x.arc(0, 0, R - 4.5, Math.PI * 1.1, Math.PI * 1.45); x.stroke();
      x.fillStyle = 'rgba(255,255,255,0.7)'; x.beginPath(); x.arc(R * 0.45, R * 0.42, 1.6, 0, 6.3); x.fill();
    });
  }
  drawBall(ctx, g, pal) {
    const b = g.ball, r = g.r;
    // zigzag comet trail
    if (this.trail.length > 2 && !this.s.reduceMotion) {
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = pal.player;
      for (let i = 1; i < this.trail.length; i++) {
        const p0 = this.trail[i - 1], p1 = this.trail[i], f = i / this.trail.length;
        ctx.globalAlpha = 0.35 * f; ctx.lineWidth = T.r0 * 1.6 * f;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      }
      ctx.restore();
    }
    const blink = g.inv > 0 && g.inv < T.inv && Math.floor(g.inv * 14) % 2 === 0;
    ctx.save(); ctx.translate(b.x, b.y);
    const sq = this.squash * 0.18; ctx.scale(1 - sq, 1 + sq * 0.6);
    if (blink) ctx.globalAlpha = 0.35;
    // see-through glass shells, outermost first
    const wob = this.grow > 0 ? 1 + 0.22 * this.grow * Math.sin(this.grow * 9) : 1;
    for (let k = b.shells; k >= 1; k--) {
      const rr = rOf(k), sc = k === b.shells ? wob : 1;
      const spr = this.shellSprite(k, pal);
      ctx.save(); ctx.scale(sc, sc);
      if (!this.s.reduceMotion) ctx.rotate(Math.sin(this.phase * 1.5 + k) * 0.35);
      blit(ctx, spr, -rr, -rr, rr * 2, rr * 2);
      ctx.restore();
    }
    blit(ctx, this.coreSprite(pal), -T.r0, -T.r0, T.r0 * 2, T.r0 * 2);
    ctx.restore();
    // PERFECT run pips (●●○): three in a row grow a shell
    if (g.perfRun > 0) {
      ctx.save(); ctx.fillStyle = pal.spark; ctx.strokeStyle = pal.spark; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(b.x - 12 + i * 12, b.y - r - 12, 3.6, 0, 6.3); i < g.perfRun ? ctx.fill() : ctx.stroke(); }
      ctx.restore();
    }
    if (g.mult > 1) {
      ctx.save(); ctx.font = `900 ${13 + 4 * this.multPulse}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = pal.spark;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,8,24,0.8)'; ctx.strokeText(`×${g.mult}`, b.x, b.y + r + 18); ctx.fillText(`×${g.mult}`, b.x, b.y + r + 18); ctx.restore();
    }
  }
  /** On the freeze frame the thing that got you lights up and the ball's last spot pulses. */
  drawKiller(ctx, g, pal) {
    const k = g.result && g.result.killer; if (!k) return;
    const p = Math.min(1, g.deadT / 0.5);
    ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.globalAlpha = (1 - p) * 0.8 + 0.2;
    ctx.beginPath(); ctx.arc(k.x, k.y, T.r0 + 6 + p * 26, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.35; ctx.fillStyle = pal.player; ctx.beginPath(); ctx.arc(k.x, k.y, T.r0, 0, 6.3); ctx.fill();
    ctx.restore();
  }

  drawHUD(ctx, g, pal) {
    const { view } = this.app;
    const top = view.safeTop / view.scale + 16;
    const { cw, ch, gap } = HUD;
    const str = String(Math.round(this.shown)), cells = Math.max(3, str.length);
    const total = cells * cw + (cells - 1) * gap;
    const bump = this.bump, jolt = this.jolt;
    const col = this.tierColor(g, pal);
    ctx.save();
    ctx.translate(W / 2 + Math.sin(this.phase * 90) * 2.5 * jolt, top + ch / 2 + 3 * jolt);
    ctx.scale(1 + 0.16 * bump, 1 + 0.16 * bump); ctx.translate(-W / 2, -(top + ch / 2));
    let x = W / 2 - total / 2;
    for (let i = 0; i < cells; i++) {
      const idx = i - (cells - str.length);
      const chr = idx >= 0 ? str[idx] : '8';
      drawGlyph(ctx, chr, x, top, cw, ch, { color: idx >= 0 ? pal.text : pal.dim, ghost: idx >= 0 ? pal.dim : null, core: idx >= 0 ? '#ffffff' : pal.dim, glow: idx >= 0 ? 0.8 + 0.8 * this.cflash : 0, alpha: idx >= 0 ? 1 : 0.4 });
      x += cw + gap;
    }
    ctx.restore();
    // best, in the corner opposite the pause button
    ctx.save();
    const bx0 = this.s.leftHanded ? 16 : W - 16;
    ctx.textAlign = this.s.leftHanded ? 'left' : 'right'; ctx.textBaseline = 'alphabetic';
    const beaten = g.prevBest > 0 && g.score > g.prevBest;
    ctx.font = `800 10px ${FONT}`; ctx.fillStyle = 'rgba(234,242,255,0.5)';
    ctx.fillText(g.daily ? 'DAILY BEST' : 'BEST', bx0, top + 14);
    ctx.font = `900 18px ${FONT}`; ctx.fillStyle = beaten ? pal.spark : 'rgba(234,242,255,0.85)';
    ctx.fillText(String(beaten ? g.score : g.prevBest || '–'), bx0, top + 34);
    ctx.restore();
    // level bar: LV n  [=====   ]  next
    const by = top + ch + 16, bw = 128, bx = W / 2 - bw / 2;
    const t0 = tierStart(g.tier), t1 = g.nextTierAt, f = Math.max(0, Math.min(1, (g.score - t0) / (t1 - t0)));
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = `900 11px ${FONT}`; ctx.textAlign = 'right'; ctx.fillStyle = col; ctx.fillText(`LV ${g.tier}`, bx - 8, by);
    ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(234,242,255,0.55)'; ctx.fillText(String(t1), bx + bw + 8, by);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; roundRect(ctx, bx, by - 2.5, bw, 5, 2.5); ctx.fill();
    ctx.fillStyle = col; roundRect(ctx, bx, by - 2.5, Math.max(5, bw * f), 5, 2.5); ctx.fill();
    ctx.restore();
    // milestone chip
    if (this.mile) {
      const t = this.mile.t / this.mile.max, a = t < 0.12 ? t / 0.12 : t > 0.7 ? (1 - t) / 0.3 : 1;
      ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center';
      ctx.font = `900 17px ${FONT}`; ctx.fillStyle = pal.spark; ctx.shadowColor = pal.spark; ctx.shadowBlur = pal.solid ? 0 : 12;
      ctx.fillText(`★ ${this.mile.n} ★`, W / 2, by + 34 + (1 - a) * 8);
      ctx.restore();
    }
    // first-run hint
    if (this.hintOn && g.time < 4 && this.app.store.runs < 4) {
      ctx.save(); ctx.textAlign = 'center'; ctx.globalAlpha = 0.55 + 0.25 * Math.sin(this.phase * 3);
      ctx.font = `800 14px ${FONT}`; ctx.fillStyle = pal.text;
      const y = view.H * 0.72;
      ctx.fillText(this.s.tapAction === 'turn' ? 'TAP TO TURN AROUND' : 'TAP TO HOP · PICK WHERE YOU BOUNCE', W / 2, y);
      ctx.fillStyle = pal.spark; ctx.fillText('GRAB GLOW BITS FOR A SHELL', W / 2, y + 22);
      ctx.restore();
    }
  }
  tierColor(g, pal) { return this.tierColorOf(g.tier, pal); }
  tierColorOf(t, pal) { return pal.solid ? pal.threat : TIERS[(t - 1) % TIERS.length].gem; }

  drawOverlays(ctx, g, pal) {
    const { view } = this.app, fx = this.fx;
    const w = W, h = view.H;
    if (fx.flash) {
      const t = fx.flash.life / fx.flash.max;
      const gr = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, h * 0.75);
      const hex = (k) => Math.round(Math.min(1, fx.flash.a * t * k) * 255).toString(16).padStart(2, '0');
      gr.addColorStop(0, fx.flash.color + '00'); gr.addColorStop(0.5, fx.flash.color + hex(0.12)); gr.addColorStop(1, fx.flash.color + hex(1.25));
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = fx.flash.a * t * 0.12; ctx.fillStyle = fx.flash.color; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1;
    }
    const punch = (b, y, size, text, color, sub) => {
      const t = b.t / b.max, e = Math.min(1, b.t / 0.22), a = t > 0.78 ? (1 - t) / 0.22 : 1, s = 0.6 + 0.4 * easeOutBack(e);
      ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, y); ctx.scale(s, s);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `900 ${size}px ${FONT}`;
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(5,8,24,0.8)'; ctx.lineJoin = 'round'; ctx.strokeText(text, 0, 0);
      ctx.shadowColor = color; ctx.shadowBlur = pal.solid ? 0 : 22; ctx.fillStyle = color; ctx.fillText(text, 0, 0);
      ctx.shadowBlur = 0;
      sub.forEach((ln, i) => { ctx.font = `800 ${i ? 14 : 16}px ${FONT}`; ctx.lineWidth = 4; ctx.strokeText(ln, 0, size * 0.62 + i * 22); ctx.fillStyle = i ? 'rgba(234,242,255,0.8)' : '#fff'; ctx.fillText(ln, 0, size * 0.62 + i * 22); });
      ctx.restore();
    };
    if (g.state === 'play') {
      if (this.tierBanner) {
        const b = this.tierBanner;
        punch(b, h * 0.62, 46, `LEVEL ${b.tier}`, b.color, [b.note]);
      }
      if (this.bestBanner) punch(this.bestBanner, this.game.counterY + 118, 26, 'NEW BEST!', pal.spark, []);
    }
  }
}

function easeOutBack(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16), t = amt < 0 ? 0 : 255, k = Math.abs(amt), c = (v) => Math.round(v + (t - v) * k);
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
