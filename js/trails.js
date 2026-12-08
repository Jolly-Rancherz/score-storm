// Cosmetic trails (0.5): what follows the ball. Drawn from the ball's recent positions, lightly (a ribbon plus a few
// small shapes, capped), additive but faint so spikes always stay readable. Cosmetic only.
export const TRAILS = [
  { id: 'classic', rarity: 'starter', name: 'Comet', blurb: 'The classic soft cyan comet.', source: { type: 'free' }, kind: 'ribbon', cols: ['#19E6FF'] },
  { id: 'bubbles', rarity: 'common', name: 'Bubble Stream', blurb: 'Little bubbles wobbling behind you.', source: { type: 'run', key: 'bestCleanLevels', goal: 3 }, kind: 'bubbles', cols: ['#3DFFD2', '#A8FFF0'] },
  { id: 'sparks', rarity: 'common', name: 'Sunset Sparks', blurb: 'Warm sparks that drift and fade.', source: { type: 'run', key: 'bestTwoLevel', goal: 5 }, kind: 'sparks', cols: ['#FF7AC6', '#FFC46B'] },
  { id: 'frost', rarity: 'uncommon', name: 'Snowflake Drift', blurb: 'Tiny snowflakes tumble in your wake.', source: { type: 'run', key: 'bestCleanLevels', goal: 4 }, kind: 'flakes', cols: ['#E6F7FF', '#9FD8FF'] },
  { id: 'leaves', rarity: 'uncommon', name: 'Firefly Glow', blurb: 'Glowing fireflies blink behind the ball.', source: { type: 'run', key: 'bestTwoLevel', goal: 6 }, kind: 'fireflies', cols: ['#D6FF4D', '#8CFFB0'] },
  { id: 'candy', rarity: 'rare', name: 'Sugar Rush', blurb: 'Candy beads in a rainbow line.', source: { type: 'run', key: 'bestCleanLevels', goal: 5 }, kind: 'beads', cols: ['#FF5CC8', '#7DF0FF', '#FFE27A', '#B9FFB0'] },
  { id: 'magma', rarity: 'rare', name: 'Magma Drip', blurb: 'Molten drips cooling from yellow to red.', source: { type: 'run', key: 'bestTwoLevel', goal: 11 }, kind: 'drips', cols: ['#FFE14D', '#FF8A2B', '#FF3B3B'] },
  { id: 'synth', rarity: 'epic', name: 'Laser Ribbon', blurb: 'A twin neon ribbon in pink and cyan.', source: { type: 'run', key: 'bestCleanLevels', goal: 7 }, kind: 'twin', cols: ['#FF4FD8', '#3DF0FF'] },
  { id: 'stardust', rarity: 'epic', name: 'Stardust', blurb: 'Glittering stars spiral in your wake.', source: { type: 'run', key: 'bestTwoLevel', goal: 14 }, kind: 'stardust', cols: ['#FFFFFF', '#B9A6FF', '#7DF0FF'] },
  { id: 'royal', rarity: 'legendary', name: 'Royal Ribbons', blurb: 'Silk ribbons of rose and violet.', source: { type: 'run', key: 'bestCleanLevels', goal: 9 }, kind: 'silk', cols: ['#FF5CD6', '#B98CFF', '#FFFFFF'] },
  { id: 'aurora', rarity: 'legendary', name: 'Aurora Veil', blurb: 'A flowing veil of northern light.', source: { type: 'run', key: 'bestTwoLevel', goal: 16 }, kind: 'veil', cols: ['#5CFFB0', '#7DF0FF', '#C77DFF'] },
];
TRAILS.forEach((x) => { x.kind = 'trail'; });
export const trailById = (id) => TRAILS.find((t) => t.id === id) || TRAILS[0];

const hex = (c, a) => c + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');

/** pts: [{x,y}] oldest first. t: seconds. Budget: at most ~16 shapes per frame. */
export function drawTrail(ctx, tr, pts, t, reduced = false) {
  if (!tr || pts.length < 3) return;
  const n = pts.length, time = reduced ? 0 : t;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const ribbon = (col, width, alpha, off = 0) => {
    ctx.strokeStyle = col;
    for (let i = 1; i < n; i++) {
      const f = i / n;
      ctx.globalAlpha = alpha * f;
      ctx.lineWidth = width * f;
      ctx.beginPath(); ctx.moveTo(pts[i - 1].x + off * (1 - f), pts[i - 1].y); ctx.lineTo(pts[i].x + off * (1 - f), pts[i].y); ctx.stroke();
    }
  };
  switch (tr.kind) {
    case 'ribbon': ctx.globalCompositeOperation = 'lighter'; ribbon(tr.cols[0], 17, 0.35); break;
    case 'twin':
      ctx.globalCompositeOperation = 'lighter'; ribbon(tr.cols[0], 9, 0.55, -5); ribbon(tr.cols[1], 9, 0.55, 5); break;
    case 'silk': {
      ctx.globalCompositeOperation = 'lighter';
      tr.cols.forEach((c, k) => {
        ctx.strokeStyle = c;
        for (let i = 1; i < n; i++) {
          const f = i / n, w1 = Math.sin(i * 0.7 - time * 6 + k * 2) * 7 * (1 - f), w0 = Math.sin((i - 1) * 0.7 - time * 6 + k * 2) * 7 * (1 - (i - 1) / n);
          ctx.globalAlpha = 0.5 * f; ctx.lineWidth = 3.5 * f + 0.5;
          ctx.beginPath(); ctx.moveTo(pts[i - 1].x + w0, pts[i - 1].y); ctx.lineTo(pts[i].x + w1, pts[i].y); ctx.stroke();
        }
      });
      break;
    }
    case 'veil': {
      ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        for (let i = 0; i < n; i++) { const f = i / n, o = Math.sin(i * 0.45 + time * 3 + k * 2.1) * 12 * (1 - f * 0.6); ctx.lineTo(pts[i].x + o, pts[i].y); }
        for (let i = n - 1; i >= 0; i--) { const f = i / n, o = Math.sin(i * 0.45 + time * 3 + k * 2.1) * 12 * (1 - f * 0.6); ctx.lineTo(pts[i].x + o + 7, pts[i].y); }
        ctx.closePath(); ctx.fillStyle = hex(tr.cols[k], 0.16); ctx.fill();
      }
      break;
    }
    default: {
      // shape trails: a faint ribbon + up to 8 small shapes spaced along it
      ctx.globalCompositeOperation = 'lighter';
      ribbon(tr.cols[0], 8, 0.18);
      const step = Math.max(1, Math.floor(n / 8));
      for (let i = step; i < n; i += step) {
        const p = pts[i], f = i / n, wob = Math.sin(time * 4 + i) * 6 * (1 - f * 0.5);
        const x = p.x + wob, y = p.y, s = (2 + 4 * f);
        ctx.globalAlpha = 0.85 * f;
        const col = tr.cols[(i / step) % tr.cols.length | 0];
        ctx.fillStyle = col; ctx.strokeStyle = col;
        if (tr.kind === 'bubbles') { ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x, y, s, 0, 6.3); ctx.stroke(); }
        else if (tr.kind === 'sparks') { ctx.beginPath(); ctx.moveTo(x, y - s * 1.4); ctx.lineTo(x + s * 0.5, y); ctx.lineTo(x, y + s * 1.4); ctx.lineTo(x - s * 0.5, y); ctx.closePath(); ctx.fill(); }
        else if (tr.kind === 'flakes') {
          ctx.lineWidth = 1.2; ctx.beginPath();
          for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + time + i; ctx.moveTo(x - Math.cos(a) * s * 1.3, y - Math.sin(a) * s * 1.3); ctx.lineTo(x + Math.cos(a) * s * 1.3, y + Math.sin(a) * s * 1.3); }
          ctx.stroke();
        } else if (tr.kind === 'fireflies') { ctx.globalAlpha = (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * 5 + i))) * f; ctx.beginPath(); ctx.arc(x, y, s * 0.9, 0, 6.3); ctx.fill(); }
        else if (tr.kind === 'beads') { ctx.beginPath(); ctx.arc(x, y, s, 0, 6.3); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(x - s * 0.3, y - s * 0.3, s * 0.3, 0, 6.3); ctx.fill(); }
        else if (tr.kind === 'drips') { ctx.beginPath(); ctx.moveTo(x, y - s * 1.6); ctx.quadraticCurveTo(x + s, y, x, y + s); ctx.quadraticCurveTo(x - s, y, x, y - s * 1.6); ctx.fill(); }
        else if (tr.kind === 'stardust') {
          const a0 = time * 2 + i; ctx.save(); ctx.translate(x, y); ctx.rotate(a0); ctx.beginPath();
          for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, rr = k % 2 ? s * 0.45 : s * 1.2; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
          ctx.closePath(); ctx.fill(); ctx.restore();
        }
      }
    }
  }
  ctx.restore();
}
