// The game scene: owns a Game, turns its events into juice (particles, shake, sound, haptics) and draws it.
import { Game, T, W, XL, XR, tierStart, resultMessage } from './game.js';
import { TIERS } from './config.js';
import { FX, glowDot } from './fx.js';
import { drawGlyph, gemSprite, blit, sprite } from './segments.js';
import { dateKey, seedFromKey } from './storage.js';

const HUD = { cw: 26, ch: 44, gap: 7 };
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
    this.bump = 0; this.phase = 0; this.scroll = 0; this.tierBanner = null; this.bestBanner = null; this.mile = null; this.jolt = 0; this.cflash = 0; this.shown = 0; this.multPulse = 0;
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
    if (!this.game) this.game = new Game({ H: view.H, shipY: this.shipRow(), counterY: this.counterRow(), best, seed, speedMul: this.s.gameSpeed, daily });
    else { this.game.best = best; this.game.daily = daily; this.game.speedMul = this.s.gameSpeed; this.game.setLayout(view.H, this.shipRow(), this.counterRow()); }
    this.game.daily = daily;
    this.game.reset(daily ? seed : (Math.random() * 4294967296) >>> 0);
    this.paused = false;
    this.fx.clear();
    this.fx.calm = this.s.reduceMotion; this.fx.noShake = this.s.reduceShake;
    this.tierBanner = null; this.bestBanner = null; this.mile = null; this.bump = 0; this.jolt = 0; this.cflash = 0; this.shown = 0; this.multPulse = 0;
    view.setTier(1);
    // anyone still holding a finger down keeps control, anchored to where the ship is now
    this.pointers.clear(); this.primary = null; this.deadPointers.clear();
    this.hintOn = true;
    this.app.sound.setIntensity(1);
  }
  shipRow() { const v = this.app.view; return v.H - Math.max(v.safeBottom / v.scale, 10) - 86; }
  counterRow() { const v = this.app.view; return v.safeTop / v.scale + 16 + HUD.ch / 2; }
  relayout() {
    if (!this.game) return;
    const v = this.app.view;
    this.game.setLayout(v.H, this.shipRow(), this.counterRow());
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
    if (g.state === 'play') this.steer(dt);
    g.update(dt);
    this.handle(g.drain());
    const dead = g.state === 'dead';
    this.fx.update(dt * (dead && g.deadT < 0.08 ? 0.2 : 1) * (dead ? 1 : g.timeScale));
    this.bump = Math.max(0, this.bump - dt * 5);
    this.jolt = Math.max(0, this.jolt - dt * 4);
    this.cflash = Math.max(0, this.cflash - dt * 3.5);
    this.multPulse = Math.max(0, this.multPulse - dt * 3);
    this.phase += dt;
    this.scroll += dt * 14 * this.app.view.scale * (this.s.reduceMotion ? 0.3 : 1);
    this.shown += (g.score - this.shown) * Math.min(1, dt * 18);   // the counter rolls up smoothly
    for (const k of ['tierBanner', 'bestBanner', 'mile']) { const b = this[k]; if (b) { b.t += dt; if (b.t > b.max) this[k] = null; } }
  }

  handle(events) {
    const { sound, haptics, view } = this.app;
    const g = this.game, fx = this.fx, pal = view.pal;
    const gemCol = (i) => (pal.solid ? pal.threat : TIERS[i % TIERS.length].gem);
    for (const e of events) {
      switch (e.type) {
        case 'wave': {
          const x = g.counterX, y = g.counterY + HUD.ch / 2;
          fx.dots(x, y, gemCol(e.wave.tier - 1), 10, 150, 0.45, 5, 320);
          fx.shards(x, y, '#ffffff', 5, 170, 0.5);
          this.jolt = 1; this.cflash = 1;
          sound.crack();
          break;
        }
        case 'split':
          fx.dots(e.gem.x, e.gem.y, '#ffffff', 8, 130, 0.4, 5, 100);
          sound.crack();
          break;
        case 'land': {
          const col = gemCol(e.color);
          fx.dots(e.x, g.floorY, col, 7, 120, 0.45, 5, 380);
          fx.shards(e.x, g.floorY, col, 4, 150, 0.6);
          fx.ripple(e.x, 0.5);
          sound.land(0.35);
          break;
        }
        case 'graze': {
          const perfect = e.grade === 'perfect', close = e.grade === 'close';
          const col = perfect ? pal.spark : close ? pal.player : pal.text;
          const x = g.ship.x, y = g.shipY;
          fx.text(`${e.label} +${e.pts}`, x, y - 56, col, perfect ? 24 : close ? 20 : 16, perfect ? 1.0 : 0.8, -42);
          fx.dots(e.x, y - 8, col, perfect ? 22 : close ? 14 : 8, perfect ? 240 : 150, 0.55, perfect ? 8 : 6, 160);
          fx.ring(x, y, col, perfect ? 90 : 60, 0.45, perfect ? 5 : 3);
          if (perfect) { fx.shake(4); fx.flashScreen(pal.spark, 0.16, 0.22); }
          else if (close) fx.shake(1.5);
          if (e.up) {
            this.multPulse = 1;
            fx.text(`×${e.newMult}`, x, y - 98, pal.spark, 30, 1.0, -30);
            fx.ring(x, y, pal.spark, 120, 0.6, 5);
            sound.multUp(e.newMult);
          }
          this.bump = 1;
          sound.graze(e.grade, e.mult); haptics.graze(e.grade);
          break;
        }
        case 'clear':
          if (e.dropped) { fx.text('MULTIPLIER DOWN', g.ship.x, g.shipY - 70, '#ff8aa8', 14, 0.9, -24); sound.multDrop(); }
          break;
        case 'score': this.hintOn = false; break;
        case 'tier': {
          view.setTier(e.tier);
          const col = gemCol(e.tier - 1);
          this.tierBanner = { t: 0, max: 2.1, tier: e.tier, note: e.note, lane: e.lane, prevLane: e.prevLane, color: col };
          fx.shake(5); fx.flashScreen(col, 0.28, 0.5);
          fx.dots(W / 2, view.H * 0.33, col, 26, 260, 0.9, 7, 120);
          sound.tier(); haptics.tier(); sound.setIntensity(e.tier);
          break;
        }
        case 'milestone':
          this.mile = { n: e.score, t: 0, max: 1.5 };
          fx.dots(W / 2, g.counterY + HUD.ch / 2 + 22, pal.spark, 16, 180, 0.8, 7, 80);
          sound.milestone();
          break;
        case 'beat':
          this.bestBanner = { t: 0, max: 1.7 };
          fx.confetti(W, pal.spark); fx.flashScreen(pal.spark, 0.2, 0.35);
          fx.dots(W / 2, g.counterY, pal.spark, 30, 260, 0.9, 8, 140);
          sound.newBest(); haptics.best();
          break;
        case 'death': {
          const x = e.x, y = e.y;
          fx.dots(x, y, pal.player, 34, 320, 0.9, 9, 300);
          fx.shards(x, y, pal.player, 16, 380, 1.0);
          fx.dots(x, y, gemCol(e.gem ? e.gem.color : 0), 16, 240, 0.8, 8, 300);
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
    const rec = store.recordRun({ score: r.score, time: r.time, grazes: r.grazes, perfects: r.perfects, streak: r.streak, tier: r.tier, waves: r.waves, daily: this.dailyMode, key, prevBest: r.prevBest, newBest: r.newBest });
    const m = resultMessage(r);
    this.deadPointers = new Set(this.pointers.keys());
    ui.showResult({ r, m, daily: this.dailyMode, badges: rec.badges, best: this.dailyMode ? store.dailyBest(key) : store.best });
    if (rec.badges.length) setTimeout(() => sound.badge(), 900);
    if (r.newBest && r.prevBest > 0) setTimeout(() => { sound.newBest(); haptics.best(); this.fx.confetti(W, this.app.view.pal.spark); }, 160);
  }

  // ---- drawing --------------------------------------------------------------------------------
  render() {
    const { view } = this.app, ctx = view.ctx, g = this.game, pal = view.pal, fx = this.fx;
    if (!g) return;
    view.drawBackground(ctx, this.scroll);
    const sc = view.scale, d = view.dpr;
    ctx.setTransform(d * sc, 0, 0, d * sc, fx.sx * d, fx.sy * d);
    this.drawFloor(ctx, g, pal);
    this.drawGems(ctx, g, pal);
    if (g.state === 'play') this.drawShip(ctx, g, pal);
    if (g.state === 'dead') this.drawKiller(ctx, g, pal);
    fx.draw(ctx);
    fx.drawText(ctx);
    ctx.setTransform(d * sc, 0, 0, d * sc, 0, 0);
    if (g.state === 'play') this.drawHUD(ctx, g, pal);
    this.drawOverlays(ctx, g, pal);
  }

  /** Floor line, plus the safe gap of the wave that lands next, so the way through is always readable. */
  drawFloor(ctx, g, pal) {
    const y = g.floorY;
    const gr = ctx.createLinearGradient(0, y, 0, g.H);
    gr.addColorStop(0, pal.player + '26'); gr.addColorStop(0.25, pal.player + '08'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(-20, y, W + 40, g.H - y);
    ctx.fillStyle = pal.player; ctx.globalAlpha = 0.32;
    ctx.fillRect(-20, y - 1, W + 40, 2);
    ctx.globalAlpha = 1;
    const wv = g.state === 'play' ? g.waves.find((q) => q.id >= 0) : null;
    if (wv) {
      const gem = wv.gems.find((q) => q.age >= 0);
      const near = gem ? Math.max(0, Math.min(1, 1 - (y - gem.y) / 520)) : 0;
      const a = 0.28 + 0.6 * near;
      const L = Math.max(XL, wv.doorL), R = Math.min(XR, wv.doorR);
      if (R > L) {
        ctx.save();
        ctx.globalAlpha = a; ctx.fillStyle = pal.player;
        ctx.shadowColor = pal.player; ctx.shadowBlur = pal.solid ? 0 : 10;
        ctx.fillRect(L, y - 2, R - L, 4);
        ctx.fillRect(L - 1.5, y - 9, 3, 11); ctx.fillRect(R - 1.5, y - 9, 3, 11);
        ctx.shadowBlur = 0; ctx.globalAlpha = a * 0.9;
        ctx.font = `800 11px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(`GAP ${Math.round(wv.gap)}`, (L + R) / 2, y + 17);
        ctx.restore();
      }
    }
    for (const r of this.fx.ripples) {
      const t = r.t / 0.6, w = 40 + 60 * t * r.power + 20;
      const lg = ctx.createLinearGradient(r.x - w, 0, r.x + w, 0);
      lg.addColorStop(0, pal.threat + '00'); lg.addColorStop(0.5, pal.threat); lg.addColorStop(1, pal.threat + '00');
      ctx.globalAlpha = (1 - t) * 0.6; ctx.fillStyle = lg; ctx.fillRect(r.x - w, y - 2, w * 2, 4);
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
    const f = 0.8 + 0.2 * Math.sin(this.phase * 40);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.9; ctx.drawImage(glowDot(pal.spark), -9, 10, 18, 26 * f);
    ctx.globalAlpha = 0.45 + 0.4 * this.multPulse; ctx.drawImage(glowDot(g.mult > 1 ? pal.spark : pal.player), -22, 4, 44, 44);
    ctx.restore();
    ctx.save(); ctx.translate(s.x, y); ctx.rotate(tilt);
    blit(ctx, sp, -22, -26, 44, 52);
    ctx.restore();
    // multiplier chip that rides with the ship, so you never have to look away from the action
    if (g.mult > 1) {
      const sc = 1 + 0.35 * this.multPulse;
      ctx.save(); ctx.translate(s.x, y + 38); ctx.scale(sc, sc);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `900 17px ${FONT}`; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,8,24,0.75)'; ctx.lineJoin = 'round';
      ctx.strokeText(`×${g.mult}`, 0, 0);
      ctx.fillStyle = pal.spark; ctx.shadowColor = pal.spark; ctx.shadowBlur = pal.solid ? 0 : 10; ctx.fillText(`×${g.mult}`, 0, 0);
      ctx.restore();
    }
  }

  drawGems(ctx, g, pal) {
    const dpr = this.app.view.dpr * this.app.view.scale;
    for (const m of g.gems) {
      if (m.age < 0) continue;
      const col = pal.solid ? pal.threat : TIERS[m.color % TIERS.length].gem;
      const dist = g.floorY - (m.y + m.h / 2), near = Math.max(0, Math.min(1, 1 - dist / 460));
      // a soft shadow column and a mark on the floor tell you exactly where this gem will land
      if (m.age > T.slide * 0.8) {
        ctx.globalAlpha = 0.03 + 0.05 * near; ctx.fillStyle = col;
        ctx.fillRect(m.x - m.hw, m.y + m.h / 2, m.hw * 2, Math.max(0, g.floorY - m.y - m.h / 2));
        ctx.globalAlpha = 0.12 + 0.5 * near;
        ctx.fillRect(m.x - m.hw, g.floorY - 2, m.hw * 2, 4);
      }
      ctx.globalAlpha = 1;
      const k = Math.min(1, m.age / 0.2), e = 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2);
      const sc = 0.45 + 0.55 * e;
      const sp = gemSprite(m.ch, m.w, m.h, col, pal, dpr);
      ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.rot); ctx.scale(sc, sc);
      blit(ctx, sp, -m.w / 2, -m.h / 2, m.w, m.h);
      if (m.kind === 'split' && !m.splitDone && m.y > m.splitY - 170) {   // a crack shows it is about to split
        const a = Math.min(1, (m.y - (m.splitY - 170)) / 140);
        ctx.globalAlpha = 0.35 + 0.65 * a; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(0, -m.h / 2 + 3); ctx.lineTo(-4, -m.h * 0.18); ctx.lineTo(4, 0); ctx.lineTo(-3, m.h * 0.2); ctx.lineTo(0, m.h / 2 - 3); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** On death the frame freezes and the gem that got you is ringed, so you always see exactly what hit you. */
  drawKiller(ctx, g, pal) {
    const k = g.result && g.result.killer;
    if (!k) return;
    const p = (g.deadT * 1.6) % 1, base = Math.max(k.w, k.h) * 0.62;
    ctx.save();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.shadowColor = '#ffffff'; ctx.shadowBlur = pal.solid ? 0 : 12;
    ctx.globalAlpha = Math.min(1, g.deadT * 6);
    ctx.beginPath(); ctx.roundRect(k.x - k.w / 2 - 5, k.y - k.h / 2 - 5, k.w + 10, k.h + 10, 20); ctx.stroke();
    ctx.globalAlpha = (1 - p) * 0.7; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(k.x, k.y, base + p * 34, 0, Math.PI * 2); ctx.stroke();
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
    if (this.hintOn && g.score === 0 && g.time < 5 && this.app.store.runs < 4) {
      ctx.save(); ctx.textAlign = 'center'; ctx.globalAlpha = 0.55 + 0.25 * Math.sin(this.phase * 3);
      ctx.font = `800 14px ${FONT}`; ctx.fillStyle = pal.text;
      const tap = this.s.controlMode === 'tap';
      ctx.fillText(tap ? 'HOLD THE LEFT OR RIGHT SIDE' : 'DRAG ANYWHERE TO MOVE', W / 2, g.shipY - 110);
      ctx.fillStyle = pal.spark; ctx.fillText('SLIP THROUGH THE GAP · GRAZE FOR POINTS', W / 2, g.shipY - 90);
      ctx.restore();
    }
  }
  tierColor(g, pal) { return pal.solid ? pal.threat : TIERS[(g.tier - 1) % TIERS.length].gem; }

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
        const sub = [b.note || 'Faster gems'];
        if (b.lane < b.prevLane) sub.push(`Gaps shrink ${Math.round(b.prevLane)} → ${Math.round(b.lane)}`);
        punch(b, h * 0.33, 46, `LEVEL ${b.tier}`, b.color, sub);
      }
      if (this.bestBanner) punch(this.bestBanner, this.game.counterY + 118, 26, 'NEW BEST!', pal.spark, []);
    }
  }
}

function easeOutBack(t) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
