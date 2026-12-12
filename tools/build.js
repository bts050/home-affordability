#!/usr/bin/env node
/*
 * Builds the copy of the site that gets hosted: dist/.
 * - JS and CSS are minified (esbuild), so the shipped code is compact and hard to read.
 *   The readable sources stay in js/ and css/; tests run against those.
 * - HTML comments are stripped.
 * - CSS/JS links get a ?v=<content hash> stamp, so browsers fetch new files after each deploy
 *   instead of mixing a fresh page with stale cached styles.
 * - Only what the page needs is copied: no README, tests, tools or raw data.
 * Usage: npm ci && npm run build   (GitHub Pages: .github/workflows/deploy.yml does this)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist');
const PAGES = ['index.html'];
const DIRS = { js: '.js', css: '.css' };
const COPY_DIRS = ['fonts'];

function stripHtmlComments(html) { return html.replace(/<!--[\s\S]*?-->/g, ''); }

// The header rate chip is filled by app.js from js/rate.js; also write the current rate into the
// HTML itself, so link previews and no-JS visitors don't see a stale hand-typed number.
function rateFallback(html) {
  const sandbox = {};
  new Function('window', fs.readFileSync(path.join(ROOT, 'js', 'rate.js'), 'utf8'))(sandbox);
  const r = sandbox.AFFORD_RATE;
  if (!r || !r.asOf) return html;
  const day = new Date(r.asOf + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  const full = new Date(r.asOf + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
  return html
    .replace(/(<span id="rateFact">)[\s\S]*?(<\/span>)/, '$1' + '30-yr fixed avg <b>' + r.rate.toFixed(2) + '%</b> · Freddie Mac, ' + day + '$2')
    .replace(/(<li id="rateSource">)[\s\S]*?(<\/li>)/, '$1' + 'Default rate: Freddie Mac weekly survey, 30-year fixed averaged ' + r.rate.toFixed(2) + '% on ' + full + '.' + '$2')
    .replace(/(<input id="rate"[^>]*placeholder=")[^"]*(")/, '$1' + r.rate + '$2');
}

function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  for (const page of PAGES) {
    fs.writeFileSync(path.join(OUT, page), rateFallback(stripHtmlComments(fs.readFileSync(path.join(ROOT, page), 'utf8'))));
  }

  for (const [dir, ext] of Object.entries(DIRS)) {
    fs.mkdirSync(path.join(OUT, dir));
    for (const f of fs.readdirSync(path.join(ROOT, dir)).filter(n => n.endsWith(ext))) {
      const src = fs.readFileSync(path.join(ROOT, dir, f), 'utf8');
      const res = esbuild.transformSync(src, {
        loader: ext === '.js' ? 'js' : 'css',
        minify: true,
        legalComments: 'none',
        target: ext === '.js' ? 'es2017' : undefined
      });
      fs.writeFileSync(path.join(OUT, dir, f), res.code);
    }
  }

  // Cache-busting: stamp each CSS/JS reference with a hash of the file's built contents.
  const hash = rel => crypto.createHash('sha256').update(fs.readFileSync(path.join(OUT, rel))).digest('hex').slice(0, 10);
  // The county table is loaded from app.js at runtime, so stamp it inside app.js first (that changes app.js's own hash).
  const appJs = path.join(OUT, 'js', 'app.js');
  const app = fs.readFileSync(appJs, 'utf8');
  const stamped = app.replace(/(["'])js\/county-tax\.js\1/g, (m, q) => q + 'js/county-tax.js?v=' + hash('js/county-tax.js') + q);
  if (stamped === app) throw new Error('build: js/county-tax.js reference not found in app.js');
  fs.writeFileSync(appJs, stamped);
  for (const page of PAGES) {
    const file = path.join(OUT, page);
    let n = 0;
    const html = fs.readFileSync(file, 'utf8').replace(/((?:href|src)=")((?:css|js)\/[\w.-]+\.(?:css|js))"/g, (m, attr, rel) => { n++; return attr + rel + '?v=' + hash(rel) + '"'; });
    if (!n) throw new Error('build: no CSS/JS references found in ' + page);
    fs.writeFileSync(file, html);
  }

  for (const dir of COPY_DIRS) fs.cpSync(path.join(ROOT, dir), path.join(OUT, dir), { recursive: true });

  let total = 0;
  (function walk(d) { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); const s = fs.statSync(p); s.isDirectory() ? walk(p) : total += s.size; } })(OUT);
  console.log('Built dist/ (' + Math.round(total / 1024) + ' KB)');
}

main();
