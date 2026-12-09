// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const Afford = require('../js/calc.js');
const Data = require('../js/data.js');

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

const base = { down: 40000, rate: 0.07, years: 30, taxRate: 0.012, insRate: 0.006, maintRate: 0.01, pmiRate: 0.005, hoa: 0, pmiThreshold: 0.2 };

test('P&I factor matches textbook payment ($300k, 6%, 30y = $1,798.65)', () => {
  near(300000 * Afford.piFactor(0.06, 30), 1798.65);
  near(360000 * Afford.piFactor(0, 30), 1000); // zero-rate edge
});

test('solved price costs exactly the budget (no PMI branch)', () => {
  const p = { ...base, down: 200000 };
  const price = Afford.solvePrice(3000, p);
  const c = Afford.monthlyCosts(price, p);
  assert.equal(c.pmiApplies, false);
  near(c.total, 3000);
});

test('solved price costs exactly the budget (PMI branch)', () => {
  const p = { ...base, hoa: 150 };
  const price = Afford.solvePrice(3000, p);
  const c = Afford.monthlyCosts(price, p);
  assert.equal(c.pmiApplies, true);
  near(c.total, 3000);
});

test('PMI cliff: lands on exactly 20% down when PMI would push price below it', () => {
  // Big PMI rate so the PMI branch falls below the 20%-down price while the no-PMI branch is above it.
  const p = { ...base, down: 60000, pmiRate: 0.08 };
  const twenty = p.down / 0.2;
  const budget = Afford.monthlyCosts(twenty, p).total + 50; // a bit more than 20%-down cost
  const price = Afford.solvePrice(budget, p);
  near(price, twenty, 0.5);
  assert.ok(Afford.monthlyCosts(price, p).total <= budget + 0.01);
});

test('price never decreases as budget rises, and never overspends', () => {
  let prev = 0;
  for (let b = 0; b <= 10000; b += 25) {
    const price = Afford.solvePrice(b, base);
    assert.ok(price >= prev - 1e-6, `price fell at budget ${b}`);
    assert.ok(Afford.monthlyCosts(price, base).total <= b + 0.01 || price === 0, `overspent at ${b}`);
    prev = price;
  }
});

test('tiny budget: home cheaper than the down payment, no loan', () => {
  const price = Afford.solvePrice(50, base);
  assert.ok(price < base.down);
  near(Afford.monthlyCosts(price, base).total, 50);
});

test('take-home estimator: single, $100k, no deductions, no state tax', () => {
  const t = Afford.estimateTakeHome({ grossAnnual: 100000, filing: 'single', k401Pct: 0, healthMonthly: 0, stateTaxPct: 0 }, Data);
  // Fed: taxable 83,900 -> 1,240 + 4,560 + 7,370 = 13,170. FICA 7.65% = 7,650.
  near(t.parts.federal, 13170);
  near(t.annual, 100000 - 13170 - 7650);
});

test('take-home estimator: Social Security caps at wage base', () => {
  const t = Afford.estimateTakeHome({ grossAnnual: 300000, filing: 'single', k401Pct: 0, healthMonthly: 0, stateTaxPct: 0 }, Data);
  near(t.parts.socialSecurity, 184500 * 0.062);
  near(t.parts.medicare, 300000 * 0.0145 + 100000 * 0.009);
});

test('comfortable never exceeds bank max; cash cap binds when savings are thin', () => {
  const i = {
    grossAnnual: 120000, debts: 400, down: 50000, rate: 0.07, years: 30, taxRate: 0.01, insRate: 0.006,
    maintRate: 0.01, pmiRate: 0.005, hoa: 0, frontDti: 0.28, backDti: 0.36, takeHome: 7000, nonHousing: 3000,
    savingsGoal: 500, buffer: 300, reserveMonths: 3, closingRate: 0.03, cashSavings: null
  };
  const r = Afford.calculate(i);
  assert.ok(r.comfortable.price <= r.bankMax.price);

  const thin = Afford.calculate({ ...i, cashSavings: 70000 });
  assert.equal(thin.comfortable.limitedBy, 'cash for closing costs + reserve');
  near(thin.comfortable.cashNeeded, 70000, 1);
});

test('reserve uses the actual housing cost at the final price, not the full budget', () => {
  const i = {
    grossAnnual: 120000, debts: 400, down: 50000, rate: 0.07, years: 30, taxRate: 0.01, insRate: 0.006,
    maintRate: 0.01, pmiRate: 0.005, hoa: 0, frontDti: 0.28, backDti: 0.36, takeHome: 7000, nonHousing: 3000,
    savingsGoal: 500, buffer: 300, reserveMonths: 6, closingRate: 0.03, cashSavings: 90000
  };
  const c = Afford.calculate(i).comfortable;
  near(c.reserve, 6 * (3000 + 400 + c.costs.total), 0.01);
  assert.ok(c.costs.total < c.budget, 'capped price should cost less than the budget');
  assert.ok(c.cashNeeded <= 90000 + 0.01);

  const broke = Afford.calculate({ ...i, cashSavings: 55000 }).comfortable;
  assert.equal(broke.price, 0);
  assert.equal(broke.notes.length, 1);
});

test('cash-capped home barely above the down payment is not shown as a price', () => {
  const i = {
    grossAnnual: 120000, debts: 400, down: 50000, rate: 0.07, years: 30, taxRate: 0.01, insRate: 0.006,
    maintRate: 0.01, pmiRate: 0.005, hoa: 0, frontDti: 0.28, backDti: 0.36, takeHome: 7000, nonHousing: 3000,
    savingsGoal: 500, buffer: 300, reserveMonths: 6, closingRate: 0.03, cashSavings: 80000
  };
  const ok = Afford.calculate(i).comfortable;
  assert.ok(ok.price > 2 * i.down);
  // Raise the down payment until the capped price falls under 2x the down payment: it must report 0 with a note.
  const tight = Afford.calculate({ ...i, down: 52000 }).comfortable;
  if (tight.price > 0) assert.ok(tight.price > 2 * 52000);
  else assert.equal(tight.notes.length, 1);
  for (let d = 50000; d <= 60000; d += 250) {
    const c = Afford.calculate({ ...i, down: d }).comfortable;
    assert.ok(c.price === 0 || c.price > 2 * d, 'down ' + d + ' gave ' + c.price);
  }
});

test('zip maps to state', () => {
  assert.equal(Data.zipToState('60614'), 'IL');
  assert.equal(Data.zipToState('94105'), 'CA');
  assert.equal(Data.zipToState('00901'), null); // Puerto Rico not supported yet
  assert.equal(Data.zipToState('12'), null);
});

test('every state has all three data points', () => {
  for (const st of Object.keys(Data.STATE_NAMES)) {
    assert.ok(Data.PROPERTY_TAX_PCT[st] > 0, st);
    assert.ok(Data.INSURANCE_ANNUAL_AT_400K[st] > 0, st);
    assert.ok(Data.STATE_TAX_2026[st], st);
  }
});

test('suggested down payment beats the entered one when cash is tight, and still fits savings', () => {
  const i = {
    grossAnnual: 120000, debts: 450, down: 50000, rate: 0.072, years: 30, taxRate: 0.018, insRate: 0.008,
    maintRate: 0.01, pmiRate: 0.005, hoa: 0, frontDti: 0.28, backDti: 0.36, takeHome: 6780, nonHousing: 3390,
    savingsGoal: 678, buffer: 339, reserveMonths: 6, closingRate: 0.03, cashSavings: 80000
  };
  const r = Afford.calculate(i);
  assert.ok(r.suggestion, 'expected a suggestion');
  const s = r.suggestion;
  assert.ok(s.down < 50000 && s.down >= 0);
  assert.ok(s.result.price > r.comfortable.price + 1000);
  assert.ok(s.result.cashNeeded <= 80000 + 0.01);
  assert.ok(s.down >= 0.03 * s.result.price - 0.01, 'suggestion must be at least 3% down');
  // No smaller down payment on a $500 grid does meaningfully better.
  for (let d = 0; d <= 50000; d += 500) {
    const c = Afford.calculate({ ...i, down: d }).comfortable;
    if (d < 0.03 * c.price) continue; // below minimum down, not a valid alternative
    assert.ok(c.price <= s.result.price + 500, `down ${d} gives ${c.price} > ${s.result.price}`);
  }
});

test('no suggestion without savings, or when cash is plentiful (never suggests putting more down)', () => {
  const i = {
    grossAnnual: 120000, debts: 450, down: 50000, rate: 0.072, years: 30, taxRate: 0.018, insRate: 0.008,
    maintRate: 0.01, pmiRate: 0.005, hoa: 0, frontDti: 0.28, backDti: 0.36, takeHome: 6780, nonHousing: 3390,
    savingsGoal: 678, buffer: 339, reserveMonths: 6, closingRate: 0.03, cashSavings: null
  };
  assert.equal(Afford.calculate(i).suggestion, null);
  assert.equal(Afford.calculate({ ...i, cashSavings: 500000 }).suggestion, null);
});

const TIERS = [[0.15, 0.0023], [0.10, 0.0046], [0.05, 0.0066], [0.03, 0.0087]];

test('tiered PMI: rate follows the down payment share', () => {
  const p = { ...base, down: 30000, pmiTiers: TIERS };
  assert.equal(Afford.pmiRateAt(150000, p), 0);       // 20% down
  assert.equal(Afford.pmiRateAt(160000, p), 0.0023);  // 18.75%
  assert.equal(Afford.pmiRateAt(250000, p), 0.0046);  // 12%
  assert.equal(Afford.pmiRateAt(400000, p), 0.0066);  // 7.5%
  assert.equal(Afford.pmiRateAt(800000, p), 0.0087);  // 3.75%
  assert.equal(Afford.pmiRateAt(2000000, p), 0.0087); // 1.5%: lowest tier covers it
});

test('tiered PMI: price never decreases with budget, never overspends, and hits budget exactly inside a band', () => {
  for (const down of [0, 10000, 40000, 90000]) {
    const p = { ...base, down, pmiTiers: TIERS };
    let prev = 0;
    for (let b = 0; b <= 9000; b += 20) {
      const price = Afford.solvePrice(b, p);
      assert.ok(price >= prev - 1e-6, `price fell at budget ${b}, down ${down}`);
      const cost = Afford.monthlyCosts(price, p).total;
      assert.ok(cost <= b + 0.01 || price === 0, `overspent at ${b}, down ${down}`);
      prev = price;
    }
  }
  const p = { ...base, down: 40000, pmiTiers: TIERS };
  near(Afford.monthlyCosts(Afford.solvePrice(3000, p), p).total, 3000);
});

test('PMI by credit score: every row has 4 tiers, lower scores never pay less', () => {
  const order = ['760+', '740-759', '720-739', '700-719', '680-699', '660-679', '640-659', '620-639'];
  assert.deepEqual(Object.keys(Data.PMI_BY_SCORE), order);
  for (let k = 1; k < order.length; k++) {
    const hi = Data.PMI_BY_SCORE[order[k - 1]], lo = Data.PMI_BY_SCORE[order[k]];
    hi.forEach((r, c) => assert.ok(lo[c] >= r, `${order[k]} col ${c}`));
  }
  assert.deepEqual(Data.pmiTiersFor('bogus'), Data.pmiTiersFor('720-739'));
});

test('401(k) as a monthly dollar amount matches the same amount as a percent', () => {
  const base = { grossAnnual: 120000, filing: 'mfj', healthMonthly: 300, stateTaxPct: 4 };
  const pct = Afford.estimateTakeHome(Object.assign({ k401Pct: 6 }, base), Data);
  const usd = Afford.estimateTakeHome(Object.assign({ k401Pct: 99, k401Monthly: 600 }, base), Data);
  assert.ok(Math.abs(pct.annual - usd.annual) < 0.01);
  assert.equal(usd.parts.k401, 7200);
  const capped = Afford.estimateTakeHome(Object.assign({ k401Monthly: 50000 }, base), Data);
  assert.equal(capped.parts.k401, 120000);
});

test('state income tax from 2026 brackets', () => {
  // California single, $100k wages: (100000 - 5540) = 94460 taxable.
  // 1%*11079 + 2%*15185 + 4%*15188 + 6%*16090 + 8%*15182 + 9.3%*21736 = 5,223.42
  near(Data.stateIncomeTax('CA', 100000, 'single'), 5223.42, 0.05);
  // Flat states: Illinois 4.95% after the $2,925 exemption; Texas none.
  near(Data.stateIncomeTax('IL', 80000, 'single'), (80000 - 2925) * 0.0495);
  assert.equal(Data.stateIncomeTax('TX', 80000, 'single'), 0);
  // Ohio: nothing under $26,050 taxable. Pennsylvania adds 1% local.
  assert.equal(Data.stateIncomeTax('OH', 20000, 'single'), 0);
  near(Data.stateIncomeTax('PA', 60000, 'single'), 60000 * (0.0307 + 0.01));
  // Married doubles thresholds and deductions, so two equal earners pay double one earner.
  near(Data.stateIncomeTax('CA', 200000, 'mfj'), 2 * Data.stateIncomeTax('CA', 100000, 'single'));
  near(Data.stateIncomeTaxPct('NV', 90000, 'single'), 0);
});
