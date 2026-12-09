#!/usr/bin/env node
/*
 * Pulls the latest Freddie Mac 30-year fixed weekly average and rewrites js/rate.js.
 * Primary source: FRED series MORTGAGE30US (no API key needed for the CSV download).
 * Fallback: Freddie Mac's own PMMS history CSV.
 * Usage: node tools/update-rate.js            (writes js/rate.js if the rate or date changed)
 *        node tools/update-rate.js --dry-run  (prints what it would write)
 * Node 18+ (uses global fetch). No dependencies.
 */
'use strict';
const fs = require('fs');
const path = require('path');

const FRED_URL = 'https://fred.stlouisfed.org/graph/fredgraph.csv?id=MORTGAGE30US';
const PMMS_URL = 'https://www.freddiemac.com/pmms/docs/PMMS_history.csv';
const OUT = path.join(__dirname, '..', 'js', 'rate.js');
const SOURCE = 'Freddie Mac Primary Mortgage Market Survey, 30-year fixed (FRED series MORTGAGE30US)';

// Accepts 2026-12-03 or 12/3/2026; returns ISO date or null.
function isoDate(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return s;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return m[3] + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
  return null;
}

// Last row with a valid date and a numeric rate in the given column (0-based).
function latestFromCsv(text, col) {
  const lines = String(text).trim().split(/\r?\n/);
  for (let i = lines.length - 1; i > 0; i--) {
    const cells = lines[i].split(',');
    const date = isoDate(cells[0]);
    const rate = parseFloat(cells[col]);
    if (date && Number.isFinite(rate)) return { rate: rate, asOf: date };
  }
  return null;
}

// Refuse anything that looks wrong rather than publish it.
function check(r, today) {
  if (!r) throw new Error('no data rows found');
  if (!(r.rate >= 2 && r.rate <= 15)) throw new Error('rate out of range: ' + r.rate);
  const ageDays = (today - new Date(r.asOf + 'T00:00:00Z')) / 86400000;
  if (ageDays < -1 || ageDays > 45) throw new Error('as-of date looks wrong: ' + r.asOf);
  return r;
}

function render(r) {
  return '/* Default mortgage rate. Rewritten weekly by tools/update-rate.js (.github/workflows/update-rate.yml). Don\'t edit by hand. */\n' +
    'window.AFFORD_RATE = ' + JSON.stringify({ rate: r.rate, asOf: r.asOf, source: SOURCE }) + ';\n';
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'home-affordability-rate-updater' } });
  if (!res.ok) throw new Error(url + ' -> HTTP ' + res.status);
  return res.text();
}

async function main() {
  const dry = process.argv.includes('--dry-run');
  const today = new Date();
  let r = null;
  try {
    r = check(latestFromCsv(await fetchText(FRED_URL), 1), today);
    console.log('FRED:', r);
  } catch (e) {
    console.warn('FRED failed (' + e.message + '), trying Freddie Mac PMMS CSV');
    r = check(latestFromCsv(await fetchText(PMMS_URL), 1), today);
    console.log('PMMS:', r);
  }
  const next = render(r);
  const prev = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (dry) { console.log(next); return; }
  if (prev === next) { console.log('No change.'); return; }
  fs.writeFileSync(OUT, next);
  console.log('Wrote', OUT);
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { isoDate, latestFromCsv, check, render };
