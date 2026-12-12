/* UI wiring. Reads the form, fills defaults, calls Afford.calculate, renders. Stores nothing. */
(function () {
  'use strict';
  var D = window.AffordData, A = window.Afford;
  var $ = function (id) { return document.getElementById(id); };

  // Defaults. Percent-of-take-home defaults are rough rules of thumb, shown to the user as placeholders.
  // Default rate comes from js/rate.js (refreshed weekly by a GitHub Action); 7.21 only if that file failed to load.
  var RATE = window.AFFORD_RATE || { rate: 7.21, asOf: null };
  var DEF = {
    k401Pct: 5, health: 200, rate: RATE.rate, years: 30, maintPct: 1, hoa: 0,
    closingPct: 3, reserveMonths: 6, frontDti: 28, backDti: 36,
    nonHousingShare: 0.50, savingsShare: 0.10, bufferShare: 0.05
  };

  var states = Object.keys(D.STATE_NAMES).sort(function (a, b) {
    return D.STATE_NAMES[a].localeCompare(D.STATE_NAMES[b]);
  });
  function avg(obj) { var s = 0; states.forEach(function (k) { s += obj[k]; }); return s / states.length; }
  var US = {
    tax: avg(D.PROPERTY_TAX_PCT),
    ins: states.reduce(function (s, k) { return s + D.insurancePct(k); }, 0) / states.length
  };
  // State + local income tax as an effective % of wages, from 2026 brackets. With no state picked,
  // the simple average across states. With no income typed, shown for $75k so the field isn't blank.
  function stateTaxPctFor(st, wages, filing) {
    var w = wages > 0 ? wages : 75000;
    if (st) return D.stateIncomeTaxPct(st, w, filing);
    return states.reduce(function (s, k) { return s + D.stateIncomeTaxPct(k, w, filing); }, 0) / states.length;
  }

  // Rate chip in the header, placeholder, and source line all follow js/rate.js.
  var rateDay = RATE.asOf ? new Date(RATE.asOf + 'T12:00:00Z') : null;
  function rateDate(opts) { return rateDay ? rateDay.toLocaleDateString('en-US', Object.assign({ timeZone: 'UTC' }, opts)) : ''; }
  var rateWeek = rateDay ? 'week of ' + rateDate({ month: 'short', day: 'numeric', year: 'numeric' }) : 'recent week';
  if (rateDay) {
    $('rateFact').innerHTML = '30-yr fixed avg <b>' + RATE.rate.toFixed(2) + '%</b> · Freddie Mac, ' + rateDate({ month: 'short', day: 'numeric' }) +
      ' <span class="upd">Updated weekly</span>';
    $('rateSource').textContent = 'Default rate: Freddie Mac weekly survey, 30-year fixed averaged ' + RATE.rate.toFixed(2) + '% on ' +
      rateDate({ month: 'short', day: 'numeric', year: 'numeric' }) + '. Updated automatically each week.';
  }
  $('rate').placeholder = String(RATE.rate);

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
    var sav = num('cashSavings'), sale = Math.max(0, num('saleCash') || 0);

    var taxDefault = st ? D.PROPERTY_TAX_PCT[st] : US.tax;
    // A ZIP in the chosen state switches property tax to that county's average.
    var county = SRC ? null : countyFor($('zip').value);
    if (county && county.state !== st) county = null;
    if (county) taxDefault = county.rate;
    var taxSource = num('taxPct') != null ? 'you' : county ? 'county' : st ? 'state' : 'us';
    var insDefault = st ? D.insurancePct(st) : US.ins;

    var estIn = {
      grossAnnual: grossAnnual, filing: filing,
      // 401(k) as a share of gross (%) or a household monthly amount ($); blank = 5% either way.
      k401Pct: k401Mode === 'pct' ? pick(num('k401Pct'), DEF.k401Pct) : DEF.k401Pct,
      k401Monthly: k401Mode === 'usd' ? pick(num('k401Pct'), grossAnnual * DEF.k401Pct / 100 / 12) : null,
      healthMonthly: pick(num('health'), DEF.health),
      stateTaxPct: 0
    };
    // State tax is figured on wages after 401(k) and health premiums, the same base the estimator taxes.
    var pre = A.estimateTakeHome(estIn, D).parts;
    var stateTaxDefault = stateTaxPctFor(st, pre.gross - pre.k401 - pre.health, filing);
    estIn.stateTaxPct = pick(num('stateTaxPct'), stateTaxDefault);
    var est = A.estimateTakeHome(estIn, D);
    var takeHomeEntered = (SRC || thMode !== 'known') ? null : num('takeHome');
    var takeHome = pick(takeHomeEntered, Math.max(0, est.monthly));

    var dNon = takeHome * DEF.nonHousingShare, dSave = takeHome * DEF.savingsShare, dBuf = takeHome * DEF.bufferShare;

    // Show the live defaults as placeholders so the user sees exactly what's assumed.
    if (!SRC) {
    $('takeHome').placeholder = grossAnnual ? Math.round(est.monthly).toLocaleString('en-US') + ' (estimated)' : '';
    $('stateTaxPct').placeholder = (+stateTaxDefault.toFixed(2)).toString();
    $('k401Pct').placeholder = k401Mode === 'pct' ? String(DEF.k401Pct) : Math.round(grossAnnual * DEF.k401Pct / 100 / 12).toLocaleString('en-US');
    $('taxPct').placeholder = (+taxDefault.toFixed(2)).toString();
    $('insPct').placeholder = (+insDefault.toFixed(2)).toString();
    $('nonHousing').placeholder = Math.round(dNon).toLocaleString('en-US');
    $('savingsGoal').placeholder = Math.round(dSave).toLocaleString('en-US');
    $('buffer').placeholder = Math.round(dBuf).toLocaleString('en-US');
    }

    var i = {
      state: st, county: county ? county.name : '', taxSource: taxSource, filing: filing,
      insTyped: num('insPct') != null, stateTaxTyped: num('stateTaxPct') != null, rateTyped: num('rate') != null, grossAnnual: grossAnnual,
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
      cashSavings: (sav == null && !sale) ? null : (sav || 0) + sale,
      savingsOnly: sav, saleCash: sale,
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


  // One-line summaries on the folded sections, so the defaults in use are visible without opening them.
  function foldSummaries(i) {
    var mo = function (n) { return usd(n) + '/mo'; };
    var spend = i.defaultsUsed.nonHousing ? 'spending assumed' : 'spending ' + mo(i.nonHousing);
    $('sumBudget').textContent = (i.grossAnnual ? 'Take-home ' + mo(i.takeHome) + (i.takeHomeEstimated ? ' (estimated)' : '') : 'Take-home pay and spending') +
      (i.grossAnnual ? ' · ' + spend : '');
    var where = i.county ? i.county : i.state ? D.STATE_NAMES[i.state] + ' average' : 'US average';
    $('sumHome').textContent = where + ' tax · insurance' + (i.hoa ? ' · HOA ' + mo(i.hoa) : '') + ' · upkeep ' + pct(i.maintRate * 100, 1);
    $('sumLoan').textContent = pct(i.rate * 100, 2) + ' · ' + i.years + ' years · ' +
      (i.reserveMonths > 0 ? 'keep ' + i.reserveMonths + ' months of cash' : 'no cash reserve');
  }

  // Example for the empty state, computed with the same engine and defaults.
  var EXAMPLE = { income: 100000, down: 40000, debts: 300, state: 'OH', filing: 'single', years: 30, incomePeriod: 'year' };
  function render() {
    var i = resolveInputs();
    var empty = !i.grossAnnual;
    var results = document.querySelector('.results');
    $('intro').hidden = !empty;
    // While example numbers show, the line under the big number says so (same spot, so nothing shifts).
    // Line under the big number: example → partly example → all yours. One line, same spot, so nothing shifts.
    var exIds = [].map.call(document.querySelectorAll('#calc [data-example]'), function (el) { return el.id; });
    var exNames = { down: 'down payment', cashSavings: 'savings' };
    var isExample = !empty && exIds.indexOf('income') >= 0;
    var partLeft = !empty && !isExample ? exIds.map(function (id) { return exNames[id]; }).filter(Boolean) : [];
    $('exampleNote').hidden = !isExample;
    $('partNote').hidden = !partLeft.length;
    if (partLeft.length) $('partFields').textContent = partLeft.join(' and ');
    $('basisText').hidden = isExample || partLeft.length > 0;
    results.classList.toggle('preview', empty);
    $('gapText').hidden = empty;
    $('whatIf').hidden = empty;
    guide(i, empty ? null : A.calculate(i));
    foldSummaries(i);
    if (empty) {
      $('whyNote').hidden = true;
      // Preview: the real layout drawn from an example buyer, in grey, with every number blanked.
      $('assumeNote').hidden = true; $('suggestNote').hidden = true;
      $('notes').innerHTML = '';
      var ei;
      SRC = EXAMPLE;
      try { ei = resolveInputs(); } finally { SRC = null; }
      var er = A.calculate(ei);
      $('bankPrice').textContent = '—';
      $('comfyPrice').textContent = '—';
      $('bankSub').textContent = 'What a lender would likely approve, from your income before tax.';
      $('comfySub').textContent = 'What your take-home pay can carry after spending, debts and savings.';
      window.Charts.update({ i: ei, r: er, b: er.bankMax, c: er.comfortable, rent: null, calculate: A.calculate, placeholder: true });
      return;
    }

    var r = A.calculate(i), b = r.bankMax, sg = r.suggestion;
    // The page always shows the down payment the user entered; a suggestion is offered, not applied.
    var c = r.comfortable;

    $('bankPrice').textContent = usdK(b.price);
    $('comfyPrice').textContent = usdK(c.price);
    $('bankSub').textContent = usd(b.costs.total) + '/mo. Limited by ' + b.limitedBy + '.';
    $('comfySub').textContent = c.price < 1 ? 'No realistic home fits these inputs. See the notes below.'
      : (applied ? 'With ' + usd(i.down) + ' down (suggested). ' : '') + usd(c.costs.total) + '/mo all-in. Limited by ' + c.limitedBy + '.';

    var sc = sg && sg.result, note = '';
    // The suggestion and its Undo now live in the gold "Why" card; this older note stays hidden.
    $('suggestNote').hidden = true;
    if (sg) {
      pendingDown = sg.down;
      note = '<strong>Putting more down here shrinks your price. ' + usd(sg.down) + ' down gets you the most home:</strong> about ' + usdK(sc.price) +
        (sg.enteredPrice >= 1000 ? ' instead of ' + usdK(sg.enteredPrice) + ' with your ' + usd(sg.enteredDown) + '.' : '. With your ' + usd(sg.enteredDown) + ', no realistic home fits your savings.') +
        ' Paying less down keeps enough cash for closing costs and your ' + i.reserveMonths + '-month reserve.' +
        (sc.costs.pmiApplies ? ' That\'s ' + pct(sg.down / sc.price * 100, 1) + ' down, so it includes PMI of about ' + usd(sc.costs.pmi) + '/mo (' + pct(sc.costs.pmiRate * 100) + ' a year).' : '') +
        ' <button type="button" class="note-btn" data-act="apply">Use ' + usd(sg.down) + ' down</button>';
    } else if (applied) {
      note = '<strong>Using the suggested down payment of ' + usd(i.down) + '</strong> (you entered ' + usd(applied.down) + ', which gave a Fits your budget price of ' + usdK(applied.price) + ').' +
        ' <button type="button" class="note-btn" data-act="undo">Go back to ' + usd(applied.down) + '</button>';
    }
    // Only rewrite when the text changes, so a blur-triggered re-render doesn't swap the button mid-click.
    if (note && note !== lastNote) { $('suggestNote').innerHTML = note; lastNote = note; }

    // The gap bar: where Fits your budget sits on the way to Lender max.
    var top = Math.max(b.price, c.price, 1), cw = Math.max(0, c.price) / top * 100, bw = b.price / top * 100;
    var rail = $('gapRail');
    rail.style.setProperty('--c', cw.toFixed(1) + '%'); rail.style.setProperty('--b', bw.toFixed(1) + '%');
    $('railComfy').textContent = usdK(c.price).replace(/,000$/, 'k');
    $('railBank').textContent = usdK(b.price).replace(/,000$/, 'k');
    rail.classList.toggle('close', bw - cw < 14);

    var gap = b.price - c.price;
    $('gapText').textContent = gap > 1000
      ? 'A lender may approve about ' + usdK(gap) + ' more than fits your budget.'
      : 'What fits your budget is at or near what a lender would approve.';

    // Payment jump from current rent (the cost card also marks rent on the chart).
    var rent = num('rent');
    var lines = [];
    if (rent != null && rent > 0 && c.costs.total > rent) {
      lines.push('<strong>Compared with your ' + usd(rent) + ' rent</strong>, the home that fits your budget costs ' + usd(c.costs.total - rent) +
        ' more a month. Try setting that difference aside for a few months before you buy.');
    }
    setHTML('whyNote', whyText(i, c, b, sg));
    $('whyNote').hidden = !$('whyNote').innerHTML;
    $('whatIf').innerHTML = lines.map(function (l) { return '<li>' + l + '</li>'; }).join('');

    var du = i.defaultsUsed, assumed = [];
    if (du.nonHousing) assumed.push('living expenses of ' + usd(i.nonHousing) + '/mo (50% of take-home)');
    if (du.savingsGoal) assumed.push('savings beyond your 401(k) of ' + usd(i.savingsGoal) + '/mo (10%)');
    if (du.buffer) assumed.push('a cushion of ' + usd(i.buffer) + '/mo (5%)');
    $('assumeNote').hidden = !assumed.length;
    setHTML('assumeNote', assumed.length
      ? '<span class="assume-i" aria-hidden="true">i</span><span><strong>Assumed:</strong> ' + assumed.join(', ') + '. ' +
        (du.nonHousing ? jump('nonHousing', 'Enter your real monthly spending') + ' for a number you can rely on.'
          : jump(du.savingsGoal ? 'savingsGoal' : 'buffer', 'Change ' + (assumed.length > 1 ? 'these' : 'it')) + ' under Budget.') + '</span>'
      : '');

    $('notes').innerHTML = c.notes.map(function (n) { return '<li>' + n + '</li>'; }).join('');

    window.Charts.update({ i: i, r: r, b: b, c: c, rent: rent, calculate: A.calculate });

    var e = i.estimate.parts;
    $('assumptions').innerHTML = [
      i.takeHomeEstimated
        ? 'Take-home estimated (approximate): ' + usd(e.gross / 12) + ' gross − ' + usd(e.k401 / 12) + ' 401(k) − ' + usd(e.health / 12) + ' health − ' + usd(e.federal / 12) + ' federal − ' + usd((e.socialSecurity + e.medicare) / 12) + ' FICA − ' + usd(e.state / 12) + ' state/local, per month. Uses the standard deduction and ignores credits.'
        : 'Take-home pay entered by you.',
      'Location: ' + (i.county ? i.county + ' (property tax is the county average)' : i.state ? D.STATE_NAMES[i.state] + ' (state averages)' : 'US average') + '. Property tax ' + pct(i.taxRate * 100) + ' and insurance ' + pct(i.insRate * 100) + ' of price per year.',
      'Loan: ' + pct(i.rate * 100) + ' fixed, ' + i.years + ' years. PMI ' + (i.pmiTiers
        ? 'for a ' + i.score.replace('-', '–') + ' credit score, by down payment: 15–20% down ' + pct(i.pmiTiers[0][1] * 100) + ', 10–15% ' + pct(i.pmiTiers[1][1] * 100) + ', 5–10% ' + pct(i.pmiTiers[2][1] * 100) + ', under 5% ' + pct(i.pmiTiers[3][1] * 100) + ' of the loan per year (one insurer\'s published rates, not a quote). The interest rate does not change with credit score here; enter your own quoted rate in Loan &amp; Cash.'
        : pct(i.pmiRate * 100) + ' of the loan per year when down payment is under 20% (your rate).'),
      'Maintenance ' + pct(i.maintRate * 100) + ' of price per year (Fits your budget only).',
      'Default spending split for blank fields: living expenses 50%, savings beyond your 401(k) 10%, cushion 5% of take-home pay.',
      'Emergency reserve = ' + i.reserveMonths + ' months × essential spending (living expenses ' + usd(i.nonHousing) + ' + debts ' + usd(i.debts) + ' + housing at the Fits your budget price ' + usd(c.costs.total) + ' = ' + usd(i.nonHousing + i.debts + c.costs.total) + '/mo). Savings and cushion are left out because you\'d pause them in an emergency.',
      'Lender max uses ' + pct(i.frontDti * 100, 0) + ' housing and ' + pct(i.backDti * 100, 0) + ' total-debt ratios of gross income. Real approvals vary by loan type and credit.'
    ].map(function (t) { return '<li>' + t + '</li>'; }).join('');
  }

  // ZIP -> state, and ZIP -> county property tax. The county table (js/county-tax.js, ~120 KB gzipped)
  // loads from this site only once someone types a full ZIP; nothing is sent anywhere.
  var countyState = 'idle'; // idle | loading | ready | failed
  function loadCounties() {
    if (countyState !== 'idle') return;
    countyState = 'loading';
    var s = document.createElement('script');
    s.src = 'js/county-tax.js';
    s.onload = function () { countyState = window.COUNTY_TAX ? 'ready' : 'failed'; zipChanged(); };
    s.onerror = function () { countyState = 'failed'; zipChanged(); };
    document.head.appendChild(s);
  }
  function countyFor(zip) {
    var T = window.COUNTY_TAX;
    if (!T || !/^\d{5}$/.test(zip)) return null;
    var list = T.z[zip.slice(0, 3)], tail = zip.slice(3);
    if (!list) return null;
    for (var k = 0; k < list.length; k += 5) {
      if (list.substr(k, 2) === tail) {
        var c = T.c[parseInt(list.substr(k + 2, 3), 16)];
        return { name: c[0], state: c[1], rate: c[2] };
      }
    }
    return null;
  }
  function zipChanged(keepState) {
    var zip = $('zip').value.replace(/\D/g, '');
    var st = keepState === true ? null : D.zipToState(zip);
    if (st) stateSel.value = st;
    if (zip.length === 5 && countyState === 'idle') loadCounties();
    render();
  }
  $('zip').addEventListener('input', function () { zipChanged(); });
  stateSel.addEventListener('change', function () { zipChanged(true); });

  // ---------- "Why this price": names what caps Comfortable and the exact field that changes it ----------
  function jump(field, label, kind) { return '<button type="button" class="' + (kind === 'go' ? 'why-go' : kind === 'alt' ? 'why-alt' : 'why-link') + '" data-jump="' + field + '">' + label + '</button>'; }
  // Each card: what caps the price (one line of why), ONE best fix with its effect, then other fixes as quiet links.
  function whyText(i, c, b, sg) {
    if (!(c.price > 0)) return '';
    var head, body, best = null, opts = [];
    // What a change would do to Comfortable, rounded like the headline; null if it barely moves it.
    function gain(changes) {
      var j = Object.assign({}, i, changes), p = A.calculate(j).comfortable.price;
      return p - c.price >= 1000 ? p : null;
    }
    // A fix: what to do, the price it gets you (null = can't say), the field it opens.
    function fix(label, p, field, btn, extra) { return { label: label, price: p, field: field, btn: btn, extra: extra || '' }; }
    function add(f) { if (f && (f.price || f.price === null)) opts.push(f); }
    var half = i.reserveMonths > 1 ? Math.floor(i.reserveMonths / 2) : 0;
    if (/cash/.test(c.limitedBy)) {
      var after = i.cashSavings - i.down - c.closingCosts;
      head = 'Why ' + usdK(c.price) + '? Your ' + (i.saleCash ? 'cash runs' : 'savings run') + ' out.';
      body = i.reserveMonths > 0
        ? 'After ' + usd(i.down) + ' down and ' + usd(c.closingCosts) + ' closing costs, the ' + usd(after) + ' left is your ' + i.reserveMonths + '-month <b>Cash to keep</b> reserve.'
        : 'Your ' + usd(i.cashSavings) + (i.saleCash ? ' (savings plus home sale)' : '') + ' covers only the ' + usd(i.down) + ' down payment and ' + usd(c.closingCosts) + ' closing costs.';
      if (sg) {
        var sc = sg.result;
        best = fix('Put ' + usd(sg.down) + ' down instead', sc.price, null, null, 'Keeps your full ' + i.reserveMonths + '-month reserve.' + (sc.costs.pmiApplies ? ' Adds PMI of about ' + usd(sc.costs.pmi) + '/mo.' : ''));
        best.action = '<button type="button" class="why-go" data-act="apply">Use ' + usd(sg.down) + ' down</button>';
      }
      if (i.reserveMonths > 0) add(fix('Keep ' + half + ' months of cash instead of ' + i.reserveMonths, gain({ reserveMonths: half }), 'reserveMonths', 'Change Cash to keep', 'It\'s a suggestion, not a lender rule.'));
      add(fix('Every extra $10,000 saved', gain({ cashSavings: i.cashSavings + 10000 }), 'cashSavings', 'Update savings'));
    } else if (/lender/.test(c.limitedBy)) {
      head = 'Why ' + usdK(c.price) + '? It\'s the most a lender would likely approve.';
      body = 'Your budget could carry more, but Fits your budget never goes above <b>Lender max</b>, which comes from your gross income and debts.';
      if (i.debts > 0) add(fix('Pay off your ' + usd(i.debts) + '/mo of debts', gain({ debts: 0 }), 'debts', 'Change debts'));
      add(fix('Put $10,000 more down', gain({ down: i.down + 10000 }), 'down', 'Change down payment'));
      opts.sort(function (x, y) { return y.price - x.price; });
      add(fix('Use your lender\'s own ratios, if they quoted them', null, 'frontDti', 'Lender rules'));
    } else if (/budget/.test(c.limitedBy)) {
      head = 'Why ' + usdK(c.price) + '? It\'s what your monthly budget can carry.';
      body = 'After spending, debts and savings, <b>' + usd(c.budget) + '/mo</b> is left for everything the house costs.';
      if (i.defaultsUsed.nonHousing) add(fix('Enter your real monthly spending', null, 'nonHousing', 'Enter spending', 'We assumed half your take-home. Yours may be lower.'));
      var rest = [];
      if (!i.defaultsUsed.nonHousing) rest.push(fix('Spend $200/mo less', gain({ nonHousing: Math.max(0, i.nonHousing - 200) }), 'nonHousing', 'Change spending'));
      if (i.debts > 0) rest.push(fix('Pay off your ' + usd(i.debts) + '/mo of debts', gain({ debts: 0 }), 'debts', 'Change debts'));
      if (i.savingsGoal >= 100) rest.push(fix('Save $100/mo less', gain({ savingsGoal: i.savingsGoal - 100 }), 'savingsGoal', 'Change savings'));
      rest.push(fix('Find a rate 0.5 points lower', gain({ rate: i.rate - 0.005 }), 'rate', 'Change rate'));
      rest.filter(function (f) { return f.price; }).sort(function (x, y) { return y.price - x.price; }).forEach(add);
    } else return '';
    if (!best) best = opts.shift();
    opts = opts.slice(0, 3);
    function main(f) {
      return '<div class="why-main"><p class="why-line">' + f.label +
        (f.price ? ' <span class="why-arrow">→</span> <b class="why-to">about ' + usdK(f.price) + '</b>' : '') + '</p>' +
        (f.extra ? '<p class="why-extra">' + f.extra + '</p>' : '') + '</div>';
    }
    var h = '<p class="why-head"><span class="tag limit">Limit</span> ' + head + '</p><p class="why-body">' + body + '</p>';
    if (best) h += '<div class="why-row why-best"><span class="why-k">Best fix</span><div class="why-items"><div class="why-item">' + main(best) +
      (best.action || jump(best.field, best.btn, 'go')) + '</div></div></div>';
    // Other fixes stay folded behind one link so the card reads in a glance.
    var n = opts.length, word = n === 1 ? 'other fix' : 'other fixes';
    if (n && !showMoreFixes) h += '<p class="why-more"><button type="button" class="why-link" data-act="more-fixes">' + n + ' ' + word + ' ▾</button></p>';
    if (n && showMoreFixes) h += '<div class="why-row why-other"><span class="why-k">Other fixes</span><div class="why-items">' +
      opts.map(function (f) { return '<div class="why-item">' + main(f) + jump(f.field, f.btn, 'alt') + '</div>'; }).join('') + '</div></div>' +
      '<p class="why-more"><button type="button" class="why-link" data-act="more-fixes">Hide ' + word + ' ▴</button></p>';
    if (applied) h += '<p class="why-undo">Using the suggested ' + usd(i.down) + ' down. You entered ' + usd(applied.down) + ' (' + usdK(applied.price) + '). <button type="button" class="why-link" data-act="undo">Undo</button></p>';
    return h;
  }
  // Jump to a field: open its tab (and any folded section), focus it and flash it.
  document.addEventListener('click', function (e) {
    var bt = e.target.closest && e.target.closest('[data-jump]');
    if (!bt) return;
    var id = bt.dataset.jump, f = $(id);
    // Open every folded section around the field (Budget / Home Costs / Loan & Cash, and Lender rules).
    for (var d = f.parentElement; d; d = d.parentElement) if (d.tagName === 'DETAILS') d.open = true;
    var field = f.closest('.field') || f;
    f.focus({ preventScroll: true });
    field.scrollIntoView({ block: 'center', behavior: 'smooth' });
    field.classList.remove('flash'); void field.offsetWidth; field.classList.add('flash');
  });

  // ---------- Guided inputs: "Using:" lines, running sums, path picker ----------
  var thMode = 'estimate', showPmi = false;
  var k401Mode = 'pct'; // 'pct' of gross pay, or 'usd' a month for the household
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-k401]');
    if (!b || b.dataset.k401 === k401Mode) return;
    e.preventDefault();
    // Convert a typed value so the answer doesn't jump when the unit changes.
    var v = num('k401Pct'), gross = resolveInputs().grossAnnual, f = $('k401Pct');
    if (v != null && gross > 0) {
      f.value = b.dataset.k401 === 'usd' ? withCommas(String(Math.round(v / 100 * gross / 12))) : String(+(v * 12 / gross * 100).toFixed(1));
    }
    k401Mode = b.dataset.k401;
    document.querySelectorAll('[data-k401]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    $('k401Box').className = k401Mode === 'usd' ? 'money' : 'pct';
    f.setAttribute('aria-label', k401Mode === 'usd' ? '401(k) dollars per month' : '401(k) percent of gross pay');
    render();
  });
  $('k401Pct').addEventListener('input', function () { if (k401Mode === 'usd') { var el = this, out = withCommas(el.value); if (out !== el.value) el.value = out; } });
  var linkBtn = function (act, label, extra) { return ' <button type="button" class="linkbtn" data-act="' + act + '"' + (extra || '') + '>' + label + '</button>'; };
  function line(label, value, cls) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><span>' + label + '</span><span>' + value + '</span></div>'; }

  // Rewrite only on change: a blur-triggered re-render must not swap a link out from under a click.
  function setHTML(id, html) { var el = $(id); if (el.innerHTML !== html) el.innerHTML = html; }
  function guide(i, r) {
    // 1 · You: where the location numbers come from.
    var zip = $('zip').value.replace(/\D/g, ''), c = countyFor(zip), st = stateSel.value, zipLine;
    var countyOk = c && c.state === st;
    if (zip.length < 5) zipLine = st ? '<b>Using:</b> ' + D.STATE_NAMES[st] + ' averages. ' + jump('state', 'Change state') : '<b>Using:</b> US averages. Add a ZIP for your county\'s tax, or ' + jump('state', 'pick a state') + '.';
    else if (countyState === 'loading' || countyState === 'idle') zipLine = 'Looking up your county…';
    else if (countyOk) zipLine = '<b>Using:</b> ' + c.name + ' ' + jump('state', 'Change state');
    else if (c) zipLine = 'That ZIP is in ' + c.name + ', not ' + (D.STATE_NAMES[st] || 'the state selected') + '. <b>Using:</b> ' + (D.STATE_NAMES[st] || 'US') + ' averages.';
    else zipLine = 'County not found for that ZIP. <b>Using:</b> ' + (D.STATE_NAMES[st] || 'US') + ' averages.';
    setHTML('zipHint', zipLine);

    // 2 · Budget: path picker and the running sum.
    document.querySelectorAll('[data-th]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.th === thMode)); });
    $('thKnown').hidden = thMode !== 'known';
    $('thEstimate').hidden = thMode === 'known';
    // Married filing jointly: one household figure for both earners' 401(k) and health plans.
    var joint = i.filing === 'mfj';
    $('k401Label').textContent = joint ? '401(k), both of you' : '401(k)';
    $('healthLabel').textContent = joint ? 'Health insurance, both plans / mo' : 'Health ins. / mo';
    $('payRow').classList.toggle('stack', joint);
    $('jointHint').hidden = !joint;
    setHTML('stateTaxUsing', i.stateTaxTyped ? '<b>Using:</b> your rate.' + linkBtn('clear', 'Use ours', ' data-clear="stateTaxPct"')
      : '<b>Using:</b> ' + (i.state ? D.STATE_NAMES[i.state] + ' 2026 brackets' + (D.LOCAL_INCOME_TAX_PCT[i.state] ? ' plus typical local tax' : '') : 'average of state 2026 brackets') + ' at your income (rough). Type your own if your city or county adds one.');
    var e = i.estimate.parts, math = '';
    if (i.grossAnnual) {
      if (thMode === 'estimate') {
        math += line('Pay per month', usd(e.gross / 12));
        math += line('− Federal income tax', usd(e.federal / 12));
        math += line('− Social Security &amp; Medicare', usd((e.socialSecurity + e.medicare) / 12));
        math += line('− State + local tax', usd(e.state / 12));
        math += line('− 401(k) and health insurance', usd((e.k401 + e.health) / 12));
        math += line('Take-home (estimated)', usd(i.takeHome), 'tot');
      } else {
        math += line(num('takeHome') == null ? 'Take-home: enter it above' : 'Take-home (yours)', usd(i.takeHome), 'tot');
      }
      math += line('− Living expenses', usd(i.nonHousing));
      math += line('− Debt payments', usd(i.debts));
      math += line('− Savings beyond 401(k)', usd(i.savingsGoal));
      math += line('− Cushion', usd(i.buffer));
      math += line('Housing budget', usd(Math.max(0, i.takeHome - i.nonHousing - i.debts - i.savingsGoal - i.buffer)), 'tot');
    }
    setHTML('budgetMath', math);
    setHTML('budgetLine', i.grossAnnual ? '<span>Housing budget</span><b>' + usd(Math.max(0, i.takeHome - i.nonHousing - i.debts - i.savingsGoal - i.buffer)) + '/mo</b>' : '');
    var du = i.defaultsUsed, mine = [], rule = [];
    [['nonHousing', 'living (50%)', 'living expenses'], ['savingsGoal', 'savings (10%)', 'savings'], ['buffer', 'cushion (5%)', 'cushion']].forEach(function (x) {
      (du[x[0]] ? rule : mine).push(du[x[0]] ? x[1] : x[2]);
    });
    setHTML('spendUsing', !rule.length ? '<b>Using:</b> your own spending numbers.'
      : '<b>Using:</b> rule of thumb for ' + rule.join(', ') + ' of take-home' + (mine.length ? '; your ' + mine.join(' and ') : '') + '.' +
        '');

    // 3 · Home: where tax and insurance come from, and what they add at the comfortable price.
    var taxFrom = { county: (i.county || '') + ' average', state: (D.STATE_NAMES[i.state] || '') + ' average', us: 'US average' }[i.taxSource];
    setHTML('taxUsing', i.taxSource === 'you' ? '<b>Using:</b> your rate, so your ZIP and state are ignored here.' + linkBtn('clear', 'Use the average', ' data-clear="taxPct"')
      : '<b>Using:</b> ' + taxFrom + '. Type a rate to replace it.');
    setHTML('insUsing', i.insTyped ? '<b>Using:</b> your rate.' + linkBtn('clear', 'Use the average', ' data-clear="insPct"')
      : '<b>Using:</b> ' + (i.state ? D.STATE_NAMES[i.state] : 'US') + ' average. Type a rate to replace it.');
    var cf = r && r.comfortable;
    setHTML('homeMath', cf && cf.price > 0
      ? line('At the Fits your budget price (' + usdK(cf.price) + '):', '', 'sub') +
        line('Property tax', usd(cf.costs.propertyTax)) + line('Insurance', usd(cf.costs.insurance)) + line('HOA', usd(cf.costs.hoa)) + line('Maintenance', usd(cf.costs.maintenance)) +
        line('Owning costs per month', usd(cf.costs.propertyTax + cf.costs.insurance + cf.costs.hoa + cf.costs.maintenance), 'tot')
      : '');

    // 4 · Loan: rate source, PMI in words, whether cash is checked.
    setHTML('rateUsing', i.rateTyped ? '<b>Using:</b> your rate.' + linkBtn('clear', 'Use the national average', ' data-clear="rate"')
      : '<b>Using:</b> national 30-year average (Freddie Mac, ' + rateWeek + '), not adjusted for credit score. Type your quote to replace it.');
    var pmiTyped = num('pmiPct') != null, pmiLine;
    if (pmiTyped) pmiLine = '<b>Using:</b> your rate of ' + pct(i.pmiRate * 100) + ' a year (under 20% down). Credit score is ignored.' + linkBtn('clear', 'Use credit score', ' data-clear="pmiPct"');
    else if (cf && cf.price > 0 && !cf.costs.pmiApplies) pmiLine = '<b>Using:</b> none. You\'re putting 20% or more down. Under 20%, it\'s set by your credit score.' + linkBtn('show-pmi', 'Enter my rate');
    else if (cf && cf.price > 0) pmiLine = '<b>Using:</b> ' + pct(cf.costs.pmiRate * 100) + ' a year (about ' + usd(cf.costs.pmi) + '/mo), from your credit score and ' + pct(i.down / cf.price * 100, 1) + ' down.' + linkBtn('show-pmi', 'Enter my rate');
    else pmiLine = '<b>Using:</b> your credit score and down payment. Applies only under 20% down.' + linkBtn('show-pmi', 'Enter my rate');
    setHTML('pmiUsing', pmiLine);
    $('pmiField').hidden = !(showPmi || pmiTyped);
    setHTML('saleNote', i.saleCash
      ? '+ ' + usd(i.saleCash) + ' home sale · ' + jump('saleCash', 'Edit')
      : jump('saleCash', 'Selling a home? Add that cash'));
    setHTML('cashUsing', i.cashSavings != null
      ? '<b>Using:</b> your ' + (i.saleCash ? usd(i.savingsOnly || 0) + ' savings plus ' + usd(i.saleCash) + ' from your home sale' : usd(i.cashSavings) + ' savings') + ' and ' + usd(i.down) + ' down payment above.'
      : '<b>No savings entered</b>, so these aren\'t checked.' + ' ' + jump('cashSavings', 'Add your savings'));
    var cm = '';
    if (cf && cf.price > 0) {
      var resLabel = 'Reserve to keep (' + i.reserveMonths + ' mo, recommended)';
      if (i.cashSavings != null) {
        var left = i.cashSavings - i.down - cf.closingCosts;
        cm = (i.saleCash ? line('Savings', usd(i.savingsOnly || 0)) + line('+ Home sale', usd(i.saleCash)) : line('Savings', usd(i.cashSavings))) + line('− Down payment', usd(i.down)) + line('− Closing costs', usd(cf.closingCosts)) +
          line('Left after closing', usd(left), 'tot') + line(resLabel, usd(cf.reserve), 'sub');
      } else {
        cm = line('Down payment', usd(i.down)) + line('+ Closing costs', usd(cf.closingCosts)) +
          line('Cash to close', usd(i.down + cf.closingCosts), 'tot') + line(resLabel, usd(cf.reserve), 'sub');
      }
    }
    setHTML('cashMath', cm);
  }

  document.querySelectorAll('[data-th]').forEach(function (b) {
    b.addEventListener('click', function () { thMode = b.dataset.th; render(); if (thMode === 'known') $('takeHome').focus(); });
  });
  $('calc').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.linkbtn');
    if (!b) return;
    var act = b.dataset.act;
    if (act === 'show-pmi') { showPmi = true; render(); $('pmiPct').focus(); return; }
    if (act === 'clear') { $(b.dataset.clear).value = ''; if (b.dataset.clear === 'pmiPct') showPmi = false; render(); return; }
  });

  // "?" tips: one shared bubble, fixed to the viewport and kept on screen.
  var pop = document.createElement('div');
  pop.className = 'tip-pop'; pop.id = 'tipPop'; pop.setAttribute('role', 'tooltip'); pop.hidden = true;
  document.body.appendChild(pop);
  var tipOn = null;
  function showTip(t) {
    tipOn = t; pop.textContent = t.dataset.tip; pop.hidden = false; t.setAttribute('aria-describedby', 'tipPop');
    var r = t.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    var left = Math.max(8, Math.min(r.left - 10, window.innerWidth - w - 8));
    var top = r.bottom + 8 + h > window.innerHeight ? r.top - h - 8 : r.bottom + 8;
    pop.style.left = left + 'px'; pop.style.top = Math.max(8, top) + 'px';
  }
  function hideTip(t) { if (!t || t === tipOn) { pop.hidden = true; if (tipOn) tipOn.removeAttribute('aria-describedby'); tipOn = null; } }
  [].forEach.call(document.querySelectorAll('.tip'), function (t) {
    t.addEventListener('mouseenter', function () { showTip(t); });
    t.addEventListener('mouseleave', function () { if (document.activeElement !== t) hideTip(t); });
    t.addEventListener('focus', function () { showTip(t); });
    t.addEventListener('blur', function () { hideTip(t); });
    t.addEventListener('click', function (e) { e.preventDefault(); tipOn === t && !pop.hidden ? hideTip(t) : showTip(t); });
    t.addEventListener('keydown', function (e) { if (e.key === 'Escape') hideTip(t); });
  });
  document.addEventListener('scroll', function () { hideTip(); }, true);

  // Suggested down payment: offered with a button, applied only when clicked, and undoable.
  var applied = null;     // { down, price } the user had before applying, or null
  var pendingDown = null; // the suggestion currently on offer
  var lastNote = '';
  var showMoreFixes = false;
  function onSuggest(e) {
    var act = e.target.getAttribute && e.target.getAttribute('data-act');
    if (!act) return;
    if (act === 'more-fixes') { showMoreFixes = !showMoreFixes; render(); return; }
    var down = $('down');
    if (act === 'apply' && pendingDown != null) {
      applied = { down: num('down') || 0, price: A.calculate(resolveInputs()).comfortable.price };
      down.value = withCommas(String(pendingDown));
      setExampleTag(down, false);
    } else if (act === 'undo' && applied) {
      down.value = withCommas(String(applied.down));
      applied = null;
    }
    render();
  }
  $('suggestNote').addEventListener('click', onSuggest);
  $('whyNote').addEventListener('click', onSuggest);
  $('down').addEventListener('input', function () { applied = null; });

  // Dollar fields show thousands separators as you type ("50000" -> "50,000").
  // The caret stays after the same digit; num() already strips commas.
  function withCommas(s) {
    var clean = s.replace(/[^\d.]/g, '');
    var dot = clean.indexOf('.');
    var whole = dot < 0 ? clean : clean.slice(0, dot);
    var frac = dot < 0 ? '' : '.' + clean.slice(dot + 1).replace(/\./g, '').slice(0, 2);
    whole = whole.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return whole + frac;
  }
  [].forEach.call(document.querySelectorAll('.money input'), function (el) {
    el.addEventListener('input', function () {
      var pos = el.selectionStart == null ? el.value.length : el.selectionStart;
      var digitsBefore = el.value.slice(0, pos).replace(/[^\d.]/g, '').length;
      var out = withCommas(el.value);
      if (out === el.value) return;
      el.value = out;
      var k = 0, p = 0;
      while (p < out.length && k < digitsBefore) { if (/[\d.]/.test(out[p])) k++; p++; }
      try { el.setSelectionRange(p, p); } catch (e) { /* not focused */ }
    });
  });

  // First visit: real example numbers fill the basics so the page shows a full answer straight away.
  // Change EXAMPLE_INPUTS to change the example; blank fields (debts, ZIP) use the usual defaults.
  // Each example field is tagged until the user edits it; focusing one selects it, so typing replaces it.
  var EXAMPLE_INPUTS = { income: '95,000', down: '30,000', cashSavings: '70,000' };
  function setExampleTag(el, on) {
    if (on) el.dataset.example = '1'; else delete el.dataset.example;
    var f = el.closest('.field'); if (f) f.classList.toggle('is-example', on);
  }
  Object.keys(EXAMPLE_INPUTS).forEach(function (k) {
    var el = $(k);
    if (el.value) return; // the browser restored a value the user typed
    el.value = EXAMPLE_INPUTS[k];
    setExampleTag(el, true);
    // Select on focus, and stop the click's mouseup from dropping the selection, so typing replaces the example.
    var justFocused = false;
    el.addEventListener('focus', function () { if (el.dataset.example) { el.select(); justFocused = true; } });
    el.addEventListener('mouseup', function (e) { if (justFocused) { e.preventDefault(); justFocused = false; } });
    el.addEventListener('blur', function () { justFocused = false; });
  });
  $('calc').addEventListener('input', function (e) {
    if (e.target.dataset && e.target.dataset.example) { setExampleTag(e.target, false); }
  });

  // One section open at a time. <details name="fold"> does this in current browsers; this covers older ones.
  [].forEach.call(document.querySelectorAll('details.fold'), function (d) {
    d.addEventListener('toggle', function () {
      if (d.open) [].forEach.call(document.querySelectorAll('details.fold[open]'), function (o) { if (o !== d) o.open = false; });
    });
  });

  $('calc').addEventListener('input', render);
  $('calc').addEventListener('change', render);
  $('calc').addEventListener('submit', function (e) { e.preventDefault(); });

  // Partner branding from the URL, e.g. ?brand=Acme%20Home%20Advisors&accent=1f5fa8&bar=16202c
  // brand: puts that name in the top bar (in place of Home Bearing). accent: the one brand colour (every shade is mixed from it).
  // bar: top bar background (default: a dark shade of the accent). Colours must be 6-digit hex; anything else is ignored.
  function param(k) {
    var m = location.search.match(new RegExp('[?&]' + k + '=([^&]*)'));
    if (!m) return '';
    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { return ''; }
  }
  // sub: small spaced-caps second line under the name (a two-line wordmark; hides the letter tile).
  // font=serif: the name in a serif (Playfair Display). hi: highlight colour for the second line and a thin rule under the bar.
  // logo: https URL of the partner's own logo image, hosted on their site; it replaces the tile and name (name kept as alt text).
  var brand = param('brand').trim().slice(0, 60), html = document.documentElement;
  if (brand) {
    $('brandName').textContent = brand;
    $('brandLogo').textContent = brand.charAt(0).toUpperCase();
    $('brandTag').textContent = 'Powered by Home Bearing';
    html.classList.add('has-brand');
    var sub = param('sub').trim().slice(0, 40);
    if (sub) {
      var s = document.createElement('span');
      s.className = 'bsub'; s.textContent = sub;
      $('brandName').appendChild(s);
      html.classList.add('brand-word');
    }
    if (param('font') === 'serif') html.classList.add('brand-serif');
    var logo = param('logo');
    if (/^https:\/\/[^\s"'<>]+$/i.test(logo)) {
      var img = new Image();
      img.alt = brand; img.className = 'blogo';
      img.onload = function () { html.classList.add('brand-img'); };
      img.src = logo;
      $('brandName').parentNode.insertBefore(img, $('brandName'));
    }
  }
  [['accent', '--comfy'], ['bar', '--brandbar'], ['hi', '--brandhi']].forEach(function (x) {
    var v = param(x[0]).replace(/^#/, '');
    if (/^[0-9a-f]{6}$/i.test(v)) html.style.setProperty(x[1], '#' + v);
  });

  // ?embed=1 hides the page header/footer for iframe use on partner sites (disclaimer stays).
  if (/[?&]embed=1\b/.test(location.search)) document.documentElement.classList.add('embed');

  render();
})();
