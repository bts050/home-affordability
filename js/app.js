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
    // A ZIP in the chosen state switches property tax to that county's average.
    var county = SRC ? null : countyFor($('zip').value);
    if (county && county.state !== st) county = null;
    if (county) taxDefault = county.rate;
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
      state: st, county: county ? county.name : '', filing: filing, grossAnnual: grossAnnual,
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
    // The page always shows the down payment the user entered; a suggestion is offered, not applied.
    var c = r.comfortable;

    $('bankPrice').textContent = usdK(b.price);
    $('comfyPrice').textContent = usdK(c.price);
    $('bankSub').textContent = usd(b.costs.total) + '/mo. Limited by ' + b.limitedBy + '.';
    $('comfySub').textContent = c.price < 1 ? 'No realistic home fits these inputs. See the notes below.'
      : (applied ? 'With ' + usd(i.down) + ' down (suggested). ' : '') + usd(c.costs.total) + '/mo all-in. Limited by ' + c.limitedBy + '.';

    var sc = sg && sg.result, note = '';
    $('suggestNote').hidden = !sg && !applied;
    if (sg) {
      pendingDown = sg.down;
      note = '<strong>Putting more down here shrinks your price. ' + usd(sg.down) + ' down gets you the most home:</strong> about ' + usdK(sc.price) +
        (sg.enteredPrice >= 1000 ? ' instead of ' + usdK(sg.enteredPrice) + ' with your ' + usd(sg.enteredDown) + '.' : '. With your ' + usd(sg.enteredDown) + ', no realistic home fits your savings.') +
        ' Paying less down keeps enough cash for closing costs and your ' + i.reserveMonths + '-month reserve.' +
        (sc.costs.pmiApplies ? ' That\'s ' + pct(sg.down / sc.price * 100, 1) + ' down, so it includes PMI of about ' + usd(sc.costs.pmi) + '/mo (' + pct(sc.costs.pmiRate * 100) + ' a year).' : '') +
        ' <button type="button" class="note-btn" data-act="apply">Use ' + usd(sg.down) + ' down</button>';
    } else if (applied) {
      note = '<strong>Using the suggested down payment of ' + usd(i.down) + '</strong> (you entered ' + usd(applied.down) + ', which gave a comfortable price of ' + usdK(applied.price) + ').' +
        ' <button type="button" class="note-btn" data-act="undo">Go back to ' + usd(applied.down) + '</button>';
    }
    // Only rewrite when the text changes, so a blur-triggered re-render doesn't swap the button mid-click.
    if (note && note !== lastNote) { $('suggestNote').innerHTML = note; lastNote = note; }

    var gap = b.price - c.price;
    $('gapText').textContent = gap > 1000
      ? 'A lender may approve about ' + usdK(gap) + ' more than your budget comfortably carries.'
      : 'Your comfortable price is at or near what a lender would approve.';

    // Payment jump from current rent (the cost card also marks rent on the chart).
    var rent = num('rent');
    var lines = [];
    if (rent != null && rent > 0 && c.costs.total > rent) {
      lines.push('<strong>Compared with your ' + usd(rent) + ' rent</strong>, the comfortable home costs ' + usd(c.costs.total - rent) +
        ' more a month. Try setting that difference aside for a few months before you buy.');
    }
    $('whatIf').innerHTML = lines.map(function (l) { return '<li>' + l + '</li>'; }).join('');

    var du = i.defaultsUsed, assumed = [];
    if (du.nonHousing) assumed.push('living expenses of ' + usd(i.nonHousing) + '/mo (50% of take-home)');
    if (du.savingsGoal) assumed.push('savings beyond your 401(k) of ' + usd(i.savingsGoal) + '/mo (10%)');
    if (du.buffer) assumed.push('a cushion of ' + usd(i.buffer) + '/mo (5%)');
    $('assumeNote').hidden = !assumed.length;
    $('assumeNote').innerHTML = assumed.length
      ? '<strong>Assumed:</strong> ' + assumed.join(', ') + '. ' +
        (du.nonHousing ? 'Enter your real monthly spending in the Spending tab for a number you can rely on.' : 'Change these in the Spending tab.')
      : '';

    $('notes').innerHTML = c.notes.map(function (n) { return '<li>' + n + '</li>'; }).join('');

    window.Charts.update({ i: i, r: r, b: b, c: c, rent: rent, calculate: A.calculate });

    var e = i.estimate.parts;
    $('assumptions').innerHTML = [
      i.takeHomeEstimated
        ? 'Take-home estimated (approximate): ' + usd(e.gross / 12) + ' gross − ' + usd(e.k401 / 12) + ' 401(k) − ' + usd(e.health / 12) + ' health − ' + usd(e.federal / 12) + ' federal − ' + usd((e.socialSecurity + e.medicare) / 12) + ' FICA − ' + usd(e.state / 12) + ' state/local, per month. Uses the standard deduction and ignores credits.'
        : 'Take-home pay entered by you.',
      'Location: ' + (i.county ? i.county + ' (property tax is the county average)' : i.state ? D.STATE_NAMES[i.state] + ' (state averages)' : 'US average') + '. Property tax ' + pct(i.taxRate * 100) + ' and insurance ' + pct(i.insRate * 100) + ' of price per year.',
      'Loan: ' + pct(i.rate * 100) + ' fixed, ' + i.years + ' years. PMI ' + (i.pmiTiers
        ? 'for a ' + i.score.replace('-', '–') + ' credit score, by down payment: 15–20% down ' + pct(i.pmiTiers[0][1] * 100) + ', 10–15% ' + pct(i.pmiTiers[1][1] * 100) + ', 5–10% ' + pct(i.pmiTiers[2][1] * 100) + ', under 5% ' + pct(i.pmiTiers[3][1] * 100) + ' of the loan per year (one insurer\'s published rates, not a quote). The interest rate does not change with credit score here; enter your own quoted rate in the Loan tab.'
        : pct(i.pmiRate * 100) + ' of the loan per year when down payment is under 20% (your rate).'),
      'Maintenance ' + pct(i.maintRate * 100) + ' of price per year (comfortable only).',
      'Default spending split for blank fields: living expenses 50%, savings beyond your 401(k) 10%, cushion 5% of take-home pay.',
      'Emergency reserve = ' + i.reserveMonths + ' months × essential spending (living expenses ' + usd(i.nonHousing) + ' + debts ' + usd(i.debts) + ' + housing at the comfortable price ' + usd(c.costs.total) + ' = ' + usd(i.nonHousing + i.debts + c.costs.total) + '/mo). Savings and cushion are left out because you\'d pause them in an emergency.',
      'Bank max uses ' + pct(i.frontDti * 100, 0) + ' housing and ' + pct(i.backDti * 100, 0) + ' total-debt ratios of gross income. Real approvals vary by loan type and credit.'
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
    var zip = $('zip').value.replace(/\D/g, ''), hint = $('zipHint');
    var st = keepState === true ? null : D.zipToState(zip);
    if (st) stateSel.value = st;
    if (zip.length === 5 && countyState === 'idle') loadCounties();
    var c = countyFor(zip);
    if (zip.length < 5) hint.textContent = 'A ZIP code sets your county\'s property tax rate.';
    else if (countyState === 'loading') hint.textContent = 'Looking up your county…';
    else if (c && c.state === stateSel.value) hint.textContent = 'Property tax: ' + c.name + ' average, ' + pct(c.rate) + ' of home value a year.';
    else if (c) hint.textContent = 'That ZIP is in ' + c.name + ', not the state selected. Using the state average.';
    else hint.textContent = 'County not found for that ZIP. Using the state average property tax.';
    render();
  }
  $('zip').addEventListener('input', function () { zipChanged(); });
  stateSel.addEventListener('change', function () { zipChanged(true); });

  // Suggested down payment: offered with a button, applied only when clicked, and undoable.
  var applied = null;     // { down, price } the user had before applying, or null
  var pendingDown = null; // the suggestion currently on offer
  var lastNote = '';
  $('suggestNote').addEventListener('click', function (e) {
    var act = e.target.getAttribute && e.target.getAttribute('data-act');
    if (!act) return;
    var down = $('down');
    if (act === 'apply' && pendingDown != null) {
      applied = { down: num('down') || 0, price: A.calculate(resolveInputs()).comfortable.price };
      down.value = withCommas(String(pendingDown));
    } else if (act === 'undo' && applied) {
      down.value = withCommas(String(applied.down));
      applied = null;
    }
    render();
  });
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

  // Input tabs (Basics / Spending / Loan / Cash & rules).
  var tabs = [].slice.call(document.querySelectorAll('.input-tabs [role="tab"]'));
  function selectTab(t, focus) {
    tabs.forEach(function (x) {
      var on = x === t;
      x.setAttribute('aria-selected', String(on));
      x.tabIndex = on ? 0 : -1;
      $(x.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) t.focus();
  }
  tabs.forEach(function (t, k) {
    t.addEventListener('click', function () { selectTab(t); });
    t.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) { e.preventDefault(); selectTab(tabs[(k + d + tabs.length) % tabs.length], true); }
    });
  });

  $('calc').addEventListener('input', render);
  $('calc').addEventListener('change', render);
  $('calc').addEventListener('submit', function (e) { e.preventDefault(); });

  // Partner branding from the URL, e.g. ?brand=Acme%20Home%20Advisors&accent=1f5fa8&bar=16202c
  // brand: shows the brand bar with that name. accent: the one brand colour (every shade is mixed from it).
  // bar: brand bar background. Colours must be 6-digit hex; anything else is ignored.
  function param(k) {
    var m = location.search.match(new RegExp('[?&]' + k + '=([^&]*)'));
    if (!m) return '';
    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { return ''; }
  }
  var brand = param('brand').trim().slice(0, 60), html = document.documentElement;
  if (brand) {
    $('brandName').textContent = brand;
    $('brandLogo').textContent = brand.charAt(0).toUpperCase();
    html.classList.add('has-brand');
  }
  [['accent', '--comfy'], ['bar', '--brandbar']].forEach(function (x) {
    var v = param(x[0]).replace(/^#/, '');
    if (/^[0-9a-f]{6}$/i.test(v)) html.style.setProperty(x[1], '#' + v);
  });

  // ?embed=1 hides the page header/footer for iframe use on partner sites (disclaimer stays).
  if (/[?&]embed=1\b/.test(location.search)) document.documentElement.classList.add('embed');

  render();
})();
