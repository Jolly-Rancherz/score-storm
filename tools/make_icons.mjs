// Generates the app icon (SVG) in code and exports every PWA size, plus the iPhone launch images.
// Run: node tools/make_icons.mjs   (needs Playwright WebKit)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('/workspace/cookbook/tools/');
const { webkit } = require('playwright');

const NAVY = '#070B1F', PINK = '#FF2E93', CYAN = '#19E6FF', YEL = '#FFD23F';

/** One giant 7-segment "7" falling and cracking toward a tiny cyan ship. `scale` shrinks the art for the maskable safe zone. */
export function iconSVG({ scale = 1, rounded = false, bare = false } = {}) {
  const seg = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  const art = `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <!-- motion streaks -->
    <g stroke="url(#streak)" stroke-width="7" stroke-linecap="round" opacity=".9">
      <line x1="196" y1="10" x2="196" y2="92"/><line x1="258" y1="-12" x2="258" y2="64"/><line x1="326" y1="14" x2="326" y2="86"/>
    </g>
    <!-- the falling digit, tilted -->
    <g transform="rotate(14 256 190)">
      <g stroke="${PINK}" stroke-width="64" stroke-linecap="round" fill="none" filter="url(#glow)" opacity=".85">
        ${seg(158, 98, 354, 98)}${seg(354, 98, 336, 206)}${seg(336, 206, 318, 306)}
      </g>
      <g stroke="${PINK}" stroke-width="56" stroke-linecap="round" fill="none">
        ${seg(158, 98, 354, 98)}${seg(354, 98, 336, 206)}${seg(336, 206, 318, 306)}
      </g>
      <g stroke="#fff" stroke-width="18" stroke-linecap="round" fill="none" opacity=".92">
        ${seg(158, 98, 354, 98)}${seg(354, 98, 336, 206)}${seg(336, 206, 318, 306)}
      </g>
      <!-- crack -->
      <path d="M336 168 L316 190 L340 204 L312 232 L334 246 L316 272" fill="none" stroke="${NAVY}" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M336 168 L316 190 L340 204 L312 232 L334 246 L316 272" fill="none" stroke="${YEL}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
      <!-- flying chips -->
      <g fill="${PINK}"><rect x="372" y="236" width="20" height="12" rx="3" transform="rotate(28 382 242)"/><rect x="292" y="318" width="16" height="10" rx="3" transform="rotate(-24 300 323)"/><rect x="360" y="296" width="12" height="9" rx="3" transform="rotate(50 366 300)"/></g>
    </g>
    <!-- tiny ship -->
    <g transform="translate(262 428)" filter="url(#glowS)">
      <path d="M0 -34 L28 24 L11 16 L0 28 L-11 16 L-28 24 Z" fill="${CYAN}"/>
      <path d="M0 -34 L28 24 L11 16 L0 28 L-11 16 L-28 24 Z" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>
      <path d="M0 -12 L8 10 L-8 10 Z" fill="${NAVY}"/>
    </g>
    <!-- sparks -->
    <g fill="${YEL}" filter="url(#glowS)">
      <path d="M170 398 l7 -20 7 20 20 7 -20 7 -7 20 -7 -20 -20 -7z" />
      <path d="M368 388 l5 -14 5 14 14 5 -14 5 -5 14 -5 -14 -14 -5z" />
      <path d="M214 462 l4 -11 4 11 11 4 -11 4 -4 11 -4 -11 -11 -4z" />
    </g>
  </g>`;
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
    <linearGradient id="streak" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${PINK}" stop-opacity="0"/><stop offset="1" stop-color="${PINK}" stop-opacity=".9"/></linearGradient>
    <pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M64 0H0V64" fill="none" stroke="#5a82ff" stroke-width="1.5" opacity=".35"/></pattern>
    <filter id="glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="16"/></filter>
    <filter id="glowS" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  ${bg}${art}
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
