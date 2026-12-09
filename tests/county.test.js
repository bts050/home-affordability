const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'county-tax.js'), 'utf8'), ctx);
const T = ctx.window.COUNTY_TAX;
function lookup(zip) { // same decoding as countyFor() in js/app.js
  const list = T.z[zip.slice(0, 3)] || '';
  for (let k = 0; k < list.length; k += 5) if (list.substr(k, 2) === zip.slice(3)) return T.c[parseInt(list.substr(k + 2, 3), 16)];
  return null;
}

test('county table covers known ZIPs', () => {
  assert.strictEqual(lookup('60601')[0], 'Cook County, IL'); assert.strictEqual(lookup('60601')[1], 'IL');
  assert.ok(Math.abs(lookup('60601')[2] - 1.908) < 0.01);
  assert.strictEqual(lookup('77002')[0], 'Harris County, TX');
  assert.strictEqual(lookup('90210')[0], 'Los Angeles County, CA');
  assert.strictEqual(lookup('00000'), null);
  assert.ok(T.c.length > 3000 && Object.keys(T.z).length > 800);
});
