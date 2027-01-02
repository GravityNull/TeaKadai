#!/usr/bin/env node
/*
 * Cache-busting for the shared stylesheet and script.
 *
 * Cloudflare (in front of GitHub Pages) caches /style.css and /script.js for
 * about 10 minutes, so right after a push the live site can show new HTML
 * with an old stylesheet. This stamps every link with ?v=<timestamp> so each
 * deploy uses a new URL that no cache has seen yet.
 *
 * Run from the repo root before committing CSS/JS changes:
 *     node tools/bump-assets.js
 *
 * Only the href/src text changes; line endings and BOMs are left as they are.
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const d = new Date();
const pad = n => String(n).padStart(2, '0');
const version = '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + pad(d.getHours()) + pad(d.getMinutes());

// href="/style.css", src="/script.js", with or without an existing ?v=...
const re = /((?:href|src)=")(\/?)(style\.css|script\.js)(\?v=[\w.-]*)?"/g;
const skip = new Set(['.git', 'node_modules', 'vendor', 'worker', 'tools']);

let changed = 0;
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(full); continue; }
    if (!entry.name.endsWith('.html')) continue;
    const before = fs.readFileSync(full, 'utf8');
    const after = before.replace(re, (m, attr, slash, file) => `${attr}${slash}${file}?v=${version}"`);
    if (after !== before) {
      fs.writeFileSync(full, after, 'utf8');
      changed++;
      console.log('  ' + path.relative(root, full));
    }
  }
})(root);

console.log(`Stamped ?v=${version} in ${changed} file(s).`);
