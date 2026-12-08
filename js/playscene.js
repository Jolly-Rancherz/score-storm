// The game scene: owns a Game, turns its events into juice (particles, shake, sound, haptics) and draws it.
import { Game, T, W, MILESTONES, resultMessage, sizeFor } from './game.js';
import { FX, glowDot } from './fx.js';
import { drawGlyph, drawText, blockSprite, blit, sprite } from './segments.js';
import { dateKey, seedFromKey } from './storage.js';

const FONT = 'ui-rounded, "SF Pro Rounded", system-ui, -apple-system, sans-serif';

export class PlayScene {
  constructor(app) {
    this.app = app;
    this.fx = new FX();
    this.game = null;
    this.paused = false;
    this.pointers = new Map();   // id -> { x, startX, anchorX, anchorShip }
    this.primary = null;
    this.keys = { left: false, right: false };
    this.bump = 0; this.warnPhase = 0; this.scroll = 0; this.banner = null; this.mile = null;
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
    if (!this.game) this.game = new Game({ H: view.H, shipY: this.shipRow(), best, seed, speedMul: this.s.gameSpeed, daily });
    else { this.game.best = best; this.game.daily = daily; this.game.speedMul = this.s.gameSpeed; this.game.setLayout(view.H, this.shipRow()); }
    this.game.daily = daily;
    this.game.reset(daily ? seed : (Math.random() * 4294967296) >>> 0);
    this.paused = false;
    this.fx.clear();
    this.fx.calm = this.s.reduceMotion; this.fx.noShake = this.s.reduceShake;
    this.banner = null; this.mile = null; this.bump = 0;
    // anyone still holding a finger down keeps control, anchored to where the ship is now
    this.pointers.clear(); this.primary = null; this.deadPointers.clear();
    this.hintOn = true;
    this.app.sound.setIntensity(0);
  }
  shipRow() { const v = this.app.view; return v.H - Math.max(v.safeBottom / v.scale, 10) - 86; }
  relayout() {
    if (!this.game) return;
    const v = this.app.view;
    this.game.setLayout(v.H, this.shipRow());
  }
  restart() { this.start({ daily: this.dailyMode }); this.app.ui.hideResult(); this.app.ui.showHud(); }

  // ---- input ---------------------------------------------------------------------------------
  pos(e) { const r = this.app.view.stage.getBoundingClientRect(); return e.clientX - r.left; }
  onPointerDown(e) {
    const g = this.game;
    if (!g || this.paused) return;
    if (g.state === 'dead') {
      if (!this.deadPointers.has(e.pointerId)) this.restart();
      return;
    }
    const x = this.pos(e);
    const p = { x, anchorX: x, anchorShip: g.ship.targetX };
    this.pointers.set(e.pointerId, p);
    if (this.primary === null) this.primary = e.pointerId;
  }
  onPointerMove(e) {
    const p = this.pointers.get(e.pointerId);
    const g = this.game;
    if (!p || !g || g.state !== 'play' || this.paused) return;
    p.x = this.pos(e);
    if (this.s.controlMode === 'drag' && e.pointerId === this.primary) {
      const k = this.s.sensitivity / this.app.view.scale;
      const raw = p.anchorShip + (p.x - p.anchorX) * k;
      g.setTarget(raw);
      if (g.ship.targetX !== raw) { p.anchorShip = g.ship.targetX; p.anchorX = p.x; } // hit a wall: re-anchor so there is no dead zone
    }
  }
  onPointerUp(e) {
    this.pointers.delete(e.pointerId);
    this.deadPointers.delete(e.pointerId);
    if (this.primary === e.pointerId) this.primary = this.pointers.size ? this.pointers.keys().next().value : null;
    if (this.primary !== null && this.s.controlMode === 'drag') { // hand over to the next finger without a jump
      const p = this.pointers.get(this.primary); p.anchorX = p.x; p.anchorShip = this.game.ship.targetX;
    }
  }
  onKey(e, down) {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') this.keys.left = down;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') this.keys.right = down;
    else if (down && (k === ' ' || k === 'Enter') && this.game && this.game.state === 'dead') this.restart();
  }
  /** Tap mode and keyboard move at a steady speed; drag mode is handled by pointer moves. */
  steer(dt) {
    const g = this.game;
    let dir = 0;
    if (this.s.controlMode === 'tap') {
      let l = 0, r = 0;
      const half = this.app.view.cssW / 2;
      for (const p of this.pointers.values()) { if (p.x < half) l = 1; else r = 1; }
      dir = r - l;
    }
    if (this.keys.right) dir += 1;
    if (this.keys.left) dir -= 1;
    if (dir) g.setTarget(g.ship.targetX + Math.sign(dir) * 430 * this.s.sensitivity * dt);
  }

  // ---- update ----------------------------------------------------------------------------------
  update(dtReal) {
    const g = this.game;
    if (!g || this.paused) return;
    const dt = Math.min(dtReal, 0.1);
    if (g.state === 'play') { this.steer(dt); g.update(dt); }
    else g.update(dt);
    this.handle(g.drain());
    const calm = g.state === 'dead' && g.deadT < 0.06 ? 0.15 : 1;
    this.fx.update(dt * calm * (g.state === 'play' ? g.timeScale : 1));
    this.bump = Math.max(0, this.bump - dt * 4);
    this.warnPhase += dt;
    this.scroll += dt * (g.fallSpeed * 0.3) * this.app.view.scale * (this.s.reduceMotion ? 0.3 : 1);
    if (this.banner) { this.banner.t += dt; if (this.banner.t > this.banner.max) this.banner = null; }
    if (this.mile) { this.mile.t += dt; if (this.mile.t > 1.3) this.mile = null; }
    this.thrust = (this.thrust || 0) + dt;
  }

  handle(events) {
    const { sound, haptics, view, store, ui } = this.app;
    const g = this.game, fx = this.fx, pal = view.pal;
    for (const e of events) {
      switch (e.type) {
        case 'collect': {
          const col = e.hot ? pal.warn : pal.spark;
          fx.dots(e.x, e.y - 4, col, e.hot ? 26 : 14, e.hot ? 230 : 150, 0.6, 7, 200);
          fx.ring(e.x, e.y - 4, col, e.hot ? 70 : 46, 0.4, 3);
          fx.text(e.hot ? 'RISKY +3' : '+1', g.ship.x, e.y - 40, col, e.hot ? 22 : 17, 0.8, -50);
          if (e.chain >= 3 && (e.chain % 5 === 0 || e.chain === 3)) {
            fx.text(`CHAIN ×${e.chain}`, W / 2, g.shipY - 150, pal.spark, 24, 1.0, -26);
            fx.dots(W / 2, g.shipY - 150, pal.spark, 10, 200, 0.7, 6, 100);
          }
          this.bump = 1;
          sound.collect(e.chain, e.hot); haptics.collect();
          sound.setIntensity(e.score);
          this.hintOn = false;
          break;
        }
        case 'land': {
          const y = g.floorY;
          fx.dots(e.x, y, pal.threat, 9 * e.power + 4, 150 * e.power + 40, 0.5, 6, 420);
          fx.shards(e.x, y, pal.threat, 6, 200 * e.power + 60, 0.7);
          fx.ripple(e.x, e.power);
          fx.shake(2.2 + 3 * e.power);
          sound.land(e.power); haptics.land(e.power);
          break;
        }
        case 'near':
          fx.flashScreen(pal.player, 0.32, 0.28);
          fx.text('CLOSE!', g.ship.x, g.shipY - 70, pal.player, 24, 0.9, -34);
          fx.ring(g.ship.x, g.shipY, pal.player, 80, 0.5, 4);
          sound.near(); haptics.near();
          break;
        case 'warn':
          this.warnFlash = 1;
          sound.warn();
          break;
        case 'milestone':
          this.mile = { n: e.score, t: 0 };
          fx.dots(W / 2, view.safeTop / view.scale + 52, pal.spark, 16, 190, 0.8, 7, 80);
          sound.milestone();
          break;
        case 'beat':
          this.banner = { text: 'NEW BEST!', t: 0, max: 1.9, color: pal.spark };
          fx.confetti(W, pal.spark); fx.flashScreen(pal.spark, 0.25, 0.4);
          sound.newBest(); haptics.best();
          break;
        case 'death': {
          const x = e.x, y = e.y;
          fx.dots(x, y, pal.player, 34, 320, 0.9, 9, 300);
          fx.shards(x, y, pal.player, 16, 380, 1.0);
          fx.dots(x, y, pal.threat, 18, 260, 0.8, 8, 300);
          fx.ring(x, y, '#ffffff', 130, 0.6, 6);
          fx.shake(13); fx.flashScreen(pal.threat, 0.5, 0.45);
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
    const rec = store.recordRun({ score: r.score, time: r.time, sparks: r.sparks, hot: r.hot, near: r.near, chain: r.chain, daily: this.dailyMode, key, prevBest: r.prevBest });
    const m = resultMessage(r);
    this.deadPointers = new Set(this.pointers.keys());
    ui.showResult({ r, m, daily: this.dailyMode, badges: rec.badges, best: this.dailyMode ? store.dailyBest(key) : store.best });
    if (rec.badges.length) setTimeout(() => sound.badge(), 350);
    if (r.newBest && r.prevBest > 0) setTimeout(() => { sound.newBest(); haptics.best(); this.fx.confetti(W, this.app.view.pal.spark); }, 120);
  }

  // ---- drawing --------------------------------------------------------------------------------
  render() {
    const { view } = this.app, ctx = view.ctx, g = this.game, pal = view.pal, fx = this.fx;
    if (!g) return;
    view.drawBackground(ctx, this.scroll);
    const sc = view.scale, d = view.dpr;
    ctx.setTransform(d * sc, 0, 0, d * sc, fx.sx * d, fx.sy * d);
    this.drawFloor(ctx, g, pal);
    this.drawSparks(ctx, g, pal);
    this.drawDigits(ctx, g, pal);
    if (g.state === 'play') this.drawShip(ctx, g, pal);
    fx.draw(ctx);
    fx.drawText(ctx);
    ctx.setTransform(d * sc, 0, 0, d * sc, 0, 0);
    if (g.state === 'play') this.drawHUD(ctx, g, pal);
    this.drawOverlays(ctx, g, pal);
  }

  drawFloor(ctx, g, pal) {
    const y = g.floorY;
    const gr = ctx.createLinearGradient(0, y, 0, g.H);
    gr.addColorStop(0, pal.player + '33'); gr.addColorStop(0.25, pal.player + '0d'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(-20, y, W + 40, g.H - y);
    ctx.fillStyle = pal.player; ctx.globalAlpha = 0.5;
    ctx.fillRect(-20, y - 1, W + 40, 2);
    ctx.globalAlpha = 0.18; ctx.fillRect(-20, y - 3, W + 40, 6);
    ctx.globalAlpha = 1;
    for (const r of this.fx.ripples) {
      const t = r.t / 0.6, w = 50 + 80 * t * r.power + 30;
      const lg = ctx.createLinearGradient(r.x - w, 0, r.x + w, 0);
      lg.addColorStop(0, pal.threat + '00'); lg.addColorStop(0.5, pal.threat); lg.addColorStop(1, pal.threat + '00');
      ctx.globalAlpha = (1 - t) * 0.9; ctx.fillStyle = lg; ctx.fillRect(r.x - w, y - 2, w * 2, 4);
    }
    ctx.globalAlpha = 1;
  }

  drawShip(ctx, g, pal) {
    const s = g.ship, y = g.shipY;
    const tilt = Math.max(-0.3, Math.min(0.3, s.vx * 0.0006));
    const sp = sprite(`ship|${pal.player}|${pal.bg}`, 44, 52, this.app.view.dpr * this.app.view.scale, 16, (c) => {
      c.translate(22, 26);
      const path = () => { c.beginPath(); c.moveTo(0, -22); c.lineTo(17, 15); c.lineTo(7, 10); c.lineTo(0, 17); c.lineTo(-7, 10); c.lineTo(-17, 15); c.closePath(); };
      c.save(); c.shadowColor = pal.player; c.shadowBlur = 16; path(); c.fillStyle = pal.player; c.fill(); c.restore();
      path(); const gr = c.createLinearGradient(0, -22, 0, 17); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, pal.player); gr.addColorStop(1, pal.player);
      c.fillStyle = gr; c.fill();
      c.lineWidth = 2; c.strokeStyle = '#ffffff'; c.globalAlpha = 0.9; path(); c.stroke();
      c.globalAlpha = 1; c.fillStyle = pal.bg; c.beginPath(); c.moveTo(0, -8); c.lineTo(5, 6); c.lineTo(-5, 6); c.closePath(); c.fill();
    });
    ctx.save(); ctx.translate(s.x, y); ctx.rotate(tilt);
    // engine glow
    const f = 0.8 + 0.2 * Math.sin(this.thrust * 40);
    ctx.globalCompositeOperation = 'lighter';
    const fl = 26 * f;
    ctx.globalAlpha = 0.9; ctx.drawImage(glowDot(pal.spark), -9, 10, 18, fl);
    ctx.globalAlpha = 0.5; ctx.drawImage(glowDot(pal.player), -22, 4, 44, 44);
    ctx.restore();
    ctx.save(); ctx.translate(s.x, y); ctx.rotate(tilt);
    blit(ctx, sp, -22, -26, 44, 52);
    ctx.restore();
  }

  drawSparks(ctx, g, pal) {
    const t = g.realTime;
    const draw = (sp, hot) => {
      if (!sp) return;
      const pop = Math.min(1, sp.age / 0.2), scale = (0.2 + 0.8 * easeOutBack(pop)) * (1 + 0.1 * Math.sin(t * 6 + sp.x));
      const warn = !hot && sp.blocks >= 3;
      const col = hot ? pal.warn : warn ? pal.warn : pal.spark;
      const y = g.shipY - 2 + Math.sin(t * 3 + sp.x) * 3;
      ctx.save(); ctx.translate(sp.x, y);
      ctx.globalCompositeOperation = 'lighter';
      const R = hot ? 30 : 24;
      ctx.globalAlpha = 0.6; ctx.drawImage(glowDot(col), -R * scale, -R * scale, R * 2 * scale, R * 2 * scale);
      ctx.globalCompositeOperation = 'source-over';
      if (warn || hot) { // brace ring
        const p = (t * (warn ? 1.6 : 1.1)) % 1;
        ctx.globalAlpha = (1 - p) * 0.9; ctx.strokeStyle = col; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, (16 + p * 26) * scale, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 0.9; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 17 * scale, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.rotate(hot ? t * 1.4 : t * 0.8);
      const r = (hot ? 17 : 15) * scale, r2 = r * 0.36;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r2 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath();
      ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0;
      ctx.lineJoin = 'round'; ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.95; ctx.beginPath(); ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (hot || warn) {
        ctx.save(); ctx.font = `900 13px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 8;
        ctx.fillText(hot ? '×3 RISKY' : `${sp.blocks} BLOCKS`, sp.x, y - 30 * scale);
        ctx.restore();
      }
    };
    draw(g.spark, false); draw(g.hot, true);
  }

  drawDigits(ctx, g, pal) {
    const dpr = this.app.view.dpr * this.app.view.scale;
    for (const d of g.digits) {
      if (d.y + d.h / 2 < -4) continue;
      // landing marker on the floor: brighter as the block gets close, so every hit is readable
      const dist = g.floorY - (d.y + d.h / 2);
      const near = Math.max(0, Math.min(1, 1 - dist / 420));
      ctx.globalAlpha = 0.15 + 0.6 * near;
      ctx.fillStyle = pal.threat;
      ctx.fillRect(d.x - d.hw, g.floorY - 2, d.hw * 2, 4);
      ctx.globalAlpha = 0.06 + 0.1 * near;
      ctx.fillRect(d.x - d.hw, d.y, d.hw * 2, g.floorY - d.y);
      // motion trail
      const tr = ctx.createLinearGradient(0, d.y - d.h / 2 - 90, 0, d.y - d.h / 2);
      tr.addColorStop(0, pal.threat + '00'); tr.addColorStop(1, pal.threat + '40');
      ctx.globalAlpha = 1; ctx.fillStyle = tr; ctx.fillRect(d.x - d.w * 0.3, d.y - d.h / 2 - 90, d.w * 0.6, 90);
      const sp = blockSprite(d.ch, d.w, d.h, pal, dpr);
      blit(ctx, sp, d.x - d.w / 2, d.y - d.h / 2, d.w, d.h);
    }
    ctx.globalAlpha = 1;
  }

  drawHUD(ctx, g, pal) {
    const { view } = this.app;
    const top = view.safeTop / view.scale + 20;
    const str = String(g.score);
    const cw = 34, ch = 58, gap = 9, cells = Math.max(3, str.length);
    const total = cells * cw + (cells - 1) * gap;
    const warn = g.spark && g.spark.blocks >= 3;
    const pulse = 0.5 + 0.5 * Math.sin(this.warnPhase * 7);
    const color = warn ? pal.warn : pal.text;
    const bump = this.bump;
    ctx.save();
    ctx.translate(W / 2, top + ch / 2); ctx.scale(1 + 0.22 * bump, 1 + 0.22 * bump); ctx.translate(-W / 2, -(top + ch / 2));
    let x = W / 2 - total / 2;
    for (let i = 0; i < cells; i++) {
      const idx = i - (cells - str.length);
      const chr = idx >= 0 ? str[idx] : '8';
      drawGlyph(ctx, chr, x, top, cw, ch, {
        color: idx >= 0 ? color : pal.dim, ghost: idx >= 0 ? pal.dim : null,
        core: idx >= 0 ? '#ffffff' : pal.dim, glow: idx >= 0 ? (warn ? 1.2 + pulse : 1) : 0, alpha: idx >= 0 ? 1 : 0.4,
      });
      x += cw + gap;
    }
    ctx.restore();
    // best + progress
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const by = top + ch + 24;
    if (g.prevBest > 0) {
      const wBar = 150, f = Math.min(1, g.score / g.prevBest);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; roundRect(ctx, W / 2 - wBar / 2, by + 8, wBar, 5, 2.5); ctx.fill();
      ctx.fillStyle = f >= 1 ? pal.spark : pal.player; roundRect(ctx, W / 2 - wBar / 2, by + 8, Math.max(5, wBar * f), 5, 2.5); ctx.fill();
      ctx.font = `800 12px ${FONT}`; ctx.fillStyle = 'rgba(234,242,255,0.72)';
      ctx.fillText(`BEST ${g.prevBest}`, W / 2, by);
    } else {
      ctx.font = `800 12px ${FONT}`; ctx.fillStyle = 'rgba(234,242,255,0.55)';
      ctx.fillText(g.daily ? 'DAILY RUN' : 'FIRST RUN', W / 2, by);
    }
    if (g.daily && g.prevBest > 0) { ctx.font = `800 10px ${FONT}`; ctx.fillStyle = pal.spark; ctx.fillText('DAILY', W / 2, by + 30); }
    if (warn) {
      ctx.font = `900 14px ${FONT}`; ctx.fillStyle = pal.warn; ctx.globalAlpha = 0.6 + 0.4 * pulse;
      ctx.shadowColor = pal.warn; ctx.shadowBlur = 10;
      ctx.fillText(`BRACE! NEXT SPARK → ${g.score + 1}`, W / 2, by + (g.daily ? 48 : 38));
    } else if (g.chain >= 2 && g.state === 'play') {
      ctx.font = `900 13px ${FONT}`; ctx.fillStyle = pal.spark; ctx.globalAlpha = Math.min(1, g.chainT / 0.6);
      ctx.fillText(`×${g.chain} CHAIN`, W / 2, by + 38);
    }
    ctx.restore();
    // milestone chip
    if (this.mile) {
      const t = this.mile.t / 1.3, a = t < 0.15 ? t / 0.15 : t > 0.75 ? (1 - t) / 0.25 : 1;
      ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center';
      ctx.font = `900 17px ${FONT}`; ctx.fillStyle = pal.spark; ctx.shadowColor = pal.spark; ctx.shadowBlur = 12;
      ctx.fillText(`★ ${this.mile.n} ★`, W / 2, by + 78 + (1 - a) * 10);
      ctx.restore();
    }
    // first-run hint
    if (this.hintOn && g.score === 0 && g.state === 'play' && this.app.store.runs < 3) {
      ctx.save(); ctx.textAlign = 'center'; ctx.globalAlpha = 0.55 + 0.25 * Math.sin(this.warnPhase * 3);
      ctx.font = `800 14px ${FONT}`; ctx.fillStyle = pal.text;
      const tap = this.s.controlMode === 'tap';
      ctx.fillText(tap ? 'HOLD THE LEFT OR RIGHT SIDE' : 'DRAG ANYWHERE TO MOVE', W / 2, g.shipY - 90);
      ctx.fillStyle = pal.spark; ctx.fillText('GRAB THE SPARKS', W / 2, g.shipY - 70);
      ctx.restore();
    }
  }

  drawOverlays(ctx, g, pal) {
    const { view } = this.app, fx = this.fx;
    const w = W, h = view.H;
    // warning vignette while the next spark is a big roll-over
    if (g.state === 'play' && g.spark && g.spark.blocks >= 3 && !this.s.reduceMotion) {
      const a = 0.10 + 0.08 * (0.5 + 0.5 * Math.sin(this.warnPhase * 6));
      const gr = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.75);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, pal.warn + Math.round(a * 255).toString(16).padStart(2, '0'));
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    }
    if (fx.flash) {
      const t = fx.flash.life / fx.flash.max;
      const gr = ctx.createRadialGradient(w / 2, h / 2, h * 0.12, w / 2, h / 2, h * 0.72);
      gr.addColorStop(0, fx.flash.color + '00');
      gr.addColorStop(1, fx.flash.color + Math.round(Math.min(1, fx.flash.a * t * 1.25) * 255).toString(16).padStart(2, '0'));
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = fx.flash.a * t * 0.12; ctx.fillStyle = fx.flash.color; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1;
    }
    if (this.banner && g.state === 'play') {
      const b = this.banner, t = b.t / b.max, e = Math.min(1, b.t / 0.25);
      const a = t > 0.8 ? (1 - t) / 0.2 : 1;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, h * 0.36); ctx.scale(0.6 + 0.4 * easeOutBack(e), 0.6 + 0.4 * easeOutBack(e));
      ctx.textAlign = 'center'; ctx.font = `900 44px ${FONT}`;
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(5,8,24,0.8)'; ctx.lineJoin = 'round'; ctx.strokeText(b.text, 0, 0);
      ctx.shadowColor = b.color; ctx.shadowBlur = 24; ctx.fillStyle = b.color; ctx.fillText(b.text, 0, 0);
      ctx.restore();
    }
  }
}

function easeOutBack(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
