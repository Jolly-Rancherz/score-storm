// Particles, floating text, screen shake and flashes. Purely visual; the simulation never reads any of it.
const dotCache = new Map();
export function glowDot(color) {
  let c = dotCache.get(color);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.22, color); gr.addColorStop(0.55, color + '55'); gr.addColorStop(1, color + '00');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    dotCache.set(color, c);
  }
  return c;
}

export class FX {
  constructor() {
    this.p = [];
    this.pop = [];
    this.ripples = [];
    this.shakeAmp = 0; this.shakeT = 0; this.sx = 0; this.sy = 0;
    this.flash = null;
    this.calm = false;      // reduce motion
    this.noShake = false;   // reduce shake
    this.max = 520;
  }
  clear() { this.p.length = 0; this.pop.length = 0; this.ripples.length = 0; this.shakeAmp = 0; this.flash = null; }

  add(o) { if (this.p.length < this.max) this.p.push(o); }
  dots(x, y, color, n, speed = 160, life = 0.6, size = 7, grav = 260) {
    n = Math.ceil(n * (this.calm ? 0.35 : 1));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.65);
      this.add({ k: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.25, life: life * (0.6 + Math.random() * 0.6), max: life, size: size * (0.5 + Math.random() * 0.8), color, grav });
    }
  }
  shards(x, y, color, n, speed = 220, life = 0.9) {
    n = Math.ceil(n * (this.calm ? 0.35 : 1));
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.1 + Math.random() * 0.8), v = speed * (0.3 + Math.random() * 0.8);
      this.add({ k: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + Math.random() * 0.6), max: life, size: 3 + Math.random() * 6, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, color, grav: 700 });
    }
  }
  ring(x, y, color, r1 = 60, life = 0.45, width = 4) { this.add({ k: 'ring', x, y, life, max: life, r1, color, width }); }
  confetti(w, color) {
    if (this.calm) return;
    const cols = [color, '#19E6FF', '#FFD23F', '#FF2E93'];
    for (let i = 0; i < 70; i++) this.add({ k: 'shard', x: Math.random() * w, y: -10 - Math.random() * 120, vx: (Math.random() - 0.5) * 80, vy: 60 + Math.random() * 160, life: 2 + Math.random(), max: 3, size: 3 + Math.random() * 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, color: cols[i % 4], grav: 60 });
  }
  text(str, x, y, color, size = 18, life = 0.9, vy = -40) { this.pop.push({ str, x, y, color, size, life, max: life, vy }); }
  ripple(x, power) { this.ripples.push({ x, t: 0, power }); }
  shake(amp) { if (this.noShake || this.calm) return; this.shakeAmp = Math.max(this.shakeAmp, amp); }
  flashScreen(color, a = 0.35, life = 0.3) { if (this.calm) a *= 0.35; this.flash = { color, a, life, max: life }; }

  update(dt) {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i];
      q.life -= dt;
      if (q.life <= 0) { this.p[i] = this.p[this.p.length - 1]; this.p.pop(); continue; }
      if (q.k !== 'ring') { q.vy += (q.grav || 0) * dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.k === 'shard') q.rot += q.vr * dt; }
    }
    for (let i = this.pop.length - 1; i >= 0; i--) { const q = this.pop[i]; q.life -= dt; q.y += q.vy * dt; if (q.life <= 0) this.pop.splice(i, 1); }
    for (let i = this.ripples.length - 1; i >= 0; i--) { const r = this.ripples[i]; r.t += dt; if (r.t > 0.6) this.ripples.splice(i, 1); }
    if (this.flash) { this.flash.life -= dt; if (this.flash.life <= 0) this.flash = null; }
    if (this.shakeAmp > 0.05) {
      this.shakeAmp *= Math.exp(-9 * dt);
      this.sx = (Math.random() - 0.5) * 2 * this.shakeAmp; this.sy = (Math.random() - 0.5) * 2 * this.shakeAmp;
    } else { this.shakeAmp = 0; this.sx = this.sy = 0; }
  }

  /** Particles are drawn in world space with additive blending for the glow. */
  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const q of this.p) {
      const t = Math.max(0, q.life / q.max);
      if (q.k === 'dot') {
        const s = q.size * (0.4 + t) * 2.6;
        ctx.globalAlpha = Math.min(1, t * 1.4);
        ctx.drawImage(glowDot(q.color), q.x - s / 2, q.y - s / 2, s, s);
      } else if (q.k === 'shard') {
        ctx.globalAlpha = Math.min(1, t * 1.6);
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
        ctx.fillStyle = q.color; ctx.fillRect(-q.size / 2, -q.size / 4, q.size, q.size / 2);
        ctx.restore();
      } else if (q.k === 'ring') {
        const e = 1 - t;
        ctx.globalAlpha = t; ctx.strokeStyle = q.color; ctx.lineWidth = q.width * t + 0.5;
        ctx.beginPath(); ctx.arc(q.x, q.y, q.r1 * Math.sqrt(e), 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
  }
  drawText(ctx) {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const q of this.pop) {
      const t = q.life / q.max, e = 1 - t;
      const scale = e < 0.15 ? 0.6 + (e / 0.15) * 0.55 : 1.15 - Math.min(0.15, (e - 0.15));
      ctx.globalAlpha = Math.min(1, t * 2.2);
      ctx.font = `900 ${q.size * scale}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,8,24,0.75)'; ctx.lineJoin = 'round';
      ctx.strokeText(q.str, q.x, q.y);
      ctx.shadowColor = q.color; ctx.shadowBlur = 12;
      ctx.fillStyle = q.color; ctx.fillText(q.str, q.x, q.y);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
}
