// Cosmetic shells (0.5): 10 looks for the shells around the ball, plus a generic, data-driven unlock system.
// Looks are cosmetic only: nothing here changes the simulation (radius, hits and scoring stay the same).
//
// Unlock sources are data: each shell lists a `source` such as { type: 'stat', key: 'runs', goal: 3 }.
// New source types (quests, achievements, events...) can be added to SOURCES later without touching the UI.

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Where unlock progress comes from. Each source: value(data) -> number, and text(goal) -> words. */
export const SOURCES = {
  free: { value: () => 1, text: () => 'Yours from the start' },
  stat: {
    value: (d, s) => {
      const st = d.stats || {};
      return ({ runs: d.runs, best: d.best, dailyRuns: d.dailyRuns, bits: st.bits, shells: st.shells, cracks: st.cracks, perfects: st.perfects, bestTier: st.bestTier, time: st.time })[s.key] || 0;
    },
    text: (s) => ({
      runs: `Play ${s.goal} runs`, best: `Reach a best score of ${s.goal}`, dailyRuns: `Finish ${s.goal} daily runs`,
      bits: `Collect ${s.goal} glow bits`, shells: `Grow ${s.goal} shells`, cracks: `Be saved by a shell ${s.goal} times`,
      perfects: `Land ${s.goal} PERFECT bounces`, bestTier: `Reach Level ${s.goal}`, time: `Play for ${Math.round(s.goal / 60)} minutes in total`,
    })[s.key] || 'Keep playing',
  },
  badge: { value: (d, s) => (d.badges && d.badges[s.id] ? 1 : 0), text: () => 'Earn a badge' },
  // single-run skill feats (0.6): each stat is the best one run has ever done (see Store.recordRun)
  run: {
    value: (d, s) => (d.stats || {})[s.key] || 0,
    text: (s) => ({
      bestScore: `Score ${s.goal} in a single run`,
      bestLevel: `Reach Level ${s.goal} in a single run`,
      bestPerfectRun: `Land ${s.goal} PERFECT bounces in a single run`,
      bestPerfectStreak: `Land ${s.goal} PERFECT bounces in a row`,
      bestCombo: `Chain ${s.goal} CLOSE, PERFECT or glow-bit hits in a row`,
      bestCleanLevels: `Clear ${s.goal} levels in a row without losing a shell`,
      bestFullLevel: `Carry 3 shells through ${s.goal} whole level${s.goal === 1 ? '' : 's'} in a row`,
      bestTwoLevel: `Carry 2 or more shells through ${s.goal} whole levels in a row`,
    })[s.key] || 'Pull off the feat',
  },
};

export const SHELL_STYLES = [
  // the free default, kept apart from the 10 unlockable shells
  { id: 'classic', rarity: 'starter', fx: { tier: 0 }, name: 'Classic Glass', blurb: 'Clear glass in gold, mint and lavender.', flavour: 'Where every legend starts.', source: { type: 'free' },
    cols: ['#FFD23F', '#5CFFB0', '#B98CFF'], rim: 'solid', pattern: 'none', shards: ['#ffffff', '#FFD23F', '#B98CFF'] },
  { id: 'bubble', rarity: 'common', fx: { tier: 1 }, name: 'Bubble Trouble', blurb: 'Soapy bubbles with rainbow edges.', flavour: 'Pop goes the spike.', source: { type: 'run', key: 'bestScore', goal: 450 },
    cols: ['#8FE9FF', '#B9F3FF', '#E6FBFF'], rim: 'solid', pattern: 'bubbles', shards: ['#CFF6FF', '#ffffff'] },
  { id: 'honeycomb', rarity: 'common', fx: { tier: 1 }, name: 'Honeycomb Hustle', blurb: 'Warm honey cells.', flavour: 'Sweet, sticky, unbreakable-ish.', source: { type: 'run', key: 'bestLevel', goal: 10 },
    cols: ['#FFC53D', '#FFD86B', '#FFE9A3'], rim: 'solid', pattern: 'honeycomb', shards: ['#FFC53D', '#FFE9A3'] },
  { id: 'ice', rarity: 'uncommon', fx: { tier: 2, anim: true }, name: 'Frostbite', blurb: 'Frosty blue with icy cracks.', flavour: 'Cold hands, sharp eyes.', source: { type: 'run', key: 'bestLevel', goal: 14 },
    cols: ['#9FD8FF', '#CDEEFF', '#EAF8FF'], rim: 'solid', pattern: 'frost', shards: ['#DDF3FF', '#ffffff', '#9FD8FF'] },
  { id: 'crystal', rarity: 'uncommon', fx: { tier: 2, anim: true }, name: 'Crystal Clear', blurb: 'Faceted like a cut gem.', flavour: 'Cut for champions.', source: { type: 'run', key: 'bestScore', goal: 700 },
    cols: ['#7CF5E6', '#A9F8EE', '#D6FCF7'], rim: 'facets', pattern: 'facets', shards: ['#7CF5E6', '#ffffff'] },
  { id: 'neon', rarity: 'rare', fx: { tier: 3, anim: true }, name: 'Neon Halo', blurb: 'Electric rings in cyan and yellow.', flavour: 'Lit up and locked in.', source: { type: 'run', key: 'bestLevel', goal: 17 },
    cols: ['#19E6FF', '#FFD23F', '#7DF0FF'], rim: 'double', pattern: 'none', shards: ['#19E6FF', '#FFD23F'] },
  { id: 'lava', rarity: 'rare', fx: { tier: 3, anim: true }, name: 'Molten Magma', blurb: 'Molten cracks glowing orange.', flavour: 'Forged in the core.', source: { type: 'run', key: 'bestScore', goal: 850 },
    cols: ['#FF8A2B', '#FFB05C', '#FFD08A'], rim: 'solid', pattern: 'lava', shards: ['#FF8A2B', '#FFD23F', '#7a2a00'] },
  { id: 'galaxy', rarity: 'epic', fx: { tier: 4, anim: true }, name: 'Starlight Swirl', blurb: 'Deep space, stars and a swirl.', flavour: 'A whole sky in a shell.', source: { type: 'run', key: 'bestScore', goal: 1000 },
    cols: ['#8C7BFF', '#B3A6FF', '#D8D1FF'], rim: 'solid', pattern: 'stars', shards: ['#B3A6FF', '#ffffff', '#FFD23F'] },
  { id: 'gold', rarity: 'epic', fx: { tier: 4, anim: true }, name: 'Midas Touch', blurb: 'Polished gold with a bright shine.', flavour: 'Everything you touch turns gold.', source: { type: 'run', key: 'bestLevel', goal: 20 },
    cols: ['#FFC93C', '#FFDD70', '#FFF0B0'], rim: 'solid', pattern: 'shine', shards: ['#FFC93C', '#FFF0B0'] },
  { id: 'prism', rarity: 'legendary', fx: { tier: 5, anim: true }, name: 'Prism Royale', blurb: 'Splits light into every colour.', flavour: 'Light bends to your will.', source: { type: 'run', key: 'bestLevel', goal: 30 },
    cols: ['#19E6FF', '#FFD23F', '#B98CFF'], rim: 'prism', pattern: 'prism', shards: ['#19E6FF', '#FFD23F', '#B98CFF', '#5CFFB0'] },
  { id: 'aurora', rarity: 'legendary', fx: { tier: 5, anim: true }, name: 'Aurora Eternal', blurb: 'Ribbons of northern light.', flavour: 'The sky dances when you bounce.', source: { type: 'run', key: 'bestScore', goal: 1550 },
    cols: ['#5CFFB0', '#7DF0FF', '#C77DFF'], rim: 'solid', pattern: 'aurora', shards: ['#5CFFB0', '#7DF0FF', '#C77DFF'] },
];

SHELL_STYLES.forEach((x) => { x.kind = 'shell'; });
export const styleById = (id) => SHELL_STYLES.find((s) => s.id === id) || SHELL_STYLES[0];

/** Rarity tiers: colour plus an icon and a label, so they read without colour (colour-blind friendly). */
export const RARITY = {
  starter: { label: 'STARTER', icon: '◇', color: '#EAF2FF', glow: 'rgba(234,242,255,0.3)', rank: -1 },
  common: { label: 'COMMON', icon: '●', color: '#C9D3E6', glow: 'rgba(201,211,230,0.35)', rank: 0 },
  uncommon: { label: 'UNCOMMON', icon: '◆', color: '#5CFF8F', glow: 'rgba(92,255,143,0.4)', rank: 1 },
  rare: { label: 'RARE', icon: '▲', color: '#4FA8FF', glow: 'rgba(79,168,255,0.45)', rank: 2 },
  epic: { label: 'EPIC', icon: '✦', color: '#C77DFF', glow: 'rgba(199,125,255,0.5)', rank: 3 },
  legendary: { label: 'LEGENDARY', icon: '★', color: '#FFC53D', glow: 'rgba(255,197,61,0.6)', rank: 4 },
};

/** Progress toward a shell's unlock: { value, goal, frac, done, text }. */
export function unlockProgress(style, data) {
  const src = SOURCES[style.source.type] || SOURCES.free;
  const goal = style.source.goal ?? 1;
  const value = src.value(data, style.source);
  // `owned` = earned before (under the 0.5 rules, or by a feat already pulled off): never taken away
  const owned = !!(style.kind && data.cosmetics && data.cosmetics.owned && data.cosmetics.owned[style.kind] && data.cosmetics.owned[style.kind][style.id]);
  return { value, goal, frac: owned ? 1 : clamp01(value / goal), done: owned || value >= goal, text: src.text(style.source) };
}
export const isUnlocked = (style, data) => unlockProgress(style, data).done;
export const unlockedIds = (data) => SHELL_STYLES.filter((s) => isUnlocked(s, data)).map((s) => s.id);

/** Shells that are unlocked but the player hasn't been told about yet. */
export function unseenUnlocks(data) {
  const seen = (data.cosmetics && data.cosmetics.seen) || {};
  return SHELL_STYLES.filter((s) => s.source.type !== 'free' && isUnlocked(s, data) && !seen[s.id]);
}

// ---- drawing ------------------------------------------------------------------------------------
// Draws one shell layer of radius R centred at (0,0) in ctx. `k` = layer (1..3), `t` = time for shimmer.
function hex(c, a) { return c + Math.round(clamp01(a) * 255).toString(16).padStart(2, '0'); }
function ring(c, r) { c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); }

export function drawShellLayer(c, style, k, R, t = 0, pal = null, reduced = false) {
  const solid = pal && pal.solid;
  let col = style.cols[k - 1] || style.cols[0];
  if (solid) col = [pal.spark, '#FFFFFF', pal.warn][k - 1];
  const time = reduced ? 0 : t;
  c.save();
  ring(c, R - 1.5);
  c.save(); c.clip();
  // glass body
  const gr = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R);
  gr.addColorStop(0, hex(col, 0.06)); gr.addColorStop(0.72, hex(col, style.pattern === 'stars' ? 0.3 : 0.17)); gr.addColorStop(1, hex(col, 0.5));
  c.fillStyle = gr; c.fillRect(-R, -R, R * 2, R * 2);
  const P = style.pattern;
  c.lineWidth = Math.max(1, R * 0.035);
  if (P === 'honeycomb') {
    const s = R * 0.26, h = s * Math.sqrt(3);
    c.strokeStyle = hex(col, 0.75);
    for (let row = -4; row <= 4; row++) for (let q = -5; q <= 5; q++) {
      const x = q * s * 1.5, y = row * h + (q % 2 ? h / 2 : 0);
      c.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; c.lineTo(x + Math.cos(a) * s * 0.92, y + Math.sin(a) * s * 0.92); } c.closePath(); c.stroke();
    }
  } else if (P === 'bubbles') {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + k, rr = R * (0.55 + 0.38 * ((i * 7) % 5) / 5), br = R * (0.07 + 0.06 * ((i * 3) % 4) / 4);
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr + Math.sin(time * 1.3 + i) * R * 0.03;
      c.beginPath(); c.arc(x, y, br, 0, 6.3); c.strokeStyle = 'rgba(255,255,255,0.75)'; c.stroke();
    }
    const rb = c.createLinearGradient(-R, -R, R, R);
    ['#ff9ad5', '#ffe27a', '#8dffc9', '#8fd8ff', '#c9a6ff'].forEach((cc, i, arr) => rb.addColorStop(i / (arr.length - 1), hex(cc, 0.55)));
    ring(c, R - 3); c.strokeStyle = rb; c.lineWidth = R * 0.08; c.stroke();
  } else if (P === 'frost') {
    c.strokeStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3, x0 = Math.cos(a) * R, y0 = Math.sin(a) * R;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55);
      for (const f of [0.7, 0.82]) for (const s of [-1, 1]) { c.moveTo(Math.cos(a) * R * f, Math.sin(a) * R * f); c.lineTo(Math.cos(a + s * 0.35) * R * (f - 0.12), Math.sin(a + s * 0.35) * R * (f - 0.12)); }
      c.stroke();
    }
  } else if (P === 'facets') {
    c.strokeStyle = hex('#ffffff', 0.55);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, b = ((i + 1) / 10) * Math.PI * 2;
      c.beginPath(); c.moveTo(Math.cos(a) * R, Math.sin(a) * R); c.lineTo(Math.cos(b) * R * 0.62, Math.sin(b) * R * 0.62); c.stroke();
      if (i % 2) { c.fillStyle = hex(col, 0.18); c.beginPath(); c.moveTo(Math.cos(a) * R, Math.sin(a) * R); c.lineTo(Math.cos(b) * R, Math.sin(b) * R); c.lineTo(Math.cos(b) * R * 0.62, Math.sin(b) * R * 0.62); c.closePath(); c.fill(); }
    }
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; c.lineTo(Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.62); } c.closePath(); c.stroke();
  } else if (P === 'lava') {
    c.strokeStyle = '#FFD23F'; c.lineWidth = Math.max(1.2, R * 0.05); c.shadowColor = '#FF8A2B'; c.shadowBlur = solid ? 0 : R * 0.2;
    const cracks = [[-1, -0.2, -0.5, 0.1, -0.7, 0.6], [0.3, -1, 0.1, -0.5, 0.45, -0.2, 0.2, 0.3], [1, 0.5, 0.6, 0.4, 0.7, 0.9], [-0.3, 1, -0.1, 0.6, 0.1, 0.8]];
    for (const cr of cracks) { c.beginPath(); for (let i = 0; i < cr.length; i += 2) c.lineTo(cr[i] * R, cr[i + 1] * R); c.stroke(); }
    c.shadowBlur = 0;
  } else if (P === 'stars') {
    c.fillStyle = 'rgba(20,10,60,0.35)'; c.fillRect(-R, -R, R * 2, R * 2);
    c.save(); c.rotate(time * 0.4);
    c.strokeStyle = hex('#E6E0FF', 0.45); c.lineWidth = R * 0.12;
    c.beginPath(); for (let a = 0; a < 9; a += 0.2) { const rr = R * a / 9; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.stroke();
    c.restore();
    for (let i = 0; i < 16; i++) {
      const a = i * 2.399, rr = R * Math.sqrt(((i * 37) % 100) / 100) * 0.95;
      const tw = 0.5 + 0.5 * Math.sin(time * 3 + i);
      c.fillStyle = `rgba(255,255,255,${0.35 + 0.6 * tw})`; c.beginPath(); c.arc(Math.cos(a) * rr, Math.sin(a) * rr, R * (0.025 + 0.02 * tw), 0, 6.3); c.fill();
    }
  } else if (P === 'shine') {
    const sh = c.createLinearGradient(-R, -R, R, R);
    const p = 0.5 + 0.3 * Math.sin(time * 1.2);
    sh.addColorStop(0, hex('#ffffff', 0)); sh.addColorStop(clamp01(p - 0.12), hex('#ffffff', 0)); sh.addColorStop(p, hex('#ffffff', 0.6)); sh.addColorStop(clamp01(p + 0.12), hex('#ffffff', 0)); sh.addColorStop(1, hex('#ffffff', 0));
    c.fillStyle = sh; c.fillRect(-R, -R, R * 2, R * 2);
    const gold = c.createLinearGradient(0, -R, 0, R); gold.addColorStop(0, hex('#FFF3C4', 0.35)); gold.addColorStop(1, hex('#B8770A', 0.3));
    c.fillStyle = gold; c.fillRect(-R, -R, R * 2, R * 2);
  } else if (P === 'aurora') {
    for (let i = 0; i < 3; i++) {
      const col = style.cols[i], ph = time * (0.6 + i * 0.25) + i * 2;
      c.beginPath();
      for (let x = -R; x <= R; x += 3) c.lineTo(x, -R * 0.35 + i * R * 0.32 + Math.sin(x / R * 3 + ph) * R * 0.16);
      c.strokeStyle = hex(col, 0.8); c.lineWidth = R * 0.16; c.shadowColor = col; c.shadowBlur = solid ? 0 : R * 0.25; c.stroke(); c.shadowBlur = 0;
    }
  } else if (P === 'prism') {
    c.save(); c.rotate(time * 0.5);
    const pr = c.createConicGradient ? c.createConicGradient(0, 0, 0) : null;
    if (pr) { ['#19E6FF', '#5CFFB0', '#FFD23F', '#FF9AD5', '#B98CFF', '#19E6FF'].forEach((cc, i, arr) => pr.addColorStop(i / (arr.length - 1), hex(cc, 0.32))); c.fillStyle = pr; c.fillRect(-R, -R, R * 2, R * 2); }
    c.restore();
  }
  c.restore();
  // rim
  if (!solid) { c.save(); c.shadowColor = col; c.shadowBlur = R * 0.3; ring(c, R - 1.5); c.lineWidth = Math.max(2, R * 0.06); c.strokeStyle = col; c.stroke(); c.restore(); }
  ring(c, R - 1.5); c.lineWidth = Math.max(1.4, R * (solid ? 0.07 : 0.04)); c.strokeStyle = solid ? col : '#ffffff'; c.globalAlpha = solid ? 1 : 0.75;
  if (style.rim === 'facets') { c.beginPath(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.lineTo(Math.cos(a) * (R - 1.5), Math.sin(a) * (R - 1.5)); } c.closePath(); }
  c.stroke(); c.globalAlpha = 1;
  if (style.rim === 'double') { ring(c, R - 1.5 - R * 0.12); c.lineWidth = Math.max(1, R * 0.03); c.strokeStyle = style.cols[(k) % 3]; c.stroke(); }
  if (style.rim === 'prism' && c.createConicGradient) {
    const pr = c.createConicGradient(time * 0.6, 0, 0);
    ['#19E6FF', '#5CFFB0', '#FFD23F', '#FF9AD5', '#B98CFF', '#19E6FF'].forEach((cc, i, arr) => pr.addColorStop(i / (arr.length - 1), cc));
    ring(c, R - 1.5); c.strokeStyle = pr; c.lineWidth = Math.max(2, R * 0.07); c.stroke();
  }
  // glass highlight
  c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = Math.max(1.5, R * 0.05);
  const sh = Math.sin(time * 1.5 + k) * 0.2;
  c.beginPath(); c.arc(0, 0, R * 0.82, Math.PI * (1.1 + sh), Math.PI * (1.42 + sh)); c.stroke();
  // rare and up: a slow shimmer band sweeping across the glass
  const ft = (style.fx && style.fx.tier) || 0;
  if (ft >= 3 && !reduced) {
    c.save(); ring(c, R - 1.5); c.clip();
    const p = ((t * 0.35) % 1.6) - 0.3, sx = -R + 2 * R * p;
    const sh = c.createLinearGradient(sx - R * 0.35, -R, sx + R * 0.35, R);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, `rgba(255,255,255,${ft >= 5 ? 0.32 : 0.2})`); sh.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sh; c.fillRect(-R, -R, R * 2, R * 2);
    c.restore();
  }
  // legendary: an orbiting sparkle and a second thin outer ring
  if (ft >= 5) {
    c.save();
    ring(c, R + R * 0.07); c.lineWidth = Math.max(1, R * 0.025); c.strokeStyle = hex(style.cols[2] || col, 0.7); c.setLineDash([R * 0.25, R * 0.18]); c.lineDashOffset = -t * R * 0.3; c.stroke();
    c.setLineDash([]);
    for (let i = 0; i < 2; i++) {
      const a = t * 1.6 + i * Math.PI, x = Math.cos(a) * (R + R * 0.07), y = Math.sin(a) * (R + R * 0.07), z = R * 0.09;
      c.fillStyle = '#fff'; c.shadowColor = style.cols[0]; c.shadowBlur = solid ? 0 : z * 2;
      c.beginPath(); c.moveTo(x, y - z); c.lineTo(x + z * 0.45, y); c.lineTo(x, y + z); c.lineTo(x - z * 0.45, y); c.closePath(); c.fill();
    }
    c.restore();
  }
  c.restore();
}
