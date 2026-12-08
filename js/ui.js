// DOM screens on top of the canvas: home, HUD button, game over, pause, settings, stats and badges.
import { textSVG } from './segments.js';
import { SPEED_OPTIONS, VERSION } from './config.js';
import { BADGES, badgeById, nextBadge } from './achievements.js';
import { hapticsSupported } from './haptics.js';
import { dateKey } from './storage.js';

const $ = (id) => document.getElementById(id);
const ICON = {
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8M5 10v10h14V10"/></svg>',
};

const BADGE_ICON = { first: '✦', s10: '🔥', s25: '⚡', s50: '🌪', s100: '💯', s250: '🛡', s500: '🌀', s1000: '👑', lv3: '③', lv5: '⑤', lv7: '⑦', perfect1: '🎯', perfect10: '🧘', mult4: '✖️', mult8: '💎', beat: '🏆', runs10: '📅', runs100: '☔', daily1: '☀️', daily10: '🗓', shell1: '🫧', crack1: '🛡', shell3: '🔮', bits50: '✨' };

export class UI {
  constructor(app) {
    this.app = app;
    this.cb = {};
    this.settingsFrom = null;
    this.el = {};
    for (const id of ['home', 'hud', 'result', 'pause', 'settings', 'stats', 'btnGear', 'btnPlay', 'btnDaily', 'btnStats', 'btnPause', 'btnMenu', 'btnResume', 'btnRestart', 'btnPauseSettings', 'btnPauseMenu', 'btnSettingsDone', 'btnStatsDone', 'hLast', 'hBest', 'welcome', 'dailyV', 'badgesV', 'resCard', 'resTag', 'resHead', 'resMsg', 'resSub', 'resHl', 'resNext', 'resScore', 'resBest', 'resBadges', 'gapbar', 'gapFill', 'gapMark', 'again', 'settingsBody', 'statsBody', 'playLabel'])
      this.el[id] = $(id);
    this.el.btnGear.innerHTML = ICON.gear;
    this.el.btnPause.innerHTML = ICON.pause;
    this.el.btnMenu.innerHTML = ICON.home;
    this.el.playLabel.innerHTML = textSVG('PLAY', { h: 40, color: '#fff', core: '#fff' });
    const click = (id, fn) => this.el[id].addEventListener('click', () => { this.app.sound.click(); fn(); });
    click('btnPlay', () => this.cb.play(false));
    click('btnDaily', () => this.cb.play(true));
    click('btnGear', () => this.openSettings('home'));
    click('btnStats', () => this.openStats());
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
  refreshHome() {
    const st = this.app.store, e = this.el;
    e.hLast.textContent = st.lastScore === null ? '–' : st.lastScore;
    e.hBest.textContent = st.best;
    const days = st.daysAway();
    let w = '';
    if (st.runs === 0) w = 'Tap to hop. Bounce between the spikes. Grab glow bits for shells.';
    else if (days >= 2) w = `Welcome back! Your best is ${st.best}. Jump right in.`;
    else if (st.best > 0 && st.lastScore !== null && st.lastScore >= st.best) w = 'That was your best. Can you beat it?';
    e.welcome.textContent = w;
    const db = st.dailyBest(dateKey());
    e.dailyV.textContent = db > 0 ? `today’s best ${db}` : 'play today’s seed';
    const n = Object.keys(st.data.badges).length;
    e.badgesV.textContent = `${n} of ${BADGES.length} badges`;
  }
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
  showPause() { this.show(this.el.pause); }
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

    group('How to play', [note('Your ball bounces between two spiked walls on its own. <b>Tap</b> to hop, so it hits the wall higher up, and aim for the safe spots. One spike ends the run, unless you wear a <b>shell</b>: grab yellow <b>glow bits</b> (or land 3 PERFECT bounces in a row) to grow one, up to 3. Each shell takes one hit, but makes the ball bigger. Bounce right next to a spike for CLOSE and PERFECT points and a combo.')]);
    group('Controls', [
      segmented('tapAction', 'Tap action', [{ id: 'hop', label: 'Hop' }, { id: 'turn', label: 'Turn around' }], 'Hop: each tap bounces the ball up a little, so you pick where it hits the wall. Turn around: a tap flips its direction in mid-air (once per wall). Tap anywhere on the screen.'),
      toggle('leftHanded', 'Left-handed layout', 'Moves the pause and menu buttons to the right corner, away from a left thumb.'),
    ]);
    group('Sound', [
      toggle('masterOn', 'Sound', 'Master switch for everything you hear.'),
      slider('masterVol', 'Master volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%'),
      toggle('musicOn', 'Music'),
      slider('musicVol', 'Music volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%'),
      toggle('sfxOn', 'Sound effects'),
      slider('sfxVol', 'Effects volume', 0, 1, 0.05, (v) => Math.round(v * 100) + '%'),
      note('On iPhone, the Ring/Silent switch also silences web games. Flip it to Ring to hear Score Storm.'),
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
    about.innerHTML = `Score Storm v${VERSION}<br>No ads. No timers. No sign-in. Everything stays on your phone.`;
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
      ${d.legacyBest ? `<p class="about" style="margin:-4px 2px 14px">Score Storm 0.4 is a new way to play, so scores started fresh. Your best from earlier versions (${d.legacyBest}) is kept here for the record.</p>` : ''}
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
