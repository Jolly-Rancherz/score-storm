import { createRequire } from 'node:module';
const require = createRequire('/workspace/cookbook/tools/');
const { webkit } = require('playwright');
import { serve } from '../tools/serve.mjs';
const srv = await serve(8123);
const b = await webkit.launch();
const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); });
await page.goto('http://localhost:8123/', { waitUntil: 'load' });
for (const [i, ms] of [[0, 250], [1, 250], [2, 250], [3, 250], [4, 300]]) {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `tests/out/intro${i}.png` });
}
await page.waitForTimeout(800);
await page.screenshot({ path: 'tests/out/home.png' });
console.log('errors', JSON.stringify(errs));
await b.close(); srv.close();
