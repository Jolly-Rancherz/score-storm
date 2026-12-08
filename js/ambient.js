// Ambient map scenery: a small, fixed budget of particles (max ~28) drawn behind the walls and hazards.
// Screen-space, parallax with the camera. Reduced motion freezes the drift but keeps the look.
const KINDS = {
  digits: null,
  bubbles: { n: 18, color: 'rgba(170,240,255,', rise: 26, size: [2, 6], ring: true },
  sand: { n: 22, color: 'rgba(255,200,140,', rise: -14, drift: 30, size: [1, 2.4] },
  snow: { n: 26, color: 'rgba(230,248,255,', rise: -30, size: [1.4, 3.4], sway: 12 },
  fireflies: { n: 16, color: 'rgba(220,255,120,', rise: 4, size: [1.6, 3], twinkle: true, sway: 18 },
  sprinkles: { n: 20, color: null, colors: ['#FF8FE0', '#8FE9FF', '#FFE27A', '#B9FFB0'], rise: -22, size: [2, 4], rect: true },
  embers: { n: 22, color: 'rgba(255,150,50,', rise: 34, size: [1.2, 3], twinkle: true },
  synth: { n: 0 },
  stars: { n: 40, color: 'rgba(220,225,255,', rise: -6, size: [0.6, 1.8], twinkle: true, parallax: 0.1 },
  coins: { n: 10, color: 'rgba(255,215,100,', rise: -26, size: [3, 5], coin: true },
  wisps: { n: 12, color: 'rgba(190,120,255,', rise: 10, size: [6, 14], sway: 26, soft: true },
};

export class Ambient {
  constructor() { this.kind = null; this.ps = []; this.t = 0; this.layers = null; }
  set(kind) {
    if (kind === this.kind) return;
    this.kind = kind; this.ps = [];
    const K = KINDS[kind];
    if (!K || !K.n) return;
    for (let i = 0; i < K.n; i++) this.ps.push({ x: Math.random(), y: Math.random(), s: Math.random(), ph: Math.random() * 6.28, d: 0.3 + Math.random() * 0.7 });
  }
  update(dt, calm) { if (!calm) this.t += dt; }
  /** ctx in CSS pixels. cam = world camera y. react = 0..1 pulse from perfects / level-ups (legendary maps). */
  draw(ctx, w, h, cam, map, calm, react = 0) {
    const K = KINDS[this.kind];
    if (!this.kind || this.kind === 'digits' || !K) return;
    if (this.kind === 'synth') return this.drawSynth(ctx, w, h, cam, calm, react);
    ctx.save();
    for (const p of this.ps) {
      const par = K.parallax ?? 0.35;
      let y = p.y * (h + 60) + this.t * K.rise * p.d - cam * par * p.d;
      const span = h + 60;
      y = ((y % span) + span) % span - 30;
      const x = p.x * w + (K.sway ? Math.sin(this.t * 0.8 + p.ph) * K.sway : 0) + (K.drift ? this.t * K.drift * 0.3 % w : 0);
      const size = K.size[0] + (K.size[1] - K.size[0]) * p.s;
      const tw = K.twinkle ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.t * 2.2 + p.ph)) : 0.7;
      const a = tw * (0.35 + 0.65 * p.d) * (1 + react * 0.8);
      if (K.colors) { ctx.fillStyle = K.colors[Math.floor(p.ph * 10) % K.colors.length]; ctx.globalAlpha = Math.min(1, a); }
      else { ctx.fillStyle = K.color + Math.min(1, a) + ')'; ctx.globalAlpha = 1; }
      ctx.beginPath();
      if (K.ring) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.2; ctx.arc(x % w, y, size, 0, 6.3); ctx.stroke(); }
      else if (K.rect) { ctx.save(); ctx.translate(x % w, y); ctx.rotate(p.ph + this.t); ctx.fillRect(-size, -size * 0.4, size * 2, size * 0.8); ctx.restore(); }
      else if (K.coin) { ctx.ellipse(x % w, y, size * Math.abs(Math.cos(this.t * 2 + p.ph)) + 0.6, size * 1.2, 0, 0, 6.3); ctx.fill(); }
      else if (K.soft) { const g = ctx.createRadialGradient(x % w, y, 0, x % w, y, size * 2); g.addColorStop(0, K.color + Math.min(1, a * 0.6) + ')'); g.addColorStop(1, K.color + '0)'); ctx.fillStyle = g; ctx.arc(x % w, y, size * 2, 0, 6.3); ctx.fill(); }
      else { ctx.arc(x % w, y, size, 0, 6.3); ctx.fill(); }
    }
    ctx.restore();
  }
  /** Synthwave: scrolling perspective grid below the horizon and distant mountains. */
  drawSynth(ctx, w, h, cam, calm, react) {
    const hy = h * 0.62;
    ctx.save();
    ctx.strokeStyle = `rgba(255,92,214,${0.22 + react * 0.25})`; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = -8; i <= 8; i++) { ctx.moveTo(w / 2 + i * 14, hy); ctx.lineTo(w / 2 + i * w * 0.22, h + 40); }
    const off = ((cam * 0.6 + this.t * 40) % 1 + 1) % 1;
    for (let i = 0; i < 14; i++) { const f = ((i + off) / 14); const y = hy + (h - hy + 40) * f * f; ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
    // mountains silhouette with neon edges
    ctx.beginPath();
    const pts = [0, 0.12, 0.2, 0.33, 0.45, 0.55, 0.66, 0.78, 0.88, 1];
    pts.forEach((px, i) => { const y = hy - (i % 2 ? 26 + ((i * 17) % 30) : 4); ctx.lineTo(px * w, y); });
    ctx.lineTo(w, hy); ctx.lineTo(0, hy); ctx.closePath();
    ctx.fillStyle = 'rgba(10,2,24,0.85)'; ctx.fill();
    ctx.strokeStyle = `rgba(120,240,255,${0.35 + react * 0.3})`; ctx.stroke();
    ctx.restore();
  }
}
