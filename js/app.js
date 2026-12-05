/* UI wiring. Reads the form, fills defaults, calls Afford.calculate, renders. Stores nothing. */
(function () {
  'use strict';
  var D = window.AffordData, A = window.Afford;
  var $ = function (id) { return document.getElementById(id); };

  // Defaults. Percent-of-take-home defaults are rough rules of thumb, shown to the user as placeholders.
  var DEF = {
    k401Pct: 5, health: 200, rate: 7.2, years: 30, maintPct: 1, hoa: 0,
    closingPct: 3, reserveMonths: 6, frontDti: 28, backDti: 36,
    nonHousingShare: 0.50, savingsShare: 0.10, bufferShare: 0.05
  };

  var states = Object.keys(D.STATE_NAMES).sort(function (a, b) {
    return D.STATE_NAMES[a].localeCompare(D.STATE_NAMES[b]);
  });
  function avg(obj) { var s = 0; states.forEach(function (k) { s += obj[k]; }); return s / states.length; }
  var US = {
    tax: avg(D.PROPERTY_TAX_PCT),
    ins: states.reduce(function (s, k) { return s + D.insurancePct(k); }, 0) / states.length,
    income: avg(D.STATE_INCOME_TAX_PCT)
  };

  var stateSel = $('state');
  stateSel.innerHTML = '<option value="">US average</option>' + states.map(function (k) {
    return '<option value="' + k + '">' + D.STATE_NAMES[k] + '</option>';
  }).join('');

  var money0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function usd(n) { return money0.format(Math.round(n || 0)); }
  function usdK(n) { return money0.format(Math.round((n || 0) / 1000) * 1000); }
  function pct(n, d) { return (+n).toFixed(d == null ? 2 : d).replace(/\.?0+$/, '') + '%'; }

  var SRC = null; // when set, inputs are read from this object instead of the form (used for the example)
  function val(id) { return SRC ? (SRC[id] == null ? '' : String(SRC[id])) : $(id).value; }
  function num(id) {
    var raw = val(id).replace(/[$,%\s]/g, '');
    if (raw === '') return null;
    var n = parseFloat(raw);
    return isFinite(n) ? n : null;
  }
  function pick(v, d) { return v == null ? d : v; }

  function resolveInputs() {
    var st = SRC ? (SRC.state || '') : stateSel.value;
    var incomeRaw = num('income') || 0;
    var grossAnnual = val('incomePeriod') === 'month' ? incomeRaw * 12 : incomeRaw;
    var filing = val('filing') || 'single';

    var stateTaxDefault = st ? D.STATE_INCOME_TAX_PCT[st] : US.income;
    var taxDefault = st ? D.PROPERTY_TAX_PCT[st] : US.tax;
    var insDefault = st ? D.insurancePct(st) : US.ins;

    var est = A.estimateTakeHome({
      grossAnnual: grossAnnual, filing: filing,
      k401Pct: pick(num('k401Pct'), DEF.k401Pct),
      healthMonthly: pick(num('health'), DEF.health),
      stateTaxPct: pick(num('stateTaxPct'), stateTaxDefault)
    }, D);
    var takeHomeEntered = num('takeHome');
    var takeHome = pick(takeHomeEntered, Math.max(0, est.monthly));

    var dNon = takeHome * DEF.nonHousingShare, dSave = takeHome * DEF.savingsShare, dBuf = takeHome * DEF.bufferShare;

    // Show the live defaults as placeholders so the user sees exactly what's assumed.
    if (!SRC) {
    $('takeHome').placeholder = grossAnnual ? Math.round(est.monthly).toLocaleString('en-US') + ' (estimated)' : '';
    $('stateTaxPct').placeholder = (+stateTaxDefault.toFixed(2)).toString();
    $('taxPct').placeholder = (+taxDefault.toFixed(2)).toString();
    $('insPct').placeholder = (+insDefault.toFixed(2)).toString();
    $('nonHousing').placeholder = Math.round(dNon).toLocaleString('en-US');
    $('savingsGoal').placeholder = Math.round(dSave).toLocaleString('en-US');
    $('buffer').placeholder = Math.round(dBuf).toLocaleString('en-US');
    }

    var i = {
      state: st, filing: filing, grossAnnual: grossAnnual,
      takeHome: takeHome, takeHomeEstimated: takeHomeEntered == null, estimate: est,
      debts: pick(num('debts'), 0),
      down: pick(num('down'), 0),
      nonHousing: pick(num('nonHousing'), dNon),
      savingsGoal: pick(num('savingsGoal'), dSave),
      buffer: pick(num('buffer'), dBuf),
      rate: pick(num('rate'), DEF.rate) / 100,
      years: parseInt(val('years') || '30', 10),
      taxRate: pick(num('taxPct'), taxDefault) / 100,
      insRate: pick(num('insPct'), insDefault) / 100,
      maintRate: pick(num('maintPct'), DEF.maintPct) / 100,
      // PMI: tiered by down payment share unless the user typed a flat rate.
      pmiRate: pick(num('pmiPct'), 0) / 100,
      pmiTiers: num('pmiPct') == null ? D.pmiTiersFor(val('score') || D.DEFAULT_SCORE) : null,
      score: val('score') || D.DEFAULT_SCORE,
      hoa: pick(num('hoa'), DEF.hoa),
      cashSavings: num('cashSavings'),
      closingRate: pick(num('closingPct'), DEF.closingPct) / 100,
      reserveMonths: pick(num('reserveMonths'), DEF.reserveMonths),
      frontDti: pick(num('frontDti'), DEF.frontDti) / 100,
      backDti: pick(num('backDti'), DEF.backDti) / 100
    };
    i.defaultsUsed = {
      nonHousing: num('nonHousing') == null, savingsGoal: num('savingsGoal') == null, buffer: num('buffer') == null
    };
    return i;
  }

  function rows(list) {
    return list.map(function (r) {
      var cls = r.cls ? ' class="' + r.cls + '"' : '';
      return '<tr' + cls + '><th scope="row">' + r[0] + '</th>' + r.slice(1).map(function (c) {
        return '<td>' + c + '</td>';
      }).join('') + '</tr>';
    }).join('');
  }
  function total(label) { var r = [].slice.call(arguments); r.cls = 'total'; return r; }
  var LIMIT = '<span class="tag limit">Limit (fixed)</span> ';
  function sub(label) { var r = [].slice.call(arguments); r.cls = 'subtotal'; return r; }

  // Example for the empty state, computed with the same engine and defaults.
  var EXAMPLE = { income: 100000, down: 40000, debts: 300, state: 'OH', filing: 'single', years: 30, incomePeriod: 'year' };
  function exampleText() {
    SRC = EXAMPLE;
    try {
      var r = A.calculate(resolveInputs());
      return 'Example: a single buyer in Ohio earning $100,000 with $40,000 down and $300/mo of debts. ' +
        'A lender would likely approve about <strong>' + usdK(r.bankMax.price) + '</strong>. ' +
        'Their take-home pay comfortably carries about <strong>' + usdK(r.comfortable.price) + '</strong>.';
    } finally { SRC = null; }
  }

  function render() {
    var i = resolveInputs();
    var empty = !i.grossAnnual;
    $('intro').hidden = !empty;
    document.querySelector('.headline').hidden = empty;
    $('details').hidden = empty;
    $('gapText').hidden = empty;
    $('whatIf').hidden = empty;
    if (empty) {
      $('assumeNote').hidden = true; $('suggestNote').hidden = true;
      $('notes').innerHTML = '';
      $('example').innerHTML = exampleText();
      return;
    }

    var r = A.calculate(i), b = r.bankMax, sg = r.suggestion;
    // With a suggestion, the comfortable column shows the suggested down payment's result.
    var c = sg ? sg.result : r.comfortable;
    var downUsed = sg ? sg.down : i.down;

    $('bankPrice').textContent = usdK(b.price);
    $('comfyPrice').textContent = usdK(c.price);
    $('bankSub').textContent = usd(b.costs.total) + '/mo. Limited by ' + b.limitedBy + '.';
    $('comfySub').textContent = (sg ? 'With ' + usd(sg.down) + ' down (suggested). ' : '') +
      usd(c.costs.total) + '/mo all-in. Limited by ' + c.limitedBy + '.';

    $('suggestNote').hidden = !sg;
    if (sg) {
      $('suggestNote').innerHTML = '<strong>Suggested down payment: ' + usd(sg.down) + '</strong> (you entered ' + usd(sg.enteredDown) + '). ' +
        'Putting down ' + usd(sg.enteredDown - sg.down) + ' less keeps enough cash for closing costs and your ' + i.reserveMonths + '-month reserve, ' +
        'and raises your comfortable price from ' + usdK(sg.enteredPrice) + ' to ' + usdK(c.price) + '.' +
        (c.costs.pmiApplies ? ' That\'s ' + pct(sg.down / c.price * 100, 1) + ' down, so it includes PMI of about ' + usd(c.costs.pmi) + '/mo (' + pct(c.costs.pmiRate * 100) + ' a year).' : '');
    }

    var gap = b.price - c.price;
    $('gapText').textContent = gap > 1000
      ? 'A lender may approve about ' + usdK(gap) + ' more than your budget comfortably carries.'
      : 'Your comfortable price is at or near what a lender would approve.';

    // What-ifs: payment jump from current rent, and comfortable price if rates move a point.
    var lines = [];
    var rent = num('rent');
    if (rent != null && rent > 0) {
      var bankReal = b.costs.total + b.price * i.maintRate / 12;
      var jump = function (x) { var dlt = x - rent; return (dlt >= 0 ? '+' : '−') + usd(Math.abs(dlt)) + '/mo'; };
      lines.push('<strong>Compared with your ' + usd(rent) + ' rent:</strong> the comfortable home costs ' + usd(c.costs.total) +
        '/mo all-in (' + jump(c.costs.total) + '). The bank max home costs ' + usd(bankReal) + '/mo with maintenance (' + jump(bankReal) + ').' +
        (c.costs.total > rent ? ' Try setting aside the ' + usd(c.costs.total - rent) + ' difference each month for a few months before you buy.' : ''));
    }
    var priceAtRate = function (rate) {
      var rr = A.calculate(Object.assign({}, i, { rate: rate }));
      return rr.suggestion ? rr.suggestion.result.price : rr.comfortable.price;
    };
    var lower = Math.max(0, i.rate - 0.01), higher = i.rate + 0.01;
    lines.push('<strong>If rates move a point:</strong> comfortable price about ' + usdK(priceAtRate(lower)) + ' at ' + pct(lower * 100) +
      ', ' + usdK(c.price) + ' at ' + pct(i.rate * 100) + ' (today), ' + usdK(priceAtRate(higher)) + ' at ' + pct(higher * 100) + '.');
    $('whatIf').innerHTML = lines.map(function (l) { return '<li>' + l + '</li>'; }).join('');

    var du = i.defaultsUsed, assumed = [];
    if (du.nonHousing) assumed.push('living expenses of ' + usd(i.nonHousing) + '/mo (50% of take-home)');
    if (du.savingsGoal) assumed.push('savings beyond your 401(k) of ' + usd(i.savingsGoal) + '/mo (10%)');
    if (du.buffer) assumed.push('a cushion of ' + usd(i.buffer) + '/mo (5%)');
    $('assumeNote').hidden = !assumed.length;
    $('assumeNote').innerHTML = assumed.length
      ? '<strong>Assumed:</strong> ' + assumed.join(', ') + '. ' +
        (du.nonHousing ? 'Enter your real monthly spending for a number you can rely on.' : 'Change these in Refine.')
      : '';

    $('notes').innerHTML = c.notes.map(function (n) { return '<li>' + n + '</li>'; }).join('');

    var d = function (flag) { return flag ? ' <span class="tag">default</span>' : ''; };
    $('waterfall').innerHTML = rows([
      ['Take-home pay' + (i.takeHomeEstimated ? ' <span class="tag">estimated</span>' : ''), usd(i.takeHome)],
      ['Living expenses' + d(i.defaultsUsed.nonHousing), '−' + usd(i.nonHousing)],
      ['Debt payments', '−' + usd(i.debts)],
      ['Savings beyond 401(k)' + d(i.defaultsUsed.savingsGoal), '−' + usd(i.savingsGoal)],
      ['Cushion' + d(i.defaultsUsed.buffer), '−' + usd(i.buffer)],
      total('Housing budget', usd(c.budget))
    ]);

    var bc = b.costs, cc = c.costs;
    var bankMaint = b.price * i.maintRate / 12;
    $('costs').innerHTML = '<thead><tr><th></th><th>Bank max</th><th>Comfortable</th></tr></thead><tbody>' + rows([
      ['Home price', usdK(b.price), usdK(c.price)],
      ['Loan', usd(bc.loan), usd(cc.loan)],
      ['Principal &amp; interest', usd(bc.principalInterest), usd(cc.principalInterest)],
      ['Property tax', usd(bc.propertyTax), usd(cc.propertyTax)],
      ['Insurance', usd(bc.insurance), usd(cc.insurance)],
      ['PMI', usd(bc.pmi), usd(cc.pmi)],
      ['HOA', usd(bc.hoa), usd(cc.hoa)],
      sub('Lender payment', LIMIT + usd(bc.total), usd(cc.total - cc.maintenance)),
      ['Maintenance', usd(bankMaint) + ' <span class="tag">not counted by lender</span>', usd(cc.maintenance)],
      total('Real cost with maintenance', usd(bc.total + bankMaint), LIMIT + usd(cc.total))
    ]) + '</tbody>';

    var cashRows = [
      ['Down payment' + (sg ? ' <span class="tag limit">suggested</span>' : ''), usd(downUsed)],
      ['Closing costs (' + pct(i.closingRate * 100) + ')', usd(c.closingCosts)],
      ['Emergency reserve (' + i.reserveMonths + ' mo of essential spending)', usd(c.reserve)],
      total('Cash needed', usd(c.cashNeeded))
    ];
    if (i.cashSavings != null) cashRows.push(['Your savings', usd(i.cashSavings)]);
    $('cash').innerHTML = rows(cashRows);

    var e = i.estimate.parts;
    $('assumptions').innerHTML = [
      i.takeHomeEstimated
        ? 'Take-home estimated (approximate): ' + usd(e.gross / 12) + ' gross − ' + usd(e.k401 / 12) + ' 401(k) − ' + usd(e.health / 12) + ' health − ' + usd(e.federal / 12) + ' federal − ' + usd((e.socialSecurity + e.medicare) / 12) + ' FICA − ' + usd(e.state / 12) + ' state/local, per month. Uses the standard deduction and ignores credits.'
        : 'Take-home pay entered by you.',
      'Location: ' + (i.state ? D.STATE_NAMES[i.state] : 'US average') + '. Property tax ' + pct(i.taxRate * 100) + ' and insurance ' + pct(i.insRate * 100) + ' of price per year.',
      'Loan: ' + pct(i.rate * 100) + ' fixed, ' + i.years + ' years. PMI ' + (i.pmiTiers
        ? 'for a ' + i.score.replace('-', '–') + ' credit score, by down payment: 15–20% down ' + pct(i.pmiTiers[0][1] * 100) + ', 10–15% ' + pct(i.pmiTiers[1][1] * 100) + ', 5–10% ' + pct(i.pmiTiers[2][1] * 100) + ', under 5% ' + pct(i.pmiTiers[3][1] * 100) + ' of the loan per year (one insurer\'s published rates, not a quote). The interest rate does not change with credit score here; enter your own quoted rate in Refine.'
        : pct(i.pmiRate * 100) + ' of the loan per year when down payment is under 20% (your rate).'),
      'Maintenance ' + pct(i.maintRate * 100) + ' of price per year (comfortable only).',
      'Default spending split for blank fields: living expenses 50%, savings beyond your 401(k) 10%, cushion 5% of take-home pay.',
      'Emergency reserve = ' + i.reserveMonths + ' months × essential spending (living expenses ' + usd(i.nonHousing) + ' + debts ' + usd(i.debts) + ' + housing at the comfortable price ' + usd(c.costs.total) + ' = ' + usd(i.nonHousing + i.debts + c.costs.total) + '/mo). Savings and cushion are left out because you\'d pause them in an emergency.',
      'Bank max uses ' + pct(i.frontDti * 100, 0) + ' housing and ' + pct(i.backDti * 100, 0) + ' total-debt ratios of gross income. Real approvals vary by loan type and credit.'
    ].map(function (t) { return '<li>' + t + '</li>'; }).join('');
  }

  // ZIP picks the state (only the state is used).
  $('zip').addEventListener('input', function () {
    var st = D.zipToState(this.value);
    if (st) stateSel.value = st;
  });

  $('refineToggle').addEventListener('click', function () {
    var open = this.getAttribute('aria-expanded') === 'true';
    this.setAttribute('aria-expanded', String(!open));
    $('refine').hidden = open;
    this.textContent = open ? 'Refine with your real numbers' : 'Hide details';
  });

  $('calc').addEventListener('input', render);
  $('calc').addEventListener('change', render);
  $('calc').addEventListener('submit', function (e) { e.preventDefault(); });

  // ?embed=1 hides the page header/footer for iframe use on partner sites (disclaimer stays).
  if (/[?&]embed=1\b/.test(location.search)) document.documentElement.classList.add('embed');

  render();
})();
