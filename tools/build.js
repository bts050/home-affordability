#!/usr/bin/env node
/*
 * Builds the copy of the site that gets hosted: dist/.
 * - JS and CSS are minified (esbuild), so the shipped code is compact and hard to read.
 *   The readable sources stay in js/ and css/; tests run against those.
 * - HTML comments are stripped.
 * - Only what the page needs is copied: no README, tests, tools or raw data.
 * Usage: npm ci && npm run build   (Cloudflare Pages: build command "npm run build", output "dist")
 */
'use strict';
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist');
const PAGES = ['index.html', 'terms.html'];
const DIRS = { js: '.js', css: '.css' };
const COPY_DIRS = ['fonts'];

function stripHtmlComments(html) { return html.replace(/<!--[\s\S]*?-->/g, ''); }

function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  for (const page of PAGES) {
    fs.writeFileSync(path.join(OUT, page), stripHtmlComments(fs.readFileSync(path.join(ROOT, page), 'utf8')));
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

  for (const dir of COPY_DIRS) fs.cpSync(path.join(ROOT, dir), path.join(OUT, dir), { recursive: true });

  let total = 0;
  (function walk(d) { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); const s = fs.statSync(p); s.isDirectory() ? walk(p) : total += s.size; } })(OUT);
  console.log('Built dist/ (' + Math.round(total / 1024) + ' KB)');
}

main();
