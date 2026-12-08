// Shellfall: boot, scene switching, main loop, pause rules and settings plumbing.
import { Store } from './storage.js';
import { Sound } from './audio.js';
import { Haptics } from './haptics.js';
import { View } from './view.js';
import { UI } from './ui.js';
import { MenuScene } from './menuscene.js';
import { PlayScene } from './playscene.js';
import { clearSprites } from './segments.js';

const store = new Store();
store.initDeviceDefaults({ reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches });

const stage = document.getElementById('stage');
const app = { store };
app.sound = new Sound(store);
app.haptics = new Haptics(store);
app.view = new View(document.getElementById('cv'), stage, document.getElementById('probe'), store);
app.ui = new UI(app);
app.menu = new MenuScene(app);
app.play = new PlayScene(app);
let scene = app.menu;
app.scene = 'menu';

function applySettings() {
  const s = store.settings;
  const root = document.documentElement;
  root.dataset.palette = s.palette;
  root.classList.toggle('rm', s.reduceMotion);
  root.style.setProperty('--ui', s.largeText ? '1.2' : '1');
  document.body.classList.toggle('lefty', s.leftHanded);
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = app.view.pal.bg;
  app.play.fx.calm = s.reduceMotion; app.play.fx.noShake = s.reduceShake;
  if (app.play.game) app.play.game.speedMul = s.gameSpeed;
  const pk = store.soundPack; app.sound.pack = pk && pk.style ? pk : null;
}
let lastPalette = store.settings.palette;
store.on((k) => {
  if (k === 'palette' || k === 'map') { clearSprites(); app.view.buildBackground(); lastPalette = store.settings.palette; }
  if (k === 'gameSpeed' && app.play.game) app.play.game.speedMul = store.settings.gameSpeed;
  applySettings();
});
applySettings();

// ---- navigation -------------------------------------------------------------------------------
function goMenu() {
  app.sound.setMusicScene('home');
  if (app.sound.live) app.sound.startMusic();
  app.play.paused = false;
  app.ui.hidePause(); app.ui.hideResult(); app.ui.hideHud();
  scene = app.menu; app.scene = 'menu';
  app.menu.start({ intro: false });
}
function goPlay(daily) {
  app.ui.hidePop();
  app.sound.init(); app.sound.resume();
  app.ui.hideHome(); app.ui.hideResult(); app.ui.hidePause(); app.ui.showHud();
  scene = app.play; app.scene = 'play';
  app.play.start({ daily });
  app.sound.startMusic(); app.sound.setMusicScene('play'); app.sound.setIntensity(1);
}
function pauseGame() {
  const p = app.play;
  if (app.scene !== 'play' || !p.game || p.game.state !== 'play' || p.paused) return;
  p.paused = true; p.pointers.clear(); p.primary = null; p.holder = null; p.game && p.game.cancelCharge(); p.keys.left = p.keys.right = false;
  app.sound.setMusicScene('pause');
  app.ui.showPause();
}
function resumeGame() {
  const p = app.play;
  p.paused = false; app.ui.hidePause(); app.sound.resume(); app.sound.startMusic(); app.sound.setMusicScene('play');
}
app.ui.on({
  play: goPlay, menu: goMenu, pause: pauseGame, resume: resumeGame,
  restart: () => { app.ui.hidePause(); app.play.paused = false; app.play.restart(); app.sound.startMusic(); app.sound.setMusicScene('play'); },
});

// ---- input -------------------------------------------------------------------------------------
const interactive = (t) => t.closest && t.closest('button, .sheet, input, label, .modal');
stage.addEventListener('pointerdown', (e) => {
  if (interactive(e.target)) return;
  app.sound.init();
  try { stage.setPointerCapture(e.pointerId); } catch (_) {}
  scene.onPointerDown && scene.onPointerDown(e);
});
stage.addEventListener('pointermove', (e) => { scene.onPointerMove && scene.onPointerMove(e); });
for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, (e) => { scene.onPointerUp && scene.onPointerUp(e); });
stage.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { app.play.paused ? resumeGame() : pauseGame(); return; }
  if (scene === app.play && !e.repeat) app.play.onKey(e, true);
  if (scene === app.menu && (e.key === 'Enter' || e.key === ' ') && app.menu.mode === 'home' && !document.querySelector('.sheet:not([hidden])') && document.activeElement === document.body) goPlay(false);
});
window.addEventListener('keyup', (e) => { if (scene === app.play) app.play.onKey(e, false); });

// pause whenever the game is hidden, the phone is turned sideways or the window loses focus
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pauseGame(); app.sound.suspend(); }
  else if (app.sound.ctx) app.sound.resume();
});
window.addEventListener('pagehide', () => pauseGame());
window.addEventListener('blur', () => pauseGame());
const landscape = matchMedia('(orientation: landscape) and (max-height: 520px)');
landscape.addEventListener('change', () => { if (landscape.matches) pauseGame(); });

function onResize() {
  app.view.resize(); clearSprites();
  app.menu.layout(); app.play.relayout();
}
new ResizeObserver(() => onResize()).observe(stage);

// ---- loop --------------------------------------------------------------------------------------
let last = 0, frames = 0, slow = 0;
app.perf = { frames: 0, worst: 0, sum: 0 };
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
  if (last) { app.perf.frames++; app.perf.sum += now - last; app.perf.worst = Math.max(app.perf.worst, now - last); }
  last = now;
  const t0 = performance.now();
  if (!window.__ssFrozen) { scene.update(dt); }
  const t1 = performance.now();
  scene.render();
  const t2 = performance.now();
  app.perf.upd = (app.perf.upd || 0) + (t1 - t0); app.perf.ren = (app.perf.ren || 0) + (t2 - t1);
}
app.menu.start({ intro: true });
requestAnimationFrame(frame);
window.__ss = app; // handy for automated tests

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
