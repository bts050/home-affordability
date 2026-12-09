const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../tools/update-rate.js');

test('reads the last numeric row of the FRED CSV, skipping blanks', () => {
  const csv = 'observation_date,MORTGAGE30US\n2026-11-26,7.25\n2026-12-03,7.21\n2026-12-10,\n';
  assert.deepEqual(U.latestFromCsv(csv, 1), { rate: 7.21, asOf: '2026-12-03' });
  assert.deepEqual(U.latestFromCsv('observation_date,MORTGAGE30US\n2026-12-03,.\n2026-11-26,7.25', 1), { rate: 7.25, asOf: '2026-11-26' });
});

test('reads Freddie Mac PMMS m/d/yyyy dates', () => {
  const csv = 'date,pmms30,pmms30p,pmms15,pmms15p\n11/26/2026,7.25,0.6,6.4,0.6\n12/3/2026,7.21,0.6,6.38,0.6\n';
  assert.deepEqual(U.latestFromCsv(csv, 1), { rate: 7.21, asOf: '2026-12-03' });
});

test('rejects implausible rates and stale dates', () => {
  const today = new Date('2026-12-09T00:00:00Z');
  assert.throws(() => U.check({ rate: 72.1, asOf: '2026-12-03' }, today));
  assert.throws(() => U.check({ rate: 7.21, asOf: '2025-12-03' }, today));
  assert.throws(() => U.check(null, today));
  assert.ok(U.check({ rate: 7.21, asOf: '2026-12-03' }, today));
});

test('checked-in js/rate.js parses and matches the render format', () => {
  const fs = require('fs');
  const src = fs.readFileSync(require('path').join(__dirname, '..', 'js', 'rate.js'), 'utf8');
  const sandbox = {};
  new Function('window', src)(sandbox);
  assert.ok(sandbox.AFFORD_RATE.rate > 2 && sandbox.AFFORD_RATE.rate < 15);
  assert.equal(src, U.render(sandbox.AFFORD_RATE));
});
