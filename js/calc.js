/*
 * Affordability engine. Pure functions, no DOM, no storage, no network.
 * All rates passed in as decimals (0.012 = 1.2%). Money in dollars. "Monthly" unless named annual.
 */
(function (root) {
  'use strict';

  // Monthly principal & interest per $1 of loan.
  function piFactor(annualRate, years) {
    var n = years * 12;
    if (n <= 0) return Infinity;
    var r = annualRate / 12;
    if (r === 0) return 1 / n;
    return r / (1 - Math.pow(1 + r, -n));
  }

  // PMI rate bands by down-payment share of price: [{ a: min share, b: max share (exclusive), rate }].
  // Either tiered (p.pmiTiers: [[minShare, rate], ...] for shares below the threshold) or one flat rate.
  function pmiBands(p) {
    var t = p.pmiThreshold || 0;
    var bands = [{ a: t, b: Infinity, rate: 0 }];
    if (t <= 0) { bands[0].a = 0; return bands; }
    if (p.pmiTiers && p.pmiTiers.length) {
      var tiers = p.pmiTiers.slice().sort(function (x, y) { return y[0] - x[0]; });
      var upper = t;
      tiers.forEach(function (tier, idx) {
        var lower = idx === tiers.length - 1 ? 0 : tier[0]; // lowest tier also covers anything below it
        bands.push({ a: lower, b: upper, rate: tier[1] });
        upper = lower;
      });
    } else if (p.pmiRate > 0) {
      bands.push({ a: 0, b: t, rate: p.pmiRate });
    } else {
      bands[0].a = 0;
    }
    return bands;
  }

  function pmiRateAt(price, p) {
    if (price <= p.down) return 0;
    var share = p.down / price, bands = pmiBands(p);
    for (var k = 0; k < bands.length; k++) if (share >= bands[k].a && share < bands[k].b) return bands[k].rate;
    return 0;
  }

  // Monthly cost breakdown of owning a home at a given price.
  // p: { down, rate, years, taxRate, insRate, maintRate, pmiRate | pmiTiers, hoa, pmiThreshold }
  function monthlyCosts(price, p) {
    var loan = Math.max(0, price - p.down);
    var pmiRate = loan > 0 ? pmiRateAt(price, p) : 0;
    var pmiApplies = pmiRate > 0;
    var c = {
      price: price,
      loan: loan,
      principalInterest: loan * piFactor(p.rate, p.years),
      propertyTax: price * p.taxRate / 12,
      insurance: price * p.insRate / 12,
      maintenance: price * p.maintRate / 12,
      pmi: loan * pmiRate / 12,
      pmiRate: pmiRate,
      hoa: p.hoa || 0,
      pmiApplies: pmiApplies
    };
    c.total = c.principalInterest + c.propertyTax + c.insurance + c.maintenance + c.pmi + c.hoa;
    return c;
  }

  // Largest price whose all-in monthly cost fits `budget`. Solved in closed form, band by band.
  //
  // Within one PMI band (a range of down-payment share with one PMI rate):
  //   budget - hoa = (price - down) * (f + pmi/12) + price * k
  //     where f = P&I factor per $1 of loan, k = (tax + ins + maint) / 12
  //   => price = (budget - hoa + down * (f + pmi/12)) / (f + pmi/12 + k)
  //
  // PMI jumps each time the down payment share drops into a lower band (20%, 15%, 10%, 5%), so cost is
  // not continuous in price. Each band covers prices (down/b, down/a]; within it cost rises steadily, so the
  // best price in that band is min(solved price, down/a). The answer is the best price across all bands.
  // Example: when the PMI band's solution falls below the 20%-down price, the answer is exactly 20% down.
  function solvePrice(budget, p) {
    var f = piFactor(p.rate, p.years);
    var k = (p.taxRate + p.insRate + p.maintRate) / 12;
    var net = budget - (p.hoa || 0);
    if (net <= 0) return 0;

    // If even the down payment alone (no loan) costs more than the budget to carry, no loan applies.
    if (net <= p.down * k) return net / k;

    var best = p.down; // buying outright with the down payment always fits at this point
    pmiBands(p).forEach(function (band) {
      var g = f + band.rate / 12;
      var solved = (net + p.down * g) / (g + k);
      var hi = band.a > 0 ? p.down / band.a : Infinity;
      var lo = band.b < Infinity ? p.down / band.b : 0;
      var cand = Math.min(solved, hi);
      if (cand > lo && cand > best) best = cand;
    });
    return best;
  }

  // Rough annual take-home estimate. Approximate by design: one earner's payroll-tax treatment,
  // standard deduction, flat state rate. Health premiums treated as pre-tax (Section 125).
  // in: { grossAnnual, filing: 'single'|'mfj', k401Pct, k401Monthly, healthMonthly, stateTaxPct }
  // k401Monthly (a household dollar amount) wins over k401Pct when given; it can't exceed gross pay.
  function estimateTakeHome(i, data) {
    var fed = data.FEDERAL_2026[i.filing] || data.FEDERAL_2026.single;
    var pay = data.PAYROLL_2026;
    var gross = Math.max(0, i.grossAnnual || 0);
    var k401 = i.k401Monthly != null ? Math.min(gross, Math.max(0, i.k401Monthly) * 12) : gross * (i.k401Pct || 0) / 100;
    var health = Math.max(0, i.healthMonthly || 0) * 12;

    var fedTaxable = Math.max(0, gross - k401 - health - fed.standardDeduction);
    var fedTax = 0;
    for (var b = 0; b < fed.brackets.length; b++) {
      var lo = fed.brackets[b][0];
      var hi = b + 1 < fed.brackets.length ? fed.brackets[b + 1][0] : Infinity;
      if (fedTaxable > lo) fedTax += (Math.min(fedTaxable, hi) - lo) * fed.brackets[b][1];
    }

    var ficaWages = Math.max(0, gross - health); // 401(k) deferrals are still subject to FICA
    var ss = Math.min(ficaWages, pay.ssWageBase) * pay.ssRate;
    var medThreshold = pay.addlMedicareThreshold[i.filing] || pay.addlMedicareThreshold.single;
    var medicare = ficaWages * pay.medicareRate + Math.max(0, ficaWages - medThreshold) * pay.addlMedicareRate;

    var stateTax = Math.max(0, gross - k401 - health) * (i.stateTaxPct || 0) / 100;

    var annual = gross - k401 - health - fedTax - ss - medicare - stateTax;
    return {
      monthly: annual / 12,
      annual: annual,
      parts: { gross: gross, k401: k401, health: health, federal: fedTax, socialSecurity: ss, medicare: medicare, state: stateTax }
    };
  }

  // Standard lender DTI: housing (PITI + PMI + HOA) <= frontPct of gross,
  // housing + other debts <= backPct of gross. Lenders ignore maintenance.
  function bankMax(i) {
    var grossMo = i.grossAnnual / 12;
    var front = grossMo * i.frontDti;
    var back = grossMo * i.backDti - i.debts;
    var budget = Math.max(0, Math.min(front, back));
    var params = loanParams(i, 0);
    var price = solvePrice(budget, params);
    return {
      price: price,
      budget: budget,
      limitedBy: back < front ? 'back-end DTI (debts)' : 'front-end DTI (housing)',
      costs: monthlyCosts(price, params)
    };
  }

  // Cash-capped results where the down payment is at least this share of the price are not shown.
  var DEGENERATE_DOWN_SHARE = 0.5;

  // Take-home model: what's left after living costs, debts, savings and a buffer goes to housing.
  function comfortable(i, bank) {
    var budget = i.takeHome - i.nonHousing - i.debts - i.savingsGoal - i.buffer;
    var params = loanParams(i, i.maintRate);
    var price = budget > 0 ? solvePrice(budget, params) : 0;
    var notes = [];
    var limitedBy = 'monthly budget';

    if (bank && price > bank.price) {
      price = bank.price;
      limitedBy = 'lender limit (Lender max)';
    }

    // Minimum down payment (only set when we're suggesting a down payment): conventional loans need ~3%.
    if (i.minDownRate > 0 && price > i.down / i.minDownRate) {
      price = i.down / i.minDownRate;
      limitedBy = 'minimum down payment (3%)';
    }

    // Emergency reserve = N months of essential spending at the new home:
    // living expenses + debt payments + the actual all-in housing cost at this price.
    // (Savings goal and cushion are left out: you'd pause those in an emergency.)
    var essentialOther = i.nonHousing + i.debts;
    function reserveAt(p) { return i.reserveMonths * (essentialOther + monthlyCosts(p, params).total); }
    function cashNeededAt(p) { return i.down + p * i.closingRate + reserveAt(p); }

    // Cash check: down payment + closing costs + reserve must all come out of savings.
    // Cash needed rises with price (with a jump where PMI starts), so bisect for the largest price that fits.
    if (i.cashSavings != null && price > 0 && cashNeededAt(price) > i.cashSavings) {
      if (cashNeededAt(Math.min(i.down, price)) > i.cashSavings) {
        price = 0;
        notes.push('Your down payment leaves too little savings for closing costs and an emergency reserve. Try a smaller down payment.');
      } else {
        var lo = Math.min(i.down, price), hi = price;
        for (var k = 0; k < 60; k++) {
          var mid = (lo + hi) / 2;
          if (cashNeededAt(mid) <= i.cashSavings) lo = mid; else hi = mid;
        }
        price = lo;
        // A cash-capped home barely bigger than the down payment (e.g. a $54k home on a $2 loan) isn't a
        // real answer: report it like the no-room case instead of showing it as a price.
        if (i.down >= DEGENERATE_DOWN_SHARE * price) {
          notes.push('At this down payment, the savings left for closing costs and the reserve only fit a home of about $' +
            Math.round(price / 1000) + 'k, barely more than the down payment itself. That isn\'t a realistic mortgage, so no Fits your budget price is shown. Try a smaller down payment.');
          price = 0;
        }
      }
      limitedBy = 'cash for closing costs + reserve';
    }

    if (budget <= 0) {
      notes.push('After expenses, debts, savings and cushion, nothing is left for housing.');
      limitedBy = 'monthly budget';
    }

    return {
      price: price,
      budget: Math.max(0, budget),
      limitedBy: limitedBy,
      reserve: reserveAt(price),
      closingCosts: price * i.closingRate,
      cashNeeded: cashNeededAt(price),
      notes: notes,
      costs: monthlyCosts(price, params)
    };
  }

  function loanParams(i, maintRate) {
    return {
      down: i.down, rate: i.rate, years: i.years, taxRate: i.taxRate, insRate: i.insRate,
      maintRate: maintRate, pmiRate: i.pmiRate, pmiTiers: i.pmiTiers, hoa: i.hoa, pmiThreshold: 0.20
    };
  }

  // Smallest down payment we'll suggest, as a share of price (conventional 97% LTV loans).
  var MIN_DOWN_RATE = 0.03;


  // Comfortable price if the buyer put `down` toward the purchase instead of what they entered.
  function comfortableWithDown(i, down) {
    var j = Object.assign({}, i, { down: down, minDownRate: MIN_DOWN_RATE });
    return comfortable(j, bankMax(j));
  }

  // When total savings is known, find the down payment that gives the highest comfortable price.
  // More down = bigger price from the monthly budget, but less cash left for closing costs and the reserve.
  // We only search 0..min(entered down, savings): suggesting a SMALLER down payment fixes a cash squeeze;
  // telling someone to put MORE of their savings into the house is a judgment call we leave to them.
  // The curve has kinks (PMI at 20% down, the cash cap), so scan a coarse grid, refine around the best
  // point, then round down to $100 so the suggestion is a clean number that still fits.
  function suggestDown(i) {
    if (i.cashSavings == null || i.cashSavings <= 0) return null;
    var S = Math.min(i.cashSavings, i.down);
    if (S <= 0) return null;
    function best(lo, hi, steps, start) {
      var b = start;
      for (var k = 0; k <= steps; k++) {
        var d = lo + (hi - lo) * k / steps;
        var c = comfortableWithDown(i, d);
        if (!b || c.price > b.result.price + 1e-6) b = { down: d, result: c };
      }
      return b;
    }
    var steps = 200, step = S / steps;
    var b = best(0, S, steps, null);
    b = best(Math.max(0, b.down - step), Math.min(S, b.down + step), 200, b);
    var rounded = Math.floor(b.down / 100) * 100;
    var r = comfortableWithDown(i, rounded);
    return { down: rounded, result: r };
  }

  // i: fully resolved inputs (see app.js resolveInputs)
  function calculate(i) {
    var bank = bankMax(i);
    var comf = comfortable(i, bank);
    var out = { bankMax: bank, comfortable: comf, suggestion: null };
    var s = suggestDown(i);
    // Only suggest when it moves the answer by more than rounding ($1,000).
    if (s && s.result.price > comf.price + 1000) {
      out.suggestion = { down: s.down, enteredDown: i.down, enteredPrice: comf.price, result: s.result };
    }
    return out;
  }

  var Afford = {
    piFactor: piFactor,
    pmiRateAt: pmiRateAt,
    monthlyCosts: monthlyCosts,
    solvePrice: solvePrice,
    estimateTakeHome: estimateTakeHome,
    bankMax: bankMax,
    comfortable: comfortable,
    suggestDown: suggestDown,
    calculate: calculate
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Afford;
  else root.Afford = Afford;
})(this);
