// Generates the app icon (SVG) in code and exports every PWA size, plus the iPhone launch images.
// Run: node tools/make_icons.mjs   (needs Playwright WebKit)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('/workspace/cookbook/tools/');
const { webkit } = require('playwright');

const NAVY = '#070B1F', PINK = '#FF2E93', CYAN = '#19E6FF', YEL = '#FFD23F';

const GOLD = '#FFD23F', LAV = '#B98CFF';

/** A glowing cyan ball wrapped in gold and lavender see-through shells, zigzag-falling between two spiked neon walls. */
export function iconSVG({ scale = 1, rounded = false, bare = false } = {}) {
  const spikes = (x, dir) => {
    let out = `<line x1="${x}" y1="0" x2="${x}" y2="512" stroke="${PINK}" stroke-width="8"/>`;
    for (let y = -8; y < 512; y += 46) out += `<path d="M${x} ${y} L${x + dir * 34} ${y + 23} L${x} ${y + 46} Z" fill="${PINK}" stroke="#ff9fd0" stroke-width="2" stroke-linejoin="round"/>`;
    return `<g filter="url(#glowS)">${out}</g>`;
  };
  const bit = (x, y, r) => `<path d="M${x} ${y - r} L${x + r * 0.72} ${y} L${x} ${y + r} L${x - r * 0.72} ${y} Z" fill="url(#bit)" stroke="#fff8c8" stroke-width="2.5" stroke-linejoin="round"/>`;
  const art = `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <!-- zigzag path of the fall -->
    <polyline points="150,40 414,168 306,222" fill="none" stroke="${CYAN}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" opacity=".38" filter="url(#glowS)"/>
    <polyline points="150,40 414,168 306,222" fill="none" stroke="#dffbff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>
    <!-- bounce sparks on the right wall -->
    <g stroke="${YEL}" stroke-width="7" stroke-linecap="round" filter="url(#glowS)">
      <line x1="372" y1="150" x2="344" y2="116"/><line x1="360" y1="184" x2="316" y2="190"/><line x1="384" y1="208" x2="352" y2="234"/>
    </g>
    <!-- glow bits -->
    <g filter="url(#glowS)">${bit(384, 318, 20)}${bit(342, 452, 15)}</g>
    <!-- the shelled ball -->
    <g transform="translate(200 330)">
      <circle r="128" fill="url(#shellOuter)" stroke="${LAV}" stroke-width="9" filter="url(#glowS)"/>
      <circle r="128" fill="none" stroke="#e6d9ff" stroke-width="3" opacity=".8"/>
      <path d="M-92 -40 A104 104 0 0 1 -30 -100" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".8"/>
      <circle r="92" fill="url(#shellInner)" stroke="${GOLD}" stroke-width="9" filter="url(#glowS)"/>
      <circle r="92" fill="none" stroke="#fff4b8" stroke-width="3" opacity=".8"/>
      <path d="M-62 -28 A70 70 0 0 1 -22 -66" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".85"/>
      <circle r="56" fill="url(#core)" stroke="#dffbff" stroke-width="3" filter="url(#glowS)"/>
      <ellipse cx="-18" cy="-22" rx="15" ry="10" fill="#fff" opacity=".9" transform="rotate(-30 -18 -22)"/>
    </g>
  </g>`;
  const walls = `
    ${spikes(40, 1)}
    ${spikes(472, -1)}`;
  const bg = bare ? '' : `
    <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="url(#bg)"/>
    <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="url(#grid)" opacity=".5"/>
    <circle cx="150" cy="40" r="260" fill="url(#pinkGlow)"/>
    <circle cx="420" cy="500" r="240" fill="url(#cyanGlow)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101646"/><stop offset=".6" stop-color="${NAVY}"/><stop offset="1" stop-color="#04061A"/></linearGradient>
    <radialGradient id="pinkGlow"><stop offset="0" stop-color="${PINK}" stop-opacity=".38"/><stop offset="1" stop-color="${PINK}" stop-opacity="0"/></radialGradient>
    <radialGradient id="cyanGlow"><stop offset="0" stop-color="${CYAN}" stop-opacity=".32"/><stop offset="1" stop-color="${CYAN}" stop-opacity="0"/></radialGradient>
    <radialGradient id="core" cx=".36" cy=".34" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#8cf2ff"/><stop offset="1" stop-color="${CYAN}"/></radialGradient>
    <radialGradient id="shellInner" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${GOLD}" stop-opacity=".08"/><stop offset=".7" stop-color="${GOLD}" stop-opacity=".18"/><stop offset="1" stop-color="${GOLD}" stop-opacity=".5"/></radialGradient>
    <radialGradient id="shellOuter" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${LAV}" stop-opacity=".08"/><stop offset=".7" stop-color="${LAV}" stop-opacity=".16"/><stop offset="1" stop-color="${LAV}" stop-opacity=".5"/></radialGradient>
    <linearGradient id="bit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="${YEL}"/><stop offset="1" stop-color="#b88a00"/></linearGradient>
    <pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M64 0H0V64" fill="none" stroke="#5a82ff" stroke-width="1.5" opacity=".35"/></pattern>
    <filter id="glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="16"/></filter>
    <filter id="glowS" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  ${bg}${walls}${art}
</svg>`;
}

function startupSVG(w, h) {
  // navy launch background with the same grid and glow, and the icon art centred (no white flash on iOS)
  const s = Math.min(w, h) * 0.46;
  const art = iconSVG({ bare: true, scale: 1 }).replace(/<svg[^>]*>/, '').replace('</svg>', '');
  const defs = art.match(/<defs>[\s\S]*<\/defs>/)[0];
  const body = art.replace(defs, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}
  <rect width="${w}" height="${h}" fill="${NAVY}"/>
  <rect width="${w}" height="${h}" fill="url(#grid2)" opacity=".5"/>
  <defs><pattern id="grid2" width="${w / 9}" height="${w / 9}" patternUnits="userSpaceOnUse"><path d="M${w / 9} 0H0V${w / 9}" fill="none" stroke="#5a82ff" stroke-width="2" opacity=".18"/></pattern></defs>
  <circle cx="${w * 0.15}" cy="${h * 0.04}" r="${w * 1.0}" fill="url(#pinkGlow)"/>
  <circle cx="${w * 0.95}" cy="${h * 0.98}" r="${w * 1.0}" fill="url(#cyanGlow)"/>
  <g transform="translate(${(w - s) / 2} ${h * 0.5 - s / 2}) scale(${s / 512})">${body}</g></svg>`;
}

const SIZES = [
  ['apple-touch-icon.png', 180, {}], ['icon-192.png', 192, {}], ['icon-512.png', 512, {}], ['icon-maskable-512.png', 512, { maskable: true }],
  ['icon-167.png', 167, {}], ['icon-152.png', 152, {}], ['favicon-32.png', 32, {}], ['favicon-16.png', 16, {}],
];
// iPhone portrait launch images: [css width, css height, pixel ratio]
const STARTUP = [[440, 956, 3], [420, 912, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3], [375, 812, 3], [414, 896, 3], [414, 896, 2], [375, 667, 2]];

const browser = await webkit.launch();
const ctx = await browser.newContext({ deviceScaleFactor: 1 });
const page = await ctx.newPage();
async function render(svg, w, h, file) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;background:${NAVY}">${svg.replace(/width="\d+" height="\d+" viewBox/, `width="${w}" height="${h}" viewBox`)}</body></html>`);
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: w, height: h } });
}
fs.mkdirSync('icons', { recursive: true }); fs.mkdirSync('icons/startup', { recursive: true });
fs.writeFileSync('icons/icon.svg', iconSVG({ rounded: true }));
for (const [name, px, o] of SIZES) {
  const svg = iconSVG(o.maskable ? { scale: 0.7 } : {});
  await render(svg, px, px, `icons/${name}`);
}
let links = '';
for (const [cw, ch, r] of STARTUP) {
  const w = cw * r, h = ch * r;
  const file = `icons/startup/launch-${w}x${h}.png`;
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;background:${NAVY}">${startupSVG(w, h)}</body></html>`);
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: w, height: h } });
  links += `<link rel="apple-touch-startup-image" media="(device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)" href="${file}">\n`;
}
fs.writeFileSync('icons/startup-links.html', links);
await browser.close();
console.log('icons done');
