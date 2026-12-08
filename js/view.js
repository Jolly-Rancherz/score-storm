// The canvas: sizing, the phone-sized layout, safe areas and the shared neon backdrop.
import { PALETTES, WORLD_W, TIERS } from './config.js';

export class View {
  constructor(canvas, stage, probe, store) {
    this.canvas = canvas; this.stage = stage; this.probe = probe; this.store = store;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dpr = 1; this.cssW = 360; this.cssH = 780; this.scale = 1; this.H = 780;
    this.safeTop = 0; this.safeBottom = 0;
    this.bg = null; this.tier = 1;
    this.resize();
  }
  /** The colour palette: accessibility palettes win; otherwise the equipped map themes the neon look. */
  get pal() {
    const base = PALETTES[this.store.settings.palette] || PALETTES.neon;
    if (this.store.settings.palette !== 'neon' || !this.store.mapTheme) return base;
    const m = this.store.mapTheme;
    if (this._palFor !== m || this._palBase !== base) {
      this._palFor = m; this._palBase = base;
      this._pal = { ...base, bg: m.bg[1], bg2: m.bg[0], bg3: m.bg[2], grid: m.grid, threat: m.spike, spikeHi: m.spikeHi, wall: m.wall, wallEdge: m.wallEdge, map: m };
    }
    return this._pal;
  }

  resize() {
    const r = this.stage.getBoundingClientRect();
    this.cssW = Math.max(1, Math.round(r.width));
    this.cssH = Math.max(1, Math.round(r.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
    this.scale = this.cssW / WORLD_W;
    this.H = this.cssH / this.scale;
    const cs = getComputedStyle(this.probe);
    this.safeTop = parseFloat(cs.paddingTop) || 0;
    this.safeBottom = parseFloat(cs.paddingBottom) || 0;
    this.buildBackground();
  }

  /** Level n gets its own backdrop tint. */
  setTier(t) { if (t !== this.tier) { this.tier = t; this.buildBackground(); } }

  buildBackground() {
    const { cssW: w, cssH: h, dpr } = this, pal = this.pal;
    const c = document.createElement('canvas');
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, pal.bg2); base.addColorStop(0.55, pal.bg); base.addColorStop(1, pal.bg3 || pal.bg);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    if (this.store.settings.palette === 'neon') {
      const glow = (x, y, r, col) => {
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      };
      const m = pal.map;
      const [tr, tg, tb] = m && m.id !== 'neon' ? m.glowA.split(',') : TIERS[(this.tier - 1) % TIERS.length].tint;
      glow(w * 0.1, h * 0.04, w * 1.05, `rgba(${tr},${tg},${tb},0.17)`);
      glow(w * 0.95, h * 0.98, w * 1.1, m ? `rgba(${m.glowB},0.10)` : 'rgba(25,230,255,0.10)');
      if (m && m.horizon) {   // synthwave: a setting sun and a perspective grid low in the shaft
        const sy = h * 0.62, sr = w * 0.34;
        const sun = g.createLinearGradient(0, sy - sr, 0, sy + sr);
        sun.addColorStop(0, '#FFE14D'); sun.addColorStop(0.55, '#FF5CD6'); sun.addColorStop(1, '#8A2BE2');
        g.save(); g.beginPath(); g.arc(w / 2, sy, sr, 0, Math.PI * 2); g.clip(); g.fillStyle = sun; g.fillRect(0, sy - sr, w, sr * 2);
        g.fillStyle = pal.bg; for (let i = 0; i < 6; i++) g.fillRect(0, sy + 6 + i * 14, w, 3 + i);
        g.restore();
      }
      glow(w * 0.5, h * 0.5, w * 0.9, 'rgba(70,60,200,0.08)');
    }
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.45)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    this.bg = c;
  }

  /** Static backdrop plus a faint grid that scrolls down with the action. Screen-space, identity transform. */
  drawBackground(ctx, scroll = 0, gridAlpha = 1) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const step = 40 * this.scale;
    ctx.strokeStyle = this.pal.grid; ctx.globalAlpha = gridAlpha; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = step / 2; x < this.cssW; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, this.cssH); }
    const off = ((scroll % step) + step) % step;
    for (let y = off; y < this.cssH; y += step) { ctx.moveTo(0, y); ctx.lineTo(this.cssW, y); }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
