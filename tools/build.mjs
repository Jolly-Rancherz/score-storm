// Release step: injects the iPhone launch images into index.html and rewrites sw.js with the asset list
// and a content hash, so installed copies pick up new versions on the next open.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = ['index.html', 'manifest.webmanifest', ...walk('js'), ...walk('css'), ...walk('icons').filter((f) => !f.endsWith('.html'))].sort();

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const links = fs.readFileSync(path.join(root, 'icons/startup-links.html'), 'utf8').trim();
html = html.replace(/<!--STARTUP-->[\s\S]*?(<!--\/STARTUP-->|(?=<link rel="stylesheet"))/, `<!--STARTUP-->\n${links}\n<!--/STARTUP-->\n`);
fs.writeFileSync(path.join(root, 'index.html'), html);

const h = crypto.createHash('sha1');
for (const f of files) h.update(f).update(fs.readFileSync(path.join(root, f)));
const version = h.digest('hex').slice(0, 10);
let sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
sw = sw.replace(/const VERSION = '.*?';/, `const VERSION = '${version}';`)
  .replace(/const ASSETS = \[[\s\S]*?\];/, `const ASSETS = ${JSON.stringify(['./', ...files.map((f) => './' + f)], null, 2)};`);
fs.writeFileSync(path.join(root, 'sw.js'), sw);
console.log('build', version, files.length, 'files');
