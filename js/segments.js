// Neon alarm-clock lettering. One 16-segment engine draws the score digits, the title and the PLAY label,
// so every piece of text in the game shares the same look.
const S = {
  a1: [0, 0, .5, 0], a2: [.5, 0, 1, 0], d1: [0, 2, .5, 2], d2: [.5, 2, 1, 2],
  b: [1, 0, 1, 1], c: [1, 1, 1, 2], e: [0, 1, 0, 2], f: [0, 0, 0, 1],
  g1: [0, 1, .5, 1], g2: [.5, 1, 1, 1], i: [.5, 0, .5, 1], l: [.5, 1, .5, 2],
  h: [0, 0, .5, 1], j: [1, 0, .5, 1], k: [.5, 1, 1, 2], m: [.5, 1, 0, 2],
};
const G = {
  '0': 'a1 a2 b c d1 d2 e f', '1': 'b c', '2': 'a1 a2 b g1 g2 e d1 d2', '3': 'a1 a2 b g1 g2 c d1 d2',
  '4': 'f g1 g2 b c', '5': 'a1 a2 f g1 g2 c d1 d2', '6': 'a1 a2 f g1 g2 e c d1 d2', '7': 'a1 a2 b c',
  '8': 'a1 a2 b c d1 d2 e f g1 g2', '9': 'a1 a2 b c d1 d2 f g1 g2',
  S: 'a1 a2 f g1 g2 c d1 d2', C: 'a1 a2 f e d1 d2', O: 'a1 a2 b c d1 d2 e f', R: 'a1 a2 b f e g1 g2 k',
  E: 'a1 a2 f e d1 d2 g1', T: 'a1 a2 i l', M: 'f e b c h j',
  P: 'a1 a2 b f e g1 g2', L: 'f e d1 d2', A: 'a1 a2 b c e f g1 g2', Y: 'h j l',
  H: 'f e b c g1 g2', F: 'a1 a2 f e g1',
  B: 'a1 a2 b c d1 d2 e f g1 g2', U: 'f e d1 d2 b c', N: 'f e b c h k', D: 'a1 i l d1 b c',
};
for (const k of Object.keys(G)) G[k] = G[k].split(' ');

/** Segment lines for a glyph in unit space (x 0..1, y 0..2). */
export function glyphSegs(ch) { return (G[ch] || []).map((n) => S[n]); }
export const ALL_SEGS = Object.values(S);

/**
 * Draw a glyph into a box. opts: color, ghost (colour for unlit segments, or null), thick, gap, skew,
 * glow (0..1 strength), core (colour of the hot centre line), alpha.
 */
export function drawGlyph(ctx, ch, x, y, w, h, o = {}) {
  const thick = o.thick ?? w * 0.18;
  const gap = o.gap ?? thick * 0.55;
  const skew = o.skew ?? 0.1;
  const half = h / 2;
  const lit = G[ch] || [];
  const place = (seg) => {
    let [x1, y1, x2, y2] = seg;
    const dx = (x2 - x1) * w, dy = (y2 - y1) * half;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const px1 = x + x1 * w + ux * gap, py1 = y + y1 * half + uy * gap;
    const px2 = x + x2 * w - ux * gap, py2 = y + y2 * half - uy * gap;
    return [px1 + (y + h - py1) * skew, py1, px2 + (y + h - py2) * skew, py2];
  };
  const path = (names) => {
    ctx.beginPath();
    for (const n of names) { const [a, b, c, d] = place(S[n]); ctx.moveTo(a, b); ctx.lineTo(c, d); }
  };
  ctx.save();
  ctx.lineCap = 'round';
  if (o.ghost) {
    path(Object.keys(S).filter((n) => ['a1', 'a2', 'b', 'c', 'd1', 'd2', 'e', 'f', 'g1', 'g2'].includes(n)));
    ctx.strokeStyle = o.ghost; ctx.lineWidth = thick * 0.9; ctx.stroke();
  }
  if (lit.length) {
    path(lit);
    const glow = o.glow ?? 1;
    const base = o.alpha ?? 1;
    if (glow > 0) {
      ctx.strokeStyle = o.color; ctx.lineWidth = thick * 3.2; ctx.globalAlpha = 0.10 * glow * base; ctx.stroke();
      ctx.lineWidth = thick * 2.0; ctx.globalAlpha = 0.20 * glow * base; ctx.stroke();
    }
    ctx.globalAlpha = base;
    ctx.lineWidth = thick; ctx.strokeStyle = o.color; ctx.stroke();
    ctx.lineWidth = thick * 0.34; ctx.strokeStyle = o.core ?? '#ffffff'; ctx.globalAlpha = 0.85 * base; ctx.stroke();
  }
  ctx.restore();
}

/** Width of a run of text drawn with drawText. */
export function textWidth(str, cw, gap) { return str.length * cw + (str.length - 1) * gap; }

export function drawText(ctx, str, cx, y, cw, ch, gap, o = {}) {
  const total = textWidth(str, cw, gap);
  let x = cx - total / 2;
  for (const c of str) { drawGlyph(ctx, c, x, y, cw, ch, o); x += cw + gap; }
}

/** Inline SVG for a short label (used for the PLAY button so it matches the in-game lettering). */
export function textSVG(str, { h = 36, color = '#fff', core = null, thick = 0.17 } = {}) {
  const w = h * 0.5, gap = h * 0.28, t = h * thick;
  const pad = t * 1.2;
  const total = str.length * w + (str.length - 1) * gap + pad * 2;
  let lines = '';
  let x0 = pad;
  for (const ch of str) {
    for (const [x1, y1, x2, y2] of glyphSegs(ch)) {
      const g = t * 0.55;
      const dx = (x2 - x1) * w, dy = (y2 - y1) * h / 2, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
      const ax = x0 + x1 * w + ux * g, ay = pad + y1 * h / 2 + uy * g, bx = x0 + x2 * w - ux * g, by = pad + y2 * h / 2 - uy * g;
      lines += `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}"/>`;
    }
    x0 += w + gap;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total.toFixed(1)} ${(h + pad * 2).toFixed(1)}" aria-hidden="true">`
    + `<g stroke="${color}" stroke-width="${t.toFixed(1)}" stroke-linecap="round" fill="none">${lines}</g>`
    + (core ? `<g stroke="${core}" stroke-width="${(t * 0.3).toFixed(1)}" stroke-linecap="round" fill="none" opacity=".8">${lines}</g>` : '') + '</svg>';
}

// ---- sprite cache: glowing digits and blocks are drawn once, then blitted every frame -------------
const cache = new Map();
export function sprite(key, w, h, dpr, pad, draw) {
  const k = key + '|' + dpr;
  let s = cache.get(k);
  if (!s) {
    const c = document.createElement('canvas');
    c.width = Math.ceil((w + pad * 2) * dpr);
    c.height = Math.ceil((h + pad * 2) * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.translate(pad, pad);
    draw(g);
    s = { c, pad };
    cache.set(k, s);
  }
  return s;
}
export function clearSprites() { cache.clear(); }
export function blit(ctx, s, x, y, w, h) {
  ctx.drawImage(s.c, x - s.pad, y - s.pad, w + s.pad * 2, h + s.pad * 2);
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16), t = amt < 0 ? 0 : 255, k = Math.abs(amt);
  const c = (v) => Math.round(v + (t - v) * k);
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}
/** A falling gem: chunky, glossy and softly lit, with the score digit that broke off the counter on its face. */
export function gemSprite(ch, w, h, col, pal, dpr) {
  return sprite(`gem|${ch}|${Math.round(w)}|${Math.round(h)}|${col}|${pal.solid}`, w, h, dpr, 18, (g) => {
    const r = Math.min(w, h) * 0.3;
    const body = (i = 2) => { g.beginPath(); g.roundRect(i, i, w - 2 * i, h - 2 * i, r); };
    if (!pal.solid) { g.save(); g.shadowColor = col; g.shadowBlur = 14; body(); g.fillStyle = col; g.fill(); g.restore(); }
    if (pal.solid) { body(); g.fillStyle = col; g.fill(); }
    else {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, shade(col, 0.32)); gr.addColorStop(0.5, col); gr.addColorStop(1, shade(col, -0.5));
      body(); g.fillStyle = gr; g.fill();
      g.save(); body(); g.clip();
      const hl = g.createRadialGradient(w * 0.3, h * 0.2, 0, w * 0.3, h * 0.2, w * 0.6);
      hl.addColorStop(0, 'rgba(255,255,255,0.7)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hl; g.fillRect(0, 0, w, h);
      g.beginPath(); g.ellipse(w / 2, h * 0.17, w * 0.34, h * 0.09, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fill();
      const rim = g.createLinearGradient(0, h * 0.6, 0, h);
      rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(0,0,0,0.3)');
      g.fillStyle = rim; g.fillRect(0, 0, w, h);
      g.restore();
    }
    g.lineWidth = pal.solid ? 3 : 2.2; g.strokeStyle = pal.solid ? '#ffffff' : shade(col, 0.6); body(); g.stroke();
    const dw = w * 0.46, dh = h * 0.56, ox = (w - dw) / 2, oy = (h - dh) / 2 + h * 0.015;
    if (!pal.solid) drawGlyph(g, ch, ox, oy + 2.5, dw, dh, { color: 'rgba(40,0,30,0.45)', core: 'rgba(40,0,30,0.45)', glow: 0, thick: dw * 0.22 });
    drawGlyph(g, ch, ox, oy, dw, dh, { color: pal.solid ? pal.bg : '#ffffff', core: pal.solid ? pal.bg : '#ffffff', glow: 0, thick: dw * 0.22 });
  });
}

/** The lit segment lines of a glyph in pixel space (same geometry drawGlyph uses). Used by the loading animation. */
export function glyphLines(ch, x, y, w, h, o = {}) {
  const thick = o.thick ?? w * 0.18;
  const gap = o.gap ?? thick * 0.55;
  const skew = o.skew ?? 0.1;
  const half = h / 2;
  return glyphSegs(ch).map(([x1, y1, x2, y2]) => {
    const dx = (x2 - x1) * w, dy = (y2 - y1) * half;
    const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const px1 = x + x1 * w + ux * gap, py1 = y + y1 * half + uy * gap;
    const px2 = x + x2 * w - ux * gap, py2 = y + y2 * half - uy * gap;
    return [px1 + (y + h - py1) * skew, py1, px2 + (y + h - py2) * skew, py2];
  });
}

/** Stroke a batch of lines with the neon look (soft halo, solid colour, hot core). */
export function drawLines(ctx, lines, { color, core = '#fff', thick = 8, glow = 1, alpha = 1 }) {
  if (!lines.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [a, b, c, d] of lines) { ctx.moveTo(a, b); ctx.lineTo(c, d); }
  ctx.strokeStyle = color;
  if (glow > 0) {
    ctx.lineWidth = thick * 3.2; ctx.globalAlpha = 0.10 * glow * alpha; ctx.stroke();
    ctx.lineWidth = thick * 2.0; ctx.globalAlpha = 0.20 * glow * alpha; ctx.stroke();
  }
  ctx.globalAlpha = alpha; ctx.lineWidth = thick; ctx.stroke();
  ctx.strokeStyle = core; ctx.lineWidth = thick * 0.34; ctx.globalAlpha = 0.85 * alpha; ctx.stroke();
  ctx.restore();
}
