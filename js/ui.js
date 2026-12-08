// DOM screens on top of the canvas: home, HUD button, game over, pause, settings, stats and badges.
import { textSVG } from './segments.js';
import { SPEED_OPTIONS, VERSION } from './config.js';
import { SHELL_STYLES, unlockProgress, drawShellLayer, styleById, RARITY } from './shells.js';
import { MAPS, mapById } from './maps.js';
import { TRAILS } from './trails.js';
import { drawTrail } from './trails.js';
import { SOUND_PACKS, packById, playPack } from './soundpacks.js';
import { SETS, setById, setOf } from './sets.js';
import { BADGES, badgeById, nextBadge } from './achievements.js';
import { hapticsSupported } from './haptics.js';
import { dateKey } from './storage.js';

const $ = (id) => document.getElementById(id);
const ICON = {
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  speaker: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/></svg>',
  speakerOff: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" stroke="none"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8M5 10v10h14V10"/></svg>',
};

const BADGE_ICON = { first: '✦', s10: '🔥', s25: '⚡', s50: '🌪', s100: '💯', s250: '🛡', s500: '🌀', s1000: '👑', lv3: '③', lv5: '⑤', lv7: '⑦', perfect1: '🎯', perfect10: '🧘', mult4: '✖️', mult8: '💎', beat: '🏆', runs10: '📅', runs100: '☔', daily1: '☀️', daily10: '🗓', shell1: '🫧', crack1: '🛡', shell3: '🔮', bits50: '✨' };

const fmtNum = (n) => n >= 3600 ? `${(n / 3600).toFixed(n % 3600 ? 1 : 0)}h` : String(Math.round(n));

export class UI {
  constructor(app) {
    this.app = app;
    this.cb = {};
    this.settingsFrom = null;
    this.el = {};
    for (const id of ['home', 'hud', 'result', 'pause', 'settings', 'stats', 'btnGear', 'btnPlay', 'btnDaily', 'btnStats', 'btnPause', 'btnMenu', 'btnResume', 'btnRestart', 'btnPauseSettings', 'btnPauseMenu', 'btnSettingsDone', 'btnStatsDone', 'hLast', 'hBest', 'welcome', 'dailyV', 'badgesV', 'resCard', 'resTag', 'resHead', 'resMsg', 'resSub', 'resHl', 'resNext', 'resScore', 'resBest', 'resBadges', 'gapbar', 'gapFill', 'gapMark', 'again', 'settingsBody', 'statsBody', 'playLabel', 'shells', 'btnShells', 'btnShellsDone', 'shellsBody', 'shellsV', 'shellsDot', 'unlockPop', 'shellBtnCv', 'btnMusic', 'btnMusicPause'])
      this.el[id] = $(id);
    this.el.btnGear.innerHTML = ICON.gear;
    this.el.btnPause.innerHTML = ICON.pause;
    this.el.btnMenu.innerHTML = ICON.home;
    this.el.playLabel.innerHTML = textSVG('PLAY', { h: 40, color: '#fff', core: '#fff' });
    const click = (id, fn) => this.el[id].addEventListener('click', () => { this.app.sound.click(); fn(); });
    click('btnPlay', () => this.cb.play(false));
    click('btnDaily', () => this.cb.play(true));
    click('btnGear', () => this.openSettings('home'));
    for (const id of ['btnMusic', 'btnMusicPause']) this.el[id].addEventListener('click', () => {
      const st = this.app.store; st.set('musicOn', !st.settings.musicOn);
      this.app.sound.init(); this.app.sound.resume(); this.app.sound.startMusic();
      this.syncMusicBtn(); this.syncSettings();
    });
    click('btnStats', () => this.openStats());
    click('btnShells', () => this.openShells());
    click('btnShellsDone', () => this.closeShells());
    this.el.unlockPop.addEventListener('click', (ev) => {
      this.hidePop();
      if (!this.el.home.hidden) this.openShells();
      else if (this.el.unlockPop.classList.contains('result')) ev.stopPropagation();   // never costs you a retry: the pop is out of the way
    });
    click('btnPause', () => this.cb.pause());
    click('btnMenu', () => this.cb.menu());
    click('btnResume', () => this.cb.resume());
    click('btnRestart', () => this.cb.restart());
    click('btnPauseSettings', () => this.openSettings('pause'));
    click('btnPauseMenu', () => this.cb.menu());
    click('btnSettingsDone', () => this.closeSettings());
    click('btnStatsDone', () => this.closeStats());
    this.buildSettings();
    app.store.on((k) => { this.syncSettings(); if (k === 'best') this.refreshHome(); });
  }
  on(cb) { this.cb = cb; }

  show(el, fade) { el.hidden = false; if (fade) { el.classList.remove('fade-in'); void el.offsetWidth; el.classList.add('fade-in'); } }
  hide(el) { el.hidden = true; }

  // ---- home ------------------------------------------------------------------------------------
  syncMusicBtn() {
    const on = this.app.store.settings.musicOn && this.app.store.settings.masterOn;
    for (const id of ['btnMusic', 'btnMusicPause']) { const b = this.el[id]; if (!b) continue; b.innerHTML = on ? ICON.speaker : ICON.speakerOff; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', on ? 'Music on, tap to turn off' : 'Music off, tap to turn on'); b.classList.toggle('off', !on); }
  }
  refreshHome() {
    this.syncMusicBtn();
    const st = this.app.store, e = this.el;
    e.hLast.textContent = st.lastScore === null ? '–' : st.lastScore;
    e.hBest.textContent = st.best;
    const days = st.daysAway();
    let w = '';
    if (st.runs === 0) w = 'Tap to hop, hold to jump higher. Bounce between the spikes. Grab glow bits for shells.';
    else if (days >= 2) w = `Welcome back! Your best is ${st.best}. Jump right in.`;
    else if (st.best > 0 && st.lastScore !== null && st.lastScore >= st.best) w = 'That was your best. Can you beat it?';
    e.welcome.textContent = w;
    const db = st.dailyBest(dateKey());
    e.dailyV.textContent = db > 0 ? `today’s best ${db}` : 'play today’s seed';
    const n = Object.keys(st.data.badges).length;
    e.badgesV.textContent = `${n} of ${BADGES.length} badges`;
    const d = st.data, all = [...SHELL_STYLES, ...MAPS, ...TRAILS, ...SOUND_PACKS].filter((x) => x.rarity !== 'starter');
    e.shellsV.textContent = `${all.filter((x) => unlockProgress(x, d).done).length} of ${all.length} unlocked`;
    if (e.shellBtnCv) this.paintShell(e.shellBtnCv, st.shellStyle, 44);
    const unseen = st.unseenShells();
    e.shellsDot.hidden = unseen.length === 0;
    if (unseen.length && !this.popShown) this.showUnlockPop(unseen);
  }

  // ---- shells ----------------------------------------------------------------------------------
  /** Draws a ball with all three layers of a shell style into a canvas element. */
  paintShell(cv, style, cssPx, opts = {}) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), pal = this.app.view.pal;
    cv.width = cv.height = Math.round(cssPx * dpr);
    const c = cv.getContext('2d'); c.scale(dpr, dpr); c.translate(cssPx / 2, cssPx / 2);
    const k = (cssPx / 2 - 6) / 26;
    c.scale(k, k);
    for (let L = 3; L >= 1; L--) drawShellLayer(c, style, L, 11 + 5 * L, opts.t ?? 0.6, pal, !opts.anim);
    const gr = c.createRadialGradient(-4, -4, 1, 0, 0, 10);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.4, '#8cf2ff'); gr.addColorStop(1, pal.player);
    c.save(); if (!pal.solid) { c.shadowColor = pal.player; c.shadowBlur = 10; } c.beginPath(); c.arc(0, 0, 10, 0, 6.3); c.fillStyle = gr; c.fill(); c.restore();
  }
  openShells() { this.collTab = this.collTab || 'shells'; this.renderShells(); this.show(this.el.shells); this.el.shellsBody.scrollTop = 0; this.collNew = null; }
  closeShells() {
    const st = this.app.store, un = st.unseenShells();
    if (un.length) st.markShellsSeen(un);
    cancelAnimationFrame(this.animRaf); this.animRaf = 0;
    this.hide(this.el.shells); this.refreshHome();
  }
  /** Preview of a map in a small canvas: background, spiked walls and the shelled ball. */
  paintMap(cv, m, w, h, style, t) {
    const anim = t !== undefined, T0 = t || 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const c = cv.getContext('2d'); c.scale(dpr, dpr);
    const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, m.bg[0]); bg.addColorStop(0.6, m.bg[1]); bg.addColorStop(1, m.bg[2]);
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    const gl = (x, y, r, col) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},0.28)`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); };
    gl(w * 0.2, h * 0.1, w * 0.9, m.glowA); gl(w * 0.9, h * 0.9, w * 0.8, m.glowB);
    if (m.horizon) { c.fillStyle = '#FF9A3D'; c.beginPath(); c.arc(w / 2, h * 0.62, w * 0.22, Math.PI, 0); c.fill(); }
    const ww = w * 0.09;
    c.fillStyle = m.wall; c.fillRect(0, 0, ww, h); c.fillRect(w - ww, 0, ww, h);
    c.strokeStyle = m.wallEdge; c.lineWidth = 1.5; c.shadowColor = m.wallEdge; c.shadowBlur = 6;
    c.beginPath(); c.moveTo(ww, 0); c.lineTo(ww, h); c.moveTo(w - ww, 0); c.lineTo(w - ww, h); c.stroke(); c.shadowBlur = 0;
    const tooth = h / 9;
    for (const [x0, dir, y0, n] of [[ww, 1, h * 0.08, 3], [w - ww, -1, h * 0.55, 3], [w - ww, -1, h * 0.02, 2]]) {
      for (let i = 0; i < n; i++) {
        const y = y0 + i * tooth;
        c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + dir * ww * 0.9, y + tooth / 2); c.lineTo(x0, y + tooth); c.closePath();
        c.fillStyle = m.spike; c.shadowColor = m.spike; c.shadowBlur = 6; c.fill(); c.shadowBlur = 0;
        c.strokeStyle = m.spikeHi; c.lineWidth = 1; c.stroke();
      }
    }
    for (const [bx, by] of [[w * 0.7, h * 0.25], [w * 0.32, h * 0.8]]) {
      c.save(); c.translate(bx, by + (anim ? Math.sin(T0 * 2.4 + bx) * 3 : 0)); if (anim) c.scale(1, 0.85 + 0.15 * Math.cos(T0 * 3 + by)); c.beginPath(); c.moveTo(0, -6); c.lineTo(4.5, 0); c.lineTo(0, 6); c.lineTo(-4.5, 0); c.closePath();
      c.fillStyle = '#FFD23F'; c.shadowColor = '#FFD23F'; c.shadowBlur = 8; c.fill(); c.restore();
    }
    c.save(); c.translate(w * 0.47, h * 0.5);
    const k = Math.min(w, h) / 150;
    c.scale(k, k);
    const st = style || this.app.store.shellStyle;
    if (anim) c.translate(Math.sin(T0 * 1.6) * 3, Math.cos(T0 * 2.2) * 4);
    for (let L = 3; L >= 1; L--) drawShellLayer(c, st, L, 11 + 5 * L, anim ? T0 : 0.6, null, !anim);
    const gr = c.createRadialGradient(-4, -4, 1, 0, 0, 10); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.4, '#8cf2ff'); gr.addColorStop(1, '#19E6FF');
    c.beginPath(); c.arc(0, 0, 10, 0, 6.3); c.fillStyle = gr; c.fill();
    c.restore();
  }
  /** Paint the art of any collection item (shell / map / trail / sound) into a canvas of css size w×h. */
  paintItem(cv, kind, item, w, h, t) {
    const anim = t !== undefined, T0 = t || 0;
    if (kind === 'shell') return this.paintShell(cv, item, Math.min(w, h), anim ? { t: T0, anim: true } : {});
    if (kind === 'map') return this.paintMap(cv, item, w, h, undefined, t);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const c = cv.getContext('2d'); c.scale(dpr, dpr);
    if (kind === 'sound') {
      const col = item.cols || ['#19E6FF'];
      const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#141a3a'); bg.addColorStop(1, '#070a1e');
      c.fillStyle = bg; c.fillRect(0, 0, w, h);
      const m = Math.min(w, h), cx = w / 2, cy = h * 0.5, st = item.style || 'classic';
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
      const glow = (col2, b2 = 10) => { c.shadowColor = col2; c.shadowBlur = b2; };
      const bars = (n, fn, alpha = 1) => { const bw = w * 0.7 / n; for (let i = 0; i < n; i++) { const bh = m * fn(i, n) * (anim ? 0.65 + 0.35 * Math.sin(T0 * 5 + i * 1.3) : 1), x = w * 0.15 + i * bw + bw * 0.2; c.globalAlpha = alpha; c.fillStyle = col[i % col.length]; c.beginPath(); if (c.roundRect) c.roundRect(x, h * 0.84 - bh, bw * 0.6, bh, bw * 0.3); else c.rect(x, h * 0.84 - bh, bw * 0.6, bh); c.fill(); } c.globalAlpha = 1; };
      switch (st) {
        case 'bubble': // watery bloops: rising bubbles with a ripple
          glow(col[0]); c.strokeStyle = col[0]; c.lineWidth = 2;
          for (const [bx, by, r] of [[0.32, 0.62, 0.16], [0.6, 0.38, 0.11], [0.72, 0.7, 0.08], [0.45, 0.25, 0.06]]) { c.beginPath(); c.arc(w * bx, h * by, m * r, 0, 6.3); c.stroke(); }
          c.globalAlpha = 0.5; c.beginPath(); c.ellipse(cx, h * 0.8, w * 0.32, h * 0.06, 0, 0, 6.3); c.stroke(); break;
        case 'wood': // woody taps: a small drum with sticks
          glow(col[0]); c.fillStyle = '#3a2240'; c.strokeStyle = col[0]; c.lineWidth = 2.5;
          c.beginPath(); c.ellipse(cx, cy - m * 0.1, m * 0.34, m * 0.12, 0, 0, 6.3); c.fill(); c.stroke();
          c.beginPath(); c.moveTo(cx - m * 0.34, cy - m * 0.1); c.lineTo(cx - m * 0.3, cy + m * 0.28); c.lineTo(cx + m * 0.3, cy + m * 0.28); c.lineTo(cx + m * 0.34, cy - m * 0.1); c.stroke();
          c.strokeStyle = col[1] || col[0]; c.lineWidth = 3;
          c.beginPath(); c.moveTo(cx - m * 0.42, cy - m * 0.42); c.lineTo(cx - m * 0.05, cy - m * 0.16); c.moveTo(cx + m * 0.42, cy - m * 0.42); c.lineTo(cx + m * 0.05, cy - m * 0.16); c.stroke(); break;
        case 'chime': // ice chimes: hanging tubes
          glow(col[0]); c.strokeStyle = col[0]; c.lineWidth = 1.5;
          c.beginPath(); c.moveTo(w * 0.18, h * 0.16); c.lineTo(w * 0.82, h * 0.16); c.stroke();
          [0.62, 0.46, 0.7, 0.38, 0.54].forEach((L, i) => { const x = w * (0.24 + i * 0.13); c.strokeStyle = col[i % col.length]; c.lineWidth = m * 0.06; c.beginPath(); c.moveTo(x, h * 0.16); c.lineTo(x, h * 0.16 + m * L); c.stroke(); }); break;
        case 'marimba': // hand drum + marimba bars
          glow(col[0]); bars(6, (i, n) => 0.18 + 0.42 * (1 - i / n)); break;
        case 'pop': // playful pops: burst stars
          glow(col[0]);
          for (const [bx, by, r, k] of [[0.38, 0.5, 0.26, 0], [0.7, 0.32, 0.13, 1], [0.66, 0.72, 0.1, 0]]) {
            c.fillStyle = col[k]; c.beginPath();
            for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, rr = m * r * (i % 2 ? 0.5 : 1); c.lineTo(w * bx + Math.cos(a) * rr, h * by + Math.sin(a) * rr); }
            c.closePath(); c.fill();
          } break;
        case 'rumble': // deep thumps: concentric low rings
          glow(col[0], 14); c.strokeStyle = col[0];
          for (let k = 0; k < 4; k++) { c.globalAlpha = 1 - k * 0.22; c.lineWidth = 5 - k; c.beginPath(); c.arc(cx, cy, m * (0.1 + k * 0.11), 0, 6.3); c.stroke(); }
          c.globalAlpha = 1; c.fillStyle = col[1] || col[0]; c.beginPath(); c.arc(cx, cy, m * 0.06, 0, 6.3); c.fill(); break;
        case 'synth': // retro keys / grid sun
          glow(col[0]); c.strokeStyle = col[0]; c.lineWidth = 2;
          c.beginPath(); c.arc(cx, h * 0.5, m * 0.26, Math.PI, 0); c.stroke();
          c.fillStyle = '#141a3a'; for (let k = 1; k < 4; k++) c.fillRect(cx - m * 0.3, h * 0.5 - m * 0.26 + k * m * 0.07, m * 0.6, m * 0.018);
          c.strokeStyle = col[1] || col[0]; c.beginPath(); c.moveTo(w * 0.1, h * 0.5); c.lineTo(w * 0.9, h * 0.5); c.stroke();
          for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(cx + k * w * 0.06, h * 0.5); c.lineTo(cx + k * w * 0.2, h * 0.9); c.stroke(); } break;
        case 'bell': // airy bell with shimmer
          glow(col[0], 12); c.fillStyle = col[0];
          c.beginPath(); c.moveTo(cx, cy - m * 0.34); c.quadraticCurveTo(cx + m * 0.1, cy - m * 0.3, cx + m * 0.12, cy - m * 0.05); c.quadraticCurveTo(cx + m * 0.16, cy + m * 0.18, cx + m * 0.3, cy + m * 0.22); c.lineTo(cx - m * 0.3, cy + m * 0.22); c.quadraticCurveTo(cx - m * 0.16, cy + m * 0.18, cx - m * 0.12, cy - m * 0.05); c.quadraticCurveTo(cx - m * 0.1, cy - m * 0.3, cx, cy - m * 0.34); c.fill();
          c.beginPath(); c.arc(cx, cy + m * 0.3, m * 0.06, 0, 6.3); c.fill();
          c.fillStyle = col[1] || '#fff'; for (const [sx, sy] of [[0.22, 0.3], [0.8, 0.26], [0.78, 0.62]]) { c.beginPath(); c.arc(w * sx, h * sy, m * 0.025, 0, 6.3); c.fill(); } break;
        case 'orchestra': // layered brass and strings: a golden harp
          glow(col[0], 12); c.strokeStyle = col[0]; c.lineWidth = 3;
          c.beginPath(); c.moveTo(w * 0.3, h * 0.84); c.lineTo(w * 0.3, h * 0.2); c.quadraticCurveTo(w * 0.55, h * 0.12, w * 0.76, h * 0.34); c.quadraticCurveTo(w * 0.62, h * 0.6, w * 0.3, h * 0.84); c.stroke();
          c.lineWidth = 1.2; c.strokeStyle = col[1] || '#fff';
          for (let k = 1; k <= 6; k++) { const x = w * (0.3 + k * 0.065); c.beginPath(); c.moveTo(x, h * (0.17 + k * 0.012)); c.lineTo(x, h * (0.84 - k * 0.075)); c.stroke(); } break;
        case 'choir': // deep choir: sound waves rising from below with glassy highs
          glow(col[0], 12);
          for (let k = 0; k < 3; k++) { c.strokeStyle = col[k % col.length]; c.lineWidth = 3 - k * 0.6; c.globalAlpha = 0.9 - k * 0.2; c.beginPath(); for (let x = w * 0.1; x <= w * 0.9; x += 4) c.lineTo(x, h * (0.62 - k * 0.12) + Math.sin((x / w) * 9 + k) * h * 0.07); c.stroke(); }
          c.globalAlpha = 1; c.fillStyle = '#fff'; for (const [sx, sy] of [[0.3, 0.2], [0.62, 0.16], [0.8, 0.3]]) { c.beginPath(); c.moveTo(w * sx, h * sy - m * 0.05); c.lineTo(w * sx + m * 0.02, h * sy); c.lineTo(w * sx, h * sy + m * 0.05); c.lineTo(w * sx - m * 0.02, h * sy); c.closePath(); c.fill(); } break;
        default: // classic equaliser
          glow(col[0]); bars(9, (i, n) => 0.15 + 0.5 * Math.abs(Math.sin(i * 0.9 + 1.2)) * (0.5 + 0.5 * Math.cos(i * 0.35)));
      }
      c.restore();
      return;
    }
    // trail: an S-curve of positions with a small ball at the head
    const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#0D1236'); bg.addColorStop(1, '#04061A');
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    const pts = [];
    for (let i = 0; i < 16; i++) { const f = i / 15; pts.push({ x: w * (0.18 + 0.6 * f) + Math.sin(f * 3.4 + T0 * 1.5) * w * 0.12, y: h * (0.84 - 0.68 * f) }); }
    if (item.kind === 'ribbon') {
      c.lineCap = 'round'; c.strokeStyle = item.cols[0];
      for (let i = 1; i < pts.length; i++) { c.globalAlpha = 0.35 * i / 15; c.lineWidth = 16 * i / 15; c.beginPath(); c.moveTo(pts[i - 1].x, pts[i - 1].y); c.lineTo(pts[i].x, pts[i].y); c.stroke(); }
      c.globalAlpha = 1;
    } else drawTrail(c, item, pts, anim ? T0 : 1.2, false);
    const hd = pts[15];
    const g = c.createRadialGradient(hd.x - 3, hd.y - 3, 1, hd.x, hd.y, 9); g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#8cf2ff'); g.addColorStop(1, '#19E6FF');
    c.save(); c.shadowColor = '#19E6FF'; c.shadowBlur = 10; c.beginPath(); c.arc(hd.x, hd.y, 9, 0, 6.3); c.fillStyle = g; c.fill(); c.restore();
  }
  /** Tap-to-preview: plays a pack's hop, bounce, close, perfect, glow bit, shell, crack and best sounds in a short run. */
  previewPack(pack) {
    const s = this.app.sound; s.init();
    const seq = ['hop', 'bounce', 'graze', 'perfect', 'bit', 'shell', 'crack', 'best'];
    clearTimeout(this.prevT); let i = 0, at = 0;
    const step = () => {
      if (i >= seq.length) return;
      const ev = seq[i++];
      const ok = pack.style && playPack(s, pack, ev);
      if (!ok) ({ hop: () => s.hop(), bounce: () => s.bounce(0), graze: () => s.graze('close', 1), perfect: () => s.graze('perfect', 2), bit: () => s.bit(0), shell: () => s.shell(1), crack: () => s.crack(), best: () => s.newBest() })[ev]();
      at = ev === 'death' ? 500 : 280;
      this.prevT = setTimeout(step, at);
    };
    step();
  }

  renderShells() {
    const st = this.app.store, d = st.data, tab = this.collTab || 'shells';
    const CATS = { shells: ['shell', SHELL_STYLES], maps: ['map', MAPS], trails: ['trail', TRAILS], sounds: ['sound', SOUND_PACKS] };
    const [kind, list] = CATS[tab] || CATS.shells;
    const eqId = st.equippedId(kind);
    const eq = list.find((x) => x.id === eqId) || list[0];
    const unseen = new Set(st.unseenShells().filter((u) => u.kind === kind).map((u) => u.item.id));
    if (this.collNew) for (const id of this.collNew) unseen.add(id);
    const unlockable = list.filter((x) => x.rarity !== 'starter');
    const got = unlockable.filter((x) => unlockProgress(x, d).done).length;
    const body = this.el.shellsBody, y = body.scrollTop;
    const tabBtn = (id, label) => `<button class="tab ${tab === id ? 'on' : ''}" data-tab="${id}" role="tab" aria-selected="${tab === id}">${label}</button>`;
    const active = st.activeSet();
    const setLine = (x) => {
      const se = setOf(kind, x.id); if (!se) return '';
      return `<span class="setline r-${se.rarity}">${se.name} set ${st.setProgress(se)}/4</span>`;
    };
    body.innerHTML = `<div class="tabs" role="tablist">${tabBtn('shells', 'SHELLS')}${tabBtn('maps', 'MAPS')}${tabBtn('trails', 'TRAILS')}${tabBtn('sounds', 'SOUNDS')}</div>
      ${this.setsStrip(d)}
      <div class="shells-top"><canvas id="shellHero"></canvas><div class="rarity r-${eq.rarity}"><span>${RARITY[eq.rarity].icon}</span> ${RARITY[eq.rarity].label}</div><b>${eq.name}</b><span>${eq.blurb || 'The look of the shaft.'}</span>${active && active[kind] === eq.id ? `<span class="seton">✦ ${active.name} SET BONUS ON</span>` : ''}${kind === 'sound' ? '<button class="prev-btn big" id="heroPrev">▶ PREVIEW</button>' : ''}<span class="shells-count">${got} OF ${unlockable.length} UNLOCKED</span></div>
      <div class="shell-grid">${list.map((x) => {
        const p = unlockProgress(x, d), on = eq.id === x.id, R = RARITY[x.rarity];
        return `<div class="shell-card r-${x.rarity} ${on ? 'equipped' : ''} ${p.done ? '' : 'locked'}" data-id="${x.id}" role="button" tabindex="0" aria-label="${x.name}, ${R.label}${p.done ? (on ? ', equipped' : ', tap to equip') : ', locked: ' + p.text}">
          <span class="rtier"><i>${R.icon}</i>${R.label}</span>${unseen.has(x.id) ? '<span class="newtag">NEW</span>' : ''}
          <span class="art"><canvas></canvas>${p.done ? '' : '<span class="lockseal" aria-hidden="true"><svg viewBox="0 0 40 46"><path d="M11 20v-7a9 9 0 0 1 18 0v7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><rect x="5" y="19" width="30" height="24" rx="6" fill="currentColor"/><circle cx="20" cy="30" r="3.2" fill="#070B1F"/><rect x="18.6" y="30" width="2.8" height="7" rx="1.4" fill="#070B1F"/></svg></span>'}
            ${kind === 'sound' ? '<button class="prev-btn" data-prev="1" aria-label="Preview ' + x.name + '">▶</button>' : ''}</span>
          <b>${x.name}</b>
          ${p.done ? `<span class="st">${on ? '✓ EQUIPPED' : 'TAP TO EQUIP'}</span>` : `<span class="need">${p.text}</span><span class="prog"><i style="width:${Math.round(p.frac * 100)}%"></i></span><span class="st">${fmtNum(Math.min(p.value, p.goal))} / ${fmtNum(p.goal)}</span>`}
          ${setLine(x)}
        </div>`; }).join('')}</div>
      <p class="about">${{ shell: 'Shells', map: 'Maps', trail: 'Trails', sound: 'Sound packs' }[kind]} are just for looks and sound: every one plays exactly the same. Each is unlocked by a skill feat in one single run, so there is nothing to grind. Whatever you had already earned stays yours.</p>`;
    const anims = [];
    const hero = body.querySelector('#shellHero');
    if (kind === 'map') { hero.classList.add('wide'); this.paintMap(hero, eq, 230, 150); }
    else if (kind === 'trail' || kind === 'sound') { hero.classList.remove('wide'); this.paintItem(hero, kind, eq, 170, 150); }
    else { hero.classList.remove('wide'); this.paintShell(hero, eq, 150); }
    const hp = body.querySelector('#heroPrev');
    if (hp) hp.addEventListener('click', (ev) => { ev.stopPropagation(); this.previewPack(eq); });
    body.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { this.collTab = b.dataset.tab; this.app.sound.click(); this.renderShells(); }));
    const L = { map: MAPS, shell: SHELL_STYLES, trail: TRAILS, sound: SOUND_PACKS };
    body.querySelectorAll('.set-arts canvas').forEach((cv) => this.paintItem(cv, cv.dataset.k, L[cv.dataset.k].find((x) => x.id === cv.dataset.id), cv.dataset.k === 'map' ? 64 : 36, 36));
    this.bindSets(body);
    body.querySelectorAll('.shell-card').forEach((b) => {
      const item = list.find((x) => x.id === b.dataset.id);
      const aw = kind === 'map' ? 130 : 110, ah = kind === 'map' ? 96 : 92;
      this.paintItem(b.querySelector('canvas'), kind, item, aw, ah);
      if (RARITY[item.rarity].rank >= 2) anims.push({ cv: b.querySelector('canvas'), kind, item, w: aw, h: ah });
      const pv = b.querySelector('[data-prev]');
      if (pv) pv.addEventListener('click', (ev) => { ev.stopPropagation(); this.previewPack(item); pv.classList.remove('playing'); void pv.offsetWidth; pv.classList.add('playing'); });
      const tryEquip = () => {
        const before = st.activeSet();
        const ok = st.equipKind(kind, b.dataset.id);
        if (ok) { this.app.sound.click(); this.renderShells(); const after = st.activeSet(); if (after && (!before || before.id !== after.id)) this.celebrateSet(after); }
      };
      b.addEventListener('click', tryEquip);
      b.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); tryEquip(); } });
    });
    if (RARITY[eq.rarity].rank >= 2) anims.push({ cv: hero, kind, item: eq, w: kind === 'map' ? 230 : kind === 'shell' ? 150 : 170, h: 150 });
    this.startPreviewAnim(anims);
    body.scrollTop = y;
  }
  /** Rare and up preview live in the collection (about 12 fps, only while it is open and motion is allowed). */
  startPreviewAnim(list) {
    cancelAnimationFrame(this.animRaf); this.animRaf = 0;
    if (!list.length || this.app.store.settings.reduceMotion) return;
    let last = 0;
    const tick = (now) => {
      if (this.el.shells.hidden) { this.animRaf = 0; return; }
      this.animRaf = requestAnimationFrame(tick);
      if (now - last < 80) return;
      last = now;
      const t = now / 1000, vis = this.el.shellsBody.getBoundingClientRect();
      for (const a of list) {
        const r = a.cv.getBoundingClientRect();
        if (r.bottom < vis.top || r.top > vis.bottom) continue;
        this.paintItem(a.cv, a.kind, a.item, a.w, a.h, t);
      }
    };
    this.animRaf = requestAnimationFrame(tick);
  }
  /** Horizontal strip of the 10 themed sets: four piece dots, progress x/4 and an EQUIP SET button. */
  setsStrip(d) {
    const st = this.app.store;
    const pieces = [['map', MAPS], ['shell', SHELL_STYLES], ['trail', TRAILS], ['sound', SOUND_PACKS]];
    return `<div class="sets-strip" aria-label="Themed sets">${SETS.map((se) => {
      const owned = pieces.filter(([k, l]) => unlockProgress(l.find((x) => x.id === se[k]), d).done).length;
      const eqp = st.setProgress(se), R = RARITY[se.rarity];
      const dots = pieces.map(([k, l]) => {
        const it = l.find((x) => x.id === se[k]), un = unlockProgress(it, d).done, on = st.equippedId(k) === se[k];
        return `<i class="${on ? 'eq' : un ? 'own' : 'lk'}" title="${it.name}"></i>`;
      }).join('');
      return `<div class="set-card r-${se.rarity} ${eqp === 4 ? 'full' : ''}">
        <span class="rtier"><i>${R.icon}</i>${R.label}</span><b>${se.name} set</b>
        <span class="set-arts">${pieces.map(([k, l]) => `<canvas data-k="${k}" data-id="${se[k]}"></canvas>`).join('')}</span>
        <span class="set-dots" aria-hidden="true">${dots}</span><span class="st">${eqp}/4 equipped · ${owned}/4 unlocked</span>
        <span class="bonus">${eqp === 4 ? '✦ ' : ''}${se.bonus}</span>
        <button class="equipset" data-set="${se.id}" ${owned < 4 || eqp === 4 ? 'disabled' : ''}>${eqp === 4 ? '✦ COMPLETE' : owned < 4 ? 'LOCKED' : 'EQUIP SET'}</button>
      </div>`;
    }).join('')}</div>`;
  }
  bindSets(body) {
    body.querySelectorAll('.equipset').forEach((b) => b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const st = this.app.store, se = setById(b.dataset.set);
      st.equipKind('map', se.map); st.equipKind('shell', se.shell); st.equipKind('trail', se.trail); st.equipKind('sound', se.sound);
      this.app.sound.click(); this.renderShells(); this.celebrateSet(se);
    }));
  }
  /** "Set complete" celebration: the unlock pop styled as a set, with the set's sound pack preview. */
  celebrateSet(se) {
    const st = this.app.store, e = this.el.unlockPop, R = RARITY[se.rarity];
    (st.cosmetics.setsDone || (st.cosmetics.setsDone = {}))[se.id] = 1; st.save();
    this.popShown = true;
    e.className = `unlock-pop r-${se.rarity} home set`;
    e.style.setProperty('--rc', R.color); e.style.setProperty('--rg', R.glow);
    e.innerHTML = `<canvas></canvas><div class="tx"><small>${R.icon} ${R.label} · SET COMPLETE</small><b>${se.name}</b><span>Set bonus: ${se.bonus}</span></div>`;
    this.paintItem(e.querySelector('canvas'), 'map', mapById(se.map), 84, 64);
    e.classList.remove('out'); e.hidden = false;
    this.previewPack(packById(se.sound));
    clearTimeout(this.popT); this.popT = setTimeout(() => this.hidePop(), 4200 + R.rank * 500);
  }
  /** "New shell unlocked" toast: shows the first new shell (and how many more), then hides itself. */
  /** "New unlock" toast. Higher rarities get a bigger celebration (glow, shine sweep, more sparks). */
  showUnlockPop(list, where = 'home') {
    if (!list.length || this.popShown) return;
    const rank = (u) => RARITY[u.item.rarity].rank;
    const sorted = [...list].sort((a, b) => rank(b) - rank(a));
    const u = sorted[0], x = u.item, R = RARITY[x.rarity];
    const e = this.el.unlockPop;
    this.popShown = true;
    e.className = `unlock-pop r-${x.rarity} ${where}`;
    e.style.setProperty('--rc', R.color); e.style.setProperty('--rg', R.glow);
    e.innerHTML = `<canvas></canvas><div class="tx"><small>${R.icon} ${R.label} ${{ map: 'MAP', shell: 'SHELL', trail: 'TRAIL', sound: 'SOUND PACK' }[u.kind] || 'ITEM'} UNLOCKED</small><b>${x.name}</b><span>${list.length > 1 ? `+${list.length - 1} more · ` : ''}Tap to see your collection</span></div>`;
    this.paintItem(e.querySelector('canvas'), u.kind, x, 84, 64);
    e.classList.remove('out'); e.hidden = false;
    if (R.rank >= 3) { this.app.sound.newBest(); this.app.play.fxs && where === 'result' && this.app.play.fxs.confetti(360, R.color); }
    else this.app.sound.badge();
    clearTimeout(this.popT); this.popT = setTimeout(() => this.hidePop(), 3800 + R.rank * 500);
  }
  hidePop() { const e = this.el.unlockPop; if (e.hidden) return; e.classList.add('out'); setTimeout(() => { e.hidden = true; e.classList.remove('out'); this.popShown = false; }, 300); }
  showHome(fade) { this.refreshHome(); this.hide(this.el.hud); this.hide(this.el.result); this.hide(this.el.pause); this.show(this.el.home, fade); }
  hideHome() { this.hide(this.el.home); }
  showHud() { this.show(this.el.hud); this.hide(this.el.home); }
  hideHud() { this.hide(this.el.hud); }

  // ---- game over -------------------------------------------------------------------------------
  showResult({ r, m, daily, badges, best }) {
    const e = this.el;
    this.hide(e.hud);
    e.resTag.textContent = daily ? 'DAILY RUN' : '';
    e.resHead.textContent = m.head;
    e.resHead.className = 'res-head ' + m.tone;
    e.resCard.classList.toggle('best', m.tone === 'best');
    e.resMsg.textContent = m.lines[0];
    e.resSub.textContent = m.lines[1] || '';
    const hl = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
    const sh = r.shellsEarned ?? 0;
    e.resHl.innerHTML = hl(sh, sh === 1 ? 'shell' : 'shells') + hl(r.perfects, r.perfects === 1 ? 'perfect' : 'perfects') + hl('×' + r.streak, 'best combo');
    const nb = nextBadge(this.app.store.data, Math.max(r.score, 0));
    e.resNext.textContent = nb ? `Next badge: ${nb.badge.name} · ${nb.left} to go` : '';
    e.resNext.style.display = nb ? '' : 'none';
    e.resBest.textContent = best;
    e.resBadges.innerHTML = badges.map((id, i) => `<span class="chip" style="animation-delay:${0.5 + i * 0.35}s">★ ${badgeById(id).name}</span>`).join('');
    // count the score up quickly so every run ends with a little flourish
    const target = r.score; const dur = Math.min(700, 260 + target * 8);
    const t0 = performance.now();
    if (this.app.store.settings.reduceMotion || target < 3) e.resScore.textContent = target;
    else { const tick = (now) => { const p = Math.min(1, (now - t0) / dur); e.resScore.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))); if (p < 1 && !e.result.hidden) requestAnimationFrame(tick); }; e.resScore.textContent = 0; requestAnimationFrame(tick); }
    // how close: a bar of score against the best, with the best marked at the end
    const ref = Math.max(r.prevBest, 1);
    e.gapbar.style.display = r.prevBest > 0 ? '' : 'none';
    e.gapbar.classList.toggle('full', r.score >= r.prevBest);
    e.gapFill.style.width = '0%';
    requestAnimationFrame(() => requestAnimationFrame(() => { e.gapFill.style.width = Math.min(100, (r.score / ref) * 100) + '%'; }));
    e.resCard.style.animation = 'none'; void e.resCard.offsetWidth; e.resCard.style.animation = '';
    this.show(e.result);
  }
  hideResult() { this.hide(this.el.result); }

  // ---- pause -----------------------------------------------------------------------------------
  showPause() { this.syncMusicBtn(); this.show(this.el.pause); }
  hidePause() { this.hide(this.el.pause); }

  // ---- settings --------------------------------------------------------------------------------
  buildSettings() {
    const st = this.app.store;
    const body = this.el.settingsBody;
    this.controls = [];
    const group = (title, items) => {
      const g = document.createElement('div'); g.className = 'group';
      g.innerHTML = `<h3>${title}</h3>`;
      const card = document.createElement('div'); card.className = 'group-card';
      for (const it of items) card.appendChild(it);
      g.appendChild(card); body.appendChild(g);
    };
    const item = (label, sub) => { const d = document.createElement('div'); d.className = 'item'; d.innerHTML = `<div class="item-row"><div><div class="lab">${label}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div></div>`; return d; };
    const toggle = (key, label, sub) => {
      const d = item(label, sub); const row = d.querySelector('.item-row');
      const sw = document.createElement('label'); sw.className = 'switch';
      sw.innerHTML = `<input type="checkbox" role="switch" aria-label="${label}"><i></i>`;
      const inp = sw.querySelector('input');
      inp.addEventListener('change', () => { st.set(key, inp.checked); this.app.sound.click(); });
      row.appendChild(sw);
      this.controls.push(() => { inp.checked = !!st.settings[key]; });
      return d;
    };
    const slider = (key, label, min, max, step, fmt, sub) => {
      const d = item(label, sub);
      const r = document.createElement('div'); r.className = 'range';
      r.innerHTML = `<input type="range" min="${min}" max="${max}" step="${step}" aria-label="${label}"><output></output>`;
      const inp = r.querySelector('input'), out = r.querySelector('output');
      const paint = () => { out.textContent = fmt(+inp.value); inp.style.setProperty('--p', ((inp.value - min) / (max - min)) * 100 + '%'); };
      inp.addEventListener('input', () => { st.set(key, +inp.value); paint(); });
      inp.addEventListener('change', () => this.app.sound.click());
      d.appendChild(r);
      this.controls.push(() => { inp.value = st.settings[key]; paint(); });
      return d;
    };
    const segmented = (key, label, opts, sub) => {
      const d = item(label, sub);
      const s = document.createElement('div'); s.className = 'seg'; s.setAttribute('role', 'radiogroup'); s.setAttribute('aria-label', label);
      for (const o of opts) {
        const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.textContent = o.label; b.dataset.v = String(o.id);
        b.addEventListener('click', () => { st.set(key, o.id); this.app.sound.click(); });
        s.appendChild(b);
      }
      d.appendChild(s);
      this.controls.push(() => { for (const b of s.children) b.setAttribute('aria-checked', String(String(st.settings[key]) === b.dataset.v)); });
      return d;
    };
    const note = (text, cls = '') => { const d = document.createElement('div'); d.className = 'item'; d.innerHTML = `<div class="note ${cls}">${text}</div>`; return d; };

    group('How to play', [note('Your ball bounces between two spiked walls on its own. <b>Tap</b> to hop, or <b>hold</b> (about half a second) and let go for a bigger jump, so it hits the wall where you want, and aim for the safe spots. One spike ends the run, unless you wear a <b>shell</b>: grab yellow <b>glow bits</b> (or land 3 PERFECT bounces in a row) to grow one, up to 3. Each shell takes one hit, but makes the ball bigger. Points come from getting past spikes and blocks, from bouncing right next to a spike (CLOSE and PERFECT, which start a combo) and from glow bits. Hopping in place or climbing back up scores nothing.')]);
    group('Controls', [
      toggle('leftHanded', 'Left-handed layout', 'Moves the pause and menu buttons to the right corner, away from a left thumb.'),
    ]);
    group('Sound', [
      toggle('masterOn', 'Sound', 'Master switch for everything you hear.'),
      slider('masterVol', 'Master volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%'),
      toggle('musicOn', 'Music'),
      slider('musicVol', 'Music volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%'),
      toggle('sfxOn', 'Sound effects'),
      slider('sfxVol', 'Effects volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%'),
      note('On iPhone, the Ring/Silent switch also silences web games. Flip it to Ring to hear Shellfall.'),
    ]);
    group('Haptics', [
      toggle('haptics', 'Vibration', 'Little buzzes on close bounces, glow bits, cracks and level-ups.'),
      note(hapticsSupported ? 'Vibration is supported on this device.' : 'Safari on iPhone does not allow web games to vibrate, so this has no effect on iPhone. It works on most Android phones.', hapticsSupported ? '' : 'warnbox'),
    ]);
    group('Accessibility', [
      toggle('reduceMotion', 'Reduce motion', 'Calms menus, flicker, flashes and particles. Slow-mo and gameplay stay the same.'),
      toggle('reduceShake', 'Reduce screen shake', 'Turns off camera shake on close bounces, cracks and crashes.'),
      segmented('palette', 'Colours', [{ id: 'neon', label: 'Neon' }, { id: 'colorblind', label: 'Colour-blind' }, { id: 'contrast', label: 'High contrast' }], 'Colour-blind uses orange vs blue; high contrast is black, white and yellow.'),
      toggle('largeText', 'Larger text', 'Bigger menus, buttons and messages.'),
      segmented('gameSpeed', 'Game speed', SPEED_OPTIONS.map((o) => ({ id: o.id, label: o.label })), 'Slows the whole game down. Your best score is shared across speeds.'),
    ]);
    const data = document.createElement('div'); data.className = 'item';
    data.innerHTML = '<button class="btn danger" id="btnReset" type="button">Reset scores, stats and badges</button><div class="note" id="resetNote">Settings are kept. This cannot be undone.</div>';
    group('Data', [data]);
    const reset = data.querySelector('#btnReset'); let armed = 0;
    reset.addEventListener('click', () => {
      if (!armed) { armed = 1; reset.textContent = 'Tap again to erase everything'; setTimeout(() => { armed = 0; reset.textContent = 'Reset scores, stats and badges'; }, 3500); return; }
      armed = 0; st.resetAll(); reset.textContent = 'Erased'; setTimeout(() => { reset.textContent = 'Reset scores, stats and badges'; }, 1500);
    });
    const about = document.createElement('p'); about.className = 'about';
    about.innerHTML = `Shellfall v${VERSION}<br>No ads. No timers. No sign-in. Everything stays on your phone.`;
    body.appendChild(about);
    this.syncSettings();
  }
  syncSettings() { for (const f of this.controls) f(); }
  openSettings(from) { this.settingsFrom = from; this.syncSettings(); this.show(this.el.settings); this.el.settingsBody.scrollTop = 0; }
  closeSettings() { this.hide(this.el.settings); if (this.settingsFrom === 'pause') this.show(this.el.pause); }

  // ---- stats -----------------------------------------------------------------------------------
  openStats() { this.renderStats(); this.show(this.el.stats); this.el.statsBody.scrollTop = 0; }
  closeStats() { this.hide(this.el.stats); }
  renderStats() {
    const st = this.app.store, d = st.data, s = d.stats;
    const fmtTime = (sec) => sec >= 3600 ? `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m` : sec >= 60 ? `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s` : `${Math.round(sec)}s`;
    const cell = (v, l) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`;
    const avg = st.runs ? (Math.round(st.average * 10) / 10).toString() : '–';
    const recent = d.recent;
    const mx = Math.max(1, ...recent.map((r) => r.s), st.best);
    const bars = recent.length ? [...recent].reverse().map((r) => `<div class="bar ${r.s >= st.best && r.s > 0 && !r.d ? 'pbar' : ''} ${r.d ? 'daily' : ''}" title="${r.d ? 'Daily' : 'Normal'}"><span>${r.s}</span><i style="height:${Math.max(4, (r.s / mx) * 78)}px"></i></div>`).join('') : '<div class="empty" style="width:100%">Play a run and your last 10 scores show up here.</div>';
    const on = Object.keys(d.badges).length;
    const badges = BADGES.map((b) => {
      const got = d.badges[b.id];
      const when = got ? new Date(got).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : b.hint;
      return `<div class="badge ${got ? 'on' : ''}"><div class="ic">${BADGE_ICON[b.id] || '★'}</div><div class="tx"><b>${b.name}</b><span>${got ? 'Unlocked ' + when : b.hint}</span></div></div>`;
    }).join('');
    const db = st.dailyBest(dateKey());
    this.el.statsBody.innerHTML = `
      <div class="group"><h3>Your scores</h3><div class="stat-grid">
        ${cell(st.best, 'Best')}${cell(st.lastScore ?? '–', 'Last')}${cell(avg, 'Average')}
        ${cell(st.runs, 'Total runs')}${cell(db || '–', 'Daily best today')}${cell(d.dailyRuns, 'Daily runs')}
      </div></div>
      ${d.legacyBest ? `<p class="about" style="margin:-4px 2px 14px">Shellfall 0.4 is a new way to play, so scores started fresh. Your best from earlier versions (${d.legacyBest}) is kept here for the record.</p>` : ''}
      <div class="group"><h3>Last ${Math.max(recent.length, 1)} runs <span style="opacity:.6;letter-spacing:0;text-transform:none">· gold = best, pink = daily</span></h3><div class="recent">${bars}</div></div>
      <div class="group"><h3>Lifetime</h3><div class="stat-grid">
        ${cell(s.perfects, 'Perfects')}${cell(s.bits, 'Glow bits')}${cell(s.shells, 'Shells grown')}
        ${cell(s.cracks, 'Saved by a shell')}${cell(s.bestMult ? '×' + s.bestMult : '–', 'Best combo')}${cell(s.bestTier || '–', 'Best level')}
        ${cell(s.waves, 'Wall bounces')}${cell(fmtTime(s.bestTime), 'Longest run')}${cell(fmtTime(s.time), 'Time played')}
      </div></div>
      <div class="group"><h3>Badges · ${on} of ${BADGES.length}</h3><div class="badge-grid">${badges}</div>
        <p class="about">Badges never expire and nothing is lost if you take a break.</p></div>`;
  }
}
