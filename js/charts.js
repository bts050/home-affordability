/*
 * Result cards: each card shows a chart or a table of the same numbers (Chart | Table toggle).
 * Plain SVG, no library, no network. app.js calls Charts.update(...) after every recalculation.
 *
 * Colors (palette C, Benny 12-12): loan costs in the brand accent (--comfy, so partner rebrands follow),
 * house costs (tax, insurance, HOA) in teal, upkeep in brown, totals in slate. No gold in any series:
 * gold means Limit only. Adjacent pairs pass the colorblind and normal-vision separation checks with the
 * default blue and a navy partner accent. Several are muted on purpose and sit below 3:1 on white,
 * so every chart has a legend or direct labels and a table view.
 */
(function (root) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var INK = '#1d2433', MUTED = '#5b6475', LIMIT = '#8a5a00';
  var SERIES = [
    { key: 'principalInterest', label: 'Principal & interest', color: 'var(--comfy)' },
    { key: 'propertyTax', label: 'Property tax', color: '#7cc0b4' },
    { key: 'insurance', label: 'Insurance', color: '#17766c' },
    { key: 'pmi', label: 'PMI', color: 'var(--comfy-pmi)' },
    { key: 'hoa', label: 'HOA', color: '#b9ddd6' },
    { key: 'maintenance', label: 'Maintenance', color: '#a07a48' }
  ];
  var fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function usd(n) { return fmt.format(Math.round(n || 0)); }
  function usdK(n) { return '$' + Math.round((n || 0) / 1000) + 'k'; }
  function short(n) { n = Math.abs(n); return n >= 10000 ? '$' + Math.round(n / 1000) + 'k' : n >= 1000 ? '$' + (n / 1000).toFixed(1) + 'k' : '$' + Math.round(n); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) { if (/^var\(/.test(attrs[k])) e.style.setProperty(k, attrs[k]); else e.setAttribute(k, attrs[k]); }
    if (parent) parent.appendChild(e);
    return e;
  }
  function svg(host, w, h, label) {
    var s = el('svg', { viewBox: '0 0 ' + w + ' ' + h, width: '100%', role: 'img', 'aria-label': label });
    host.appendChild(s);
    return s;
  }
  function text(s, x, y, str, attrs) {
    var t = el('text', Object.assign({ x: x, y: y, 'font-size': 12, fill: MUTED }, attrs || {}), s);
    t.textContent = str;
    return t;
  }
  function tip(node, str) { el('title', {}, node).textContent = str; }
  function legend(host, items) {
    var d = document.createElement('div');
    d.className = 'legend';
    d.innerHTML = items.map(function (it) { return '<span><i style="background:' + it.color + '"></i>' + esc(it.label) + '</span>'; }).join('');
    host.appendChild(d);
  }
  function width(host) { return Math.max(260, host.clientWidth || 420); }

  // What actually caps the comfortable price. Only that constraint gets the gold Limit mark.
  function comfyBind(d) {
    var lb = d.c.limitedBy || '';
    var kind = /cash/.test(lb) ? 'cash' : /lender/.test(lb) ? 'bank' : /minimum down/.test(lb) ? 'down' : 'budget';
    var unused = Math.max(0, d.c.budget - d.c.costs.total);
    return { kind: kind, unused: unused };
  }
  var BIND_TEXT = { cash: 'cash to close', bank: 'the lender limit', down: 'the 3% minimum down payment' };

  // ---------- Monthly cost: stacked bars, bank max vs comfortable, with each home's fixed limit ----------
  function costChart(host, d) {
    var b = d.b.costs, c = d.c.costs, bankMaint = d.b.price * d.i.maintRate / 12;
    var rows = [
      { label: 'Lender max', limit: b.total, parts: SERIES.map(function (s) { return { label: s.label, color: s.color, value: s.key === 'maintenance' ? bankMaint : b[s.key] }; }) },
      { label: 'Fits your budget', limit: c.total, budget: d.c.budget, parts: SERIES.map(function (s) { return { label: s.label, color: s.color, value: c[s.key] }; }) }
    ];
    rows.forEach(function (r) { r.total = r.parts.reduce(function (a, p) { return a + p.value; }, 0); });
    var used = SERIES.filter(function (s) { return rows.some(function (r) { return r.parts.some(function (p) { return p.label === s.label && p.value > 0; }); }); });
    var W = width(host), labelW = 104, rowH = 26, gap = 26, top = 18, H = top + rows.length * (rowH + gap) + (d.rent ? 6 : -10) + (comfyBind(d).kind !== 'budget' ? 10 : 0);
    var bind = comfyBind(d);
    // Budget doesn't bind: no Limit tick on comfortable; a grey budget tick shows the unused room instead.
    if (bind.kind !== 'budget') { rows[1].limit = bind.kind === 'bank' ? c.total - c.maintenance : null; rows[1].budgetTick = true; }
    var max = Math.max(rows[0].total, rows[1].total, rows[1].budgetTick ? d.c.budget : 0, d.rent || 0) || 1;
    var scale = (W - labelW - 78) / max;
    legend(host, used);
    var s = svg(host, W, H, 'Monthly cost: Lender max ' + usd(rows[0].total) + ', Fits your budget ' + usd(rows[1].total));
    rows.forEach(function (r, k) {
      var y = top + k * (rowH + gap), x = labelW;
      text(s, 0, y + rowH / 2 + 4, r.label, { fill: INK, 'font-weight': 600 });
      var shown = r.parts.filter(function (p) { return p.value > 0; });
      shown.forEach(function (p, idx) {
        var w = Math.max(0, p.value * scale - 2), last = idx === shown.length - 1;
        var g = el('g', {}, s);
        el('rect', { x: x, y: y, width: w, height: rowH, rx: last ? 4 : 0, fill: p.color }, g);
        if (last && w > 8) el('rect', { x: x, y: y, width: w - 4, height: rowH, fill: p.color }, g);
        tip(g, r.label + ' · ' + p.label + ': ' + usd(p.value) + '/mo');
        x += p.value * scale;
      });
      text(s, x + 6, y + rowH / 2 + 4, usd(r.total) + '/mo', { fill: INK });
      if (r.limit != null) {
        var lx = labelW + r.limit * scale - 1;
        el('line', { x1: lx, x2: lx, y1: y - 5, y2: y + rowH + 5, stroke: '#fff', 'stroke-width': 5 }, s);  // halo keeps the gold mark readable on any segment
        el('line', { x1: lx, x2: lx, y1: y - 5, y2: y + rowH + 5, stroke: LIMIT, 'stroke-width': 2 }, s);
        text(s, lx, y - 8, (r.budgetTick ? 'lender limit ' : 'limit ') + usd(r.limit), { 'text-anchor': 'middle', 'font-size': 10.5, fill: LIMIT, 'font-weight': 600 });
      }
      if (r.budgetTick) {
        var bx = labelW + r.budget * scale - 1;
        el('line', { x1: bx, x2: bx, y1: y - 5, y2: y + rowH + 5, stroke: '#9aa1ad', 'stroke-width': 2, 'stroke-dasharray': '3 2' }, s);
        text(s, Math.min(bx, W - 70), y + rowH + 16, 'budget ' + usd(r.budget) + (bind.unused >= 1 ? ' · ' + usd(bind.unused) + ' unused' : ''), { 'text-anchor': 'middle', 'font-size': 10.5, fill: MUTED });
      }
    });
    if (d.rent) {
      var rx = labelW + d.rent * scale;
      el('line', { x1: rx, x2: rx, y1: top - 2, y2: H - 12, stroke: INK, 'stroke-width': 1.5, 'stroke-dasharray': '3 3' }, s);
      text(s, rx + 4, H - 2, 'your rent ' + usd(d.rent), { 'font-size': 11 });
    }
  }

  // ---------- Waterfall (start total, steps down, end total) ----------
  function waterfall(host, steps, label, split) {
    // split: { at: index of the first step in the second group, left: 'title', right: 'title' }
    var W = width(host), H = split ? 206 : 190, T = split ? 34 : 18, B = 34, L = 4, n = steps.length;
    var bw = Math.min(56, (W - L * 2) / n - 10), gapX = ((W - L * 2) - bw * n) / (n - 1 || 1);
    var max = Math.max.apply(null, steps.map(function (st) { return Math.max(st.from, st.to); })) * 1.08 || 1;
    var y = function (v) { return T + (1 - v / max) * (H - T - B); };
    var s = svg(host, W, H, label);
    el('line', { x1: 0, x2: W, y1: y(0), y2: y(0), stroke: '#cfd4dc' }, s);
    steps.forEach(function (st, k) {
      var x = L + k * (bw + gapX), top = y(Math.max(st.from, st.to)), bot = y(Math.min(st.from, st.to));
      var r = el('rect', st.keep
        ? { x: x + 1, y: top + 1, width: bw - 2, height: Math.max(1, bot - top - 2), rx: 3, fill: '#e7f3f1', stroke: st.color, 'stroke-width': 2, 'stroke-dasharray': '5 3' }
        : { x: x, y: top, width: bw, height: Math.max(1, bot - top), rx: 3, fill: st.color }, s);
      tip(r, st.label + ': ' + usd(Math.abs(st.to - st.from)) + (st.unit != null ? st.unit : '/mo'));
      if (k < n - 1) {
        var level = st.total ? Math.max(st.from, st.to) : st.to;
        el('line', { x1: x + bw, x2: L + (k + 1) * (bw + gapX), y1: y(level), y2: y(level), stroke: '#9aa1ad', 'stroke-dasharray': '2 2' }, s);
      }
      text(s, x + bw / 2, top - 5, (st.limit ? 'limit ' : '') + (st.total ? '' : st.plus ? '+' : '−') + short(st.to - st.from), { 'text-anchor': 'middle', 'font-size': 11, fill: st.limit ? LIMIT : INK, 'font-weight': st.total ? 700 : 400 });
      st.short.split(' ').forEach(function (w, wi) { text(s, x + bw / 2, H - B + 14 + wi * 12, w, { 'text-anchor': 'middle', 'font-size': 10.5 }); });
    });
    if (split) {
      var sx = L + split.at * (bw + gapX) - gapX / 2;
      el('line', { x1: sx, x2: sx, y1: 2, y2: H - 4, stroke: '#9aa1ad', 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }, s);
      text(s, 0, 12, split.left, { 'font-size': 11, 'font-weight': 600, fill: INK });
      text(s, sx + 8, 12, split.right, { 'font-size': 11, 'font-weight': 600, fill: '#17766c' });
    }
  }

  function takeHomeChart(host, d) {
    var i = d.i, cur = i.takeHome;
    var steps = [{ label: 'Take-home pay', short: 'Take-home', from: 0, to: cur, color: '#334155', total: true }];
    [['Living expenses', 'Living', i.nonHousing], ['Debt payments', 'Debts', i.debts], ['Savings beyond 401(k)', 'Savings', i.savingsGoal], ['Cushion', 'Cushion', i.buffer]].forEach(function (x) {
      steps.push({ label: x[0], short: x[1], from: cur, to: cur - x[2], color: '#d5dbe3' }); cur -= x[2];
    });
    steps.push({ label: 'Housing budget', short: 'Housing budget', from: 0, to: Math.max(0, cur), color: 'var(--comfy)', total: true });
    waterfall(host, steps, 'Take-home ' + usd(i.takeHome) + ' a month leaves a housing budget of ' + usd(Math.max(0, cur)));
  }

  // Cash: what you pay to close (left), then what we suggest you keep (right, dashed: not a cost).
  function cashChart(host, d) {
    var down = d.i.down, have = d.i.cashSavings, cc = d.c.closingCosts, res = d.c.reserve, steps;
    var keepLabel = 'Reserve';
    if (have != null) {
      var after = have - down - cc;
      steps = [
        { label: d.i.saleCash ? 'Savings + home sale' : 'Your savings', short: d.i.saleCash ? 'Total cash' : 'Savings', from: 0, to: have, color: '#334155', total: true, unit: '' },
        { label: 'Down payment', short: 'Down', from: have, to: have - down, color: 'var(--comfy)', unit: '' },
        { label: 'Closing costs', short: 'Closing', from: have - down, to: after, color: 'var(--comfy-close)', unit: '' },
        { label: 'Left after closing', short: 'After closing', from: 0, to: Math.max(0, after), color: '#94a3b8', total: true, unit: '' },
        { label: 'Emergency reserve to keep (suggested)', short: keepLabel, from: Math.max(0, after), to: Math.max(0, after - res), color: '#17766c', keep: true, unit: '' },
        { label: 'Spare after the reserve', short: 'Spare', from: 0, to: Math.max(0, after - res), color: '#d5dbe3', total: true, unit: '', limit: comfyBind(d).kind === 'cash' }
      ];
      waterfall(host, steps, (d.i.saleCash ? 'Savings and home sale ' : 'Savings ') + usd(have) + ': ' + usd(after) + ' left after closing, ' + usd(res) + ' suggested reserve', { at: 4, left: 'Cash to close', right: 'Cash to keep' });
    } else {
      steps = [
        { label: 'Down payment', short: 'Down', from: 0, to: down, color: 'var(--comfy)', plus: true, unit: '' },
        { label: 'Closing costs', short: 'Closing', from: down, to: down + cc, color: 'var(--comfy-close)', plus: true, unit: '' },
        { label: 'Cash to close', short: 'To close', from: 0, to: down + cc, color: '#334155', total: true, unit: '' },
        { label: 'Emergency reserve to keep (suggested)', short: keepLabel, from: down + cc, to: down + cc + res, color: '#17766c', keep: true, plus: true, unit: '' },
        { label: 'Savings this needs', short: 'Savings needed', from: 0, to: down + cc + res, color: '#94a3b8', total: true, unit: '' }
      ];
      waterfall(host, steps, 'Cash to close ' + usd(down + cc) + ', plus a suggested ' + usd(res) + ' reserve', { at: 3, left: 'Cash to close', right: 'Cash to keep' });
    }
  }

  // ---------- Rates: bank max vs comfortable at each rate (dumbbell) ----------
  function rateRows(d) {
    var base = Math.round(d.i.rate * 1000) / 1000, rows = [];
    for (var k = -2; k <= 2; k++) {
      var r = Math.max(0, base + k * 0.01), rr = d.calculate(Object.assign({}, d.i, { rate: r }));
      rows.push({ rate: r, bank: rr.bankMax.price, comfy: rr.comfortable.price, now: k === 0 });
    }
    return rows;
  }
  function pctLabel(r) { return (r * 100).toFixed(1) + '%'; }
  function rateChart(host, d) {
    var rows = rateRows(d);
    var W = width(host), rowH = 26, L = 78, R = 46, T = 4, H = T + rows.length * rowH + 4;
    var max = Math.max.apply(null, rows.map(function (x) { return x.bank; })) * 1.05 || 1;
    var x = function (v) { return L + v / max * (W - L - R); };
    legend(host, [{ label: 'Fits your budget', color: 'var(--comfy)' }, { label: 'Lender max', color: '#8a93a3' }]);
    var s = svg(host, W, H, 'Fits your budget and Lender max at interest rates from ' + pctLabel(rows[0].rate) + ' to ' + pctLabel(rows[rows.length - 1].rate));
    rows.forEach(function (rw, k) {
      var yy = T + k * rowH + rowH / 2;
      if (rw.now) el('rect', { x: 0, y: yy - rowH / 2 + 1, width: W, height: rowH - 2, fill: '#f6f7f9', rx: 4 }, s);
      text(s, 0, yy + 4, pctLabel(rw.rate) + (rw.now ? ' today' : ''), { 'font-size': 11.5, fill: INK, 'font-weight': rw.now ? 700 : 400 });
      el('line', { x1: x(rw.comfy), x2: x(rw.bank), y1: yy, y2: yy, stroke: '#cfd4dc', 'stroke-width': 4, 'stroke-linecap': 'round' }, s);
      tip(el('circle', { cx: x(rw.comfy), cy: yy, r: 6, fill: 'var(--comfy)', stroke: '#fff', 'stroke-width': 2 }, s), 'Fits your budget at ' + pctLabel(rw.rate) + ': ' + usd(rw.comfy));
      tip(el('circle', { cx: x(rw.bank), cy: yy, r: 6, fill: '#8a93a3', stroke: '#fff', 'stroke-width': 2 }, s), 'Lender max at ' + pctLabel(rw.rate) + ': ' + usd(rw.bank));
      if (rw.now || k === 0 || k === rows.length - 1) {
        text(s, x(rw.comfy) - 9, yy + 4, usdK(rw.comfy), { 'text-anchor': 'end', 'font-size': 10.5, fill: INK });
        text(s, x(rw.bank) + 9, yy + 4, usdK(rw.bank), { 'font-size': 10.5, fill: INK });
      }
    });
  }

  // ---------- Table views ----------
  function table(host, head, rows, cap) {
    host.innerHTML = '<table class="card-table">' +
      (head ? '<thead><tr>' + head.map(function (c) { return '<th scope="col">' + c + '</th>'; }).join('') + '</tr></thead>' : '') + '<tbody>' +
      rows.map(function (r) { return '<tr' + (r.cls ? ' class="' + r.cls + '"' : '') + '><th scope="row">' + r[0] + '</th>' + r.slice(1).map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody></table>' + (cap ? '<p class="fine">' + cap + '</p>' : '');
  }
  function cls(r, c) { r.cls = c; return r; }
  var TAG_LIMIT = '<span class="tag limit" title="This number is capped. Adding costs lowers the price instead.">Limit</span> ';
  var tag = function (t, title) { return ' <span class="tag"' + (title ? ' title="' + title + '"' : '') + '>' + t + '</span>'; };

  function costTable(host, d) {
    var b = d.b.costs, c = d.c.costs, bm = d.b.price * d.i.maintRate / 12, bankReal = b.total + bm;
    var rows = [['Home price', usdK(d.b.price), usdK(d.c.price)], ['Loan', usd(b.loan), usd(c.loan)]].concat(
      SERIES.filter(function (s) { return s.key !== 'maintenance'; }).map(function (s) { return [s.label.replace('&', '&amp;'), usd(b[s.key]), usd(c[s.key])]; }));
    var bind = comfyBind(d);
    rows.push(cls(['Lender payment', TAG_LIMIT + usd(b.total), (bind.kind === 'bank' ? TAG_LIMIT : '') + usd(c.total - c.maintenance)], 'subtotal'));
    rows.push(['Maintenance', usd(bm) + tag('not counted', 'Lenders ignore maintenance. You still pay it.'), usd(c.maintenance)]);
    rows.push(cls(['Real cost with maintenance', usd(bankReal), (bind.kind === 'budget' ? TAG_LIMIT : '') + usd(c.total)], 'total'));
    if (bind.kind !== 'budget') {
      rows.push(['Your housing budget', '', usd(d.c.budget)]);
      rows.push(['Unused budget', '', usd(bind.unused) + tag('?', 'Your price is capped by ' + BIND_TEXT[bind.kind] + ', not by your monthly budget.')]);
    }
    if (d.rent) {
      var diff = function (x) { return (x >= d.rent ? '+' : '−') + usd(Math.abs(x - d.rent)); };
      rows.push(['vs your ' + usd(d.rent) + ' rent', diff(bankReal), diff(c.total)]);
    }
    table(host, ['', 'Lender max', 'Fits your budget'], rows, bind.kind !== 'budget'
      ? 'Your Fits your budget price is capped by ' + BIND_TEXT[bind.kind] + ', not by your monthly budget, so ' + usd(bind.unused) + ' a month of your housing budget goes unused.' +
        (bind.kind === 'cash' ? ' See Cash to close; a smaller down payment can free up cash.' : '')
      : 'The bank only limits the loan payment. Your own budget limits everything you spend on the house. Neither limit moves when you add costs like HOA, taxes or insurance; the price you can afford drops instead.');
  }
  function takeHomeTable(host, d) {
    var i = d.i, du = i.defaultsUsed, def = function (f) { return f ? tag('default') : ''; };
    table(host, null, [
      ['Take-home pay' + (i.takeHomeEstimated ? tag('estimated') : ''), usd(i.takeHome)],
      ['Living expenses' + def(du.nonHousing), '−' + usd(i.nonHousing)],
      ['Debt payments', '−' + usd(i.debts)],
      ['Savings beyond 401(k)' + def(du.savingsGoal), '−' + usd(i.savingsGoal)],
      ['Cushion' + def(du.buffer), '−' + usd(i.buffer)],
      cls(['Housing budget', usd(Math.max(0, d.c.budget))], 'total')
    ]);
  }
  function cashTable(host, d) {
    var down = d.i.down, have = d.i.cashSavings, cc = d.c.closingCosts, res = d.c.reserve, rows = [];
    var cashBinds = comfyBind(d).kind === 'cash';
    var ccLabel = 'Closing costs (' + Math.round(d.i.closingRate * 1000) / 10 + '%)';
    var keepRow = ['Emergency reserve, ' + d.i.reserveMonths + ' mo' + tag('suggested', 'Our safety-net suggestion, not a lender requirement: months of essential spending left in the bank. Change it under Loan & Cash.'), (have != null ? '−' : '') + usd(res)];
    rows.push(cls(['Cash to close', ''], 'group'));
    if (have != null) {
      if (d.i.saleCash) {
        rows.push(['Your savings', usd(d.i.savingsOnly || 0)]);
        rows.push(['Cash from home sale', '+' + usd(d.i.saleCash)]);
      } else rows.push(['Your savings', usd(have)]);
      rows.push(['Down payment', '−' + usd(down)]);
      rows.push([ccLabel, '−' + usd(cc)]);
      rows.push(cls(['Left after closing', usd(have - down - cc)], 'subtotal'));
      rows.push(cls(['Cash to keep (suggested, optional)', ''], 'group keep'));
      rows.push(keepRow);
      rows.push(cls(['Spare after the reserve', (cashBinds ? TAG_LIMIT : '') + usd(Math.abs(have - down - cc - res) < 1 ? 0 : have - down - cc - res)], 'total'));
    } else {
      rows.push(['Down payment', usd(down)]);
      rows.push([ccLabel, usd(cc)]);
      rows.push(cls(['Cash to close', usd(down + cc)], 'subtotal'));
      rows.push(cls(['Cash to keep (suggested, optional)', ''], 'group keep'));
      rows.push(keepRow);
      rows.push(cls(['Savings this needs', usd(down + cc + res)], 'total'));
    }
    table(host, null, rows, have == null ? 'Enter your total savings to check that this fits.'
      : cashBinds ? 'Your savings cover closing, and what\'s left only just covers the suggested reserve. That is what caps Fits your budget.' : '');
  }
  function rateTable(host, d) {
    table(host, ['Rate', 'Fits your budget', 'Lender max', 'Gap'], rateRows(d).map(function (rw) {
      var r = [pctLabel(rw.rate) + (rw.now ? ' (today)' : ''), usdK(rw.comfy), usdK(rw.bank), usdK(rw.bank - rw.comfy)];
      return rw.now ? cls(r, 'subtotal') : r;
    }));
  }

  var VIEWS = {
    cost: { chart: costChart, table: costTable },
    budget: { chart: takeHomeChart, table: takeHomeTable },
    cash: { chart: cashChart, table: cashTable },
    rate: { chart: rateChart, table: rateTable }
  };

  var last = null;
  function renderCard(card) {
    if (!last) return;
    var host = card.querySelector('.card-body');
    host.innerHTML = '';
    VIEWS[card.dataset.card][card.dataset.view || 'chart'](host, last);
    if (last.placeholder) blankNumbers(host);
  }
  // Empty-state preview: keep the shapes, drop every number so nothing reads as an answer.
  var MONEY = /[−-]?\$[\d,.]+k?(\/mo)?/g;
  function blankNumbers(host) {
    [].forEach.call(host.querySelectorAll('svg text, svg title'), function (t) { if (/\$/.test(t.textContent)) t.remove(); });
    [].forEach.call(host.querySelectorAll('svg[aria-label]'), function (s) { s.setAttribute('aria-label', 'Example chart. Enter your income to see your numbers.'); });
    var w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) { if (MONEY.test(n.nodeValue)) { MONEY.lastIndex = 0; n.nodeValue = n.nodeValue.replace(MONEY, '—'); } MONEY.lastIndex = 0; }
  }
  // One breakdown shows at a time (tabs above the grid); only the visible one is drawn, at its real width.
  function activeCards() {
    var g = document.querySelector('.grid[data-tab]');
    return g ? g.querySelectorAll('[data-card="' + g.dataset.tab + '"]') : document.querySelectorAll('[data-card]');
  }
  function renderAll() { [].forEach.call(activeCards(), renderCard); }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-card-tab]');
    if (!t) return;
    var g = document.querySelector('.grid[data-tab]');
    g.dataset.tab = t.dataset.cardTab;
    document.querySelectorAll('[data-card-tab]').forEach(function (x) { x.setAttribute('aria-selected', String(x === t)); });
    renderAll();
  });

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-view-btn]');
    if (!btn) return;
    // One toggle switches all four cards together.
    var v = btn.dataset.viewBtn;
    document.querySelectorAll('[data-card]').forEach(function (card) { card.dataset.view = v; });
    document.querySelectorAll('.grid[data-view]').forEach(function (g) { g.dataset.view = v; });
    document.querySelectorAll('[data-view-btn]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.viewBtn === v)); });
    renderAll();
  });
  var resizeTimer;
  root.addEventListener && root.addEventListener('resize', function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(renderAll, 120); });

  root.Charts = { update: function (d) { last = d; renderAll(); } };
})(this);
