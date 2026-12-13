/* Simple and compound interest explorer: seven tabs (simple vs compound year by year, how often, percent
   change, check my answer, the long run, doubling time, which offer is better). Every result shows its
   steps; the arithmetic lives in interest-math.js (checked by window.__interestSelfTest()). Rates are typed
   as percents and shown beside their decimal. Nothing is sent anywhere. */
(function () {
  'use strict';
  const { Controls, fmt, readout, h } = window.Explorer;
  const svgEl = window.Explorer.svgEl, niceStep = window.Explorer.niceStep;
  const M = window.InterestMath;
  const fig = document.getElementById('fig');
  const panel = document.getElementById('panel');

  /* ---------- the formula letters: the ONE place to change them to match a textbook ---------- */
  const L = { P: 'P', r: 'r', t: 't', n: 'n', A: 'A', I: 'I' };
  const WORDS = {
    P: ['Starting amount', 'the money put in at the start (also called the principal)'],
    r: ['Rate', 'the percent per year, written as a decimal: 4% = 4 ÷ 100 = 0.04 (not 0.4)'],
    t: ['Time', 'in years; months ÷ 12 gives years (9 months = 9 ÷ 12 = 0.75 years)'],
    n: ['Times compounded per year', '1 = yearly, 2 = twice a year, 4 = quarterly, 12 = monthly, 365 = daily'],
    A: ['Total balance', 'what there is at the end: the starting amount plus all the interest'],
    I: ['Interest', 'only the money earned, without the starting amount'],
  };
  const v = (k) => `<i>${L[k]}</i>`;
  const named = (k) => `${WORDS[k][0]} (${v(k)})`;

  const C = new Controls(panel, {
    mode: 'sc', P: 100, r: 4, t: 4, tu: 'y', n: '1', cont: false,
    pc: 'change', pcu: '$', o: 17.5, nw: 14, p: 25, dir: 'down', off: 25, tax: 5, me: 9.6, ac: 9.8,
    sc: 'lin', wP: 1000, wt: 2, ar: 6, ak: 's', br: 5.8, bk: '1',
    src: 'sc', q: 0, ti: false, zoom: true,
  }, render);
  const S = C.state;

  /* ---------- small formatting helpers ---------- */
  const m2 = M.num2, $ = M.money;
  const amt = (x) => (Number.isInteger(x) ? x.toLocaleString('en-US') : m2(x));   // 100 or 1,234.56
  const pct1 = (x) => fmt(x * 100, 1) + '%';
  const pctAll = (x) => fmt(x * 100, 4) + '%';
  const years = () => (S.tu === 'm' ? S.t / 12 : S.t);
  const rd = () => S.r / 100;
  const nOf = (n) => (n === 'c' ? 'continuous' : `${L.n} = ${n}`);
  const yrs = (t) => `${fmt(t, 4)} year${t === 1 ? '' : 's'}`;
  const tag = (kind) => `<span class="kind ${kind === 'I' ? 'ki' : 'ka'}">${kind === 'I' ? 'INTEREST' : 'TOTAL BALANCE'}</span>`;
  const tiLine = (s) => (S.ti ? `<div class="ti">TI-84: <code>${s}</code></div>` : '');
  const isMoneyPc = () => S.pcu === '$';
  const pv = (x) => (isMoneyPc() ? $(x) : fmt(x, 4));          // a value on the percent-change tab
  const pvBare = (x) => (isMoneyPc() ? m2(x) : fmt(x, 4));

  /* the per-year multiplier, written the way a student writes it */
  function factorText(r, n, dt) {
    const rs = M.dec(r);
    if (n === 'c') return `e<sup>${rs} × ${fmt(dt, 4)}</sup>`;
    if (n === '1') return dt === 1 ? M.dec(1 + r) : `${M.dec(1 + r)}<sup>${fmt(dt, 4)}</sup>`;
    const per = r / Number(n), perS = M.dec(per, 12);
    const base = perS.length <= 8 ? M.dec(1 + per, 12) : `(1 + ${rs}/${n})`;
    return `${base}<sup>${fmt(Number(n) * dt, 4)}</sup>`;
  }
  function compoundFormula(n) {
    if (n === 'c') return `${v('A')} = ${v('P')} · e<sup>${v('r')}${v('t')}</sup>`;
    if (n === '1') return `${v('A')} = ${v('P')}(1 + ${v('r')})<sup>${v('t')}</sup>`;
    return `${v('A')} = ${v('P')}(1 + ${v('r')}/${v('n')})<sup>${v('n')}${v('t')}</sup>`;
  }
  function compoundFilled(P, r, t, n) {
    const rs = M.dec(r), ts = fmt(t, 4);
    if (n === 'c') return `${amt(P)} × e<sup>${rs} × ${ts}</sup>`;
    if (n === '1') return `${amt(P)} × ${M.dec(1 + r)}<sup>${ts}</sup>`;
    return `${amt(P)} × (1 + ${rs}/${n})<sup>${n} × ${ts}</sup>`;
  }

  /* SVG width in user units: narrower on a phone so the text stays readable when the picture scales down */
  const svgW = () => (fig.clientWidth && fig.clientWidth < 520 ? 400 : 560);

  /* ---------- controls ---------- */
  let seq = 0;
  /* a number box beside a slider (or a box alone); the box accepts any value the slider cannot reach */
  function numCtl(key, o, parent) {
    const id = 'ic' + (++seq);
    const wrap = h('div', { class: 'ctl' }, parent);
    const row = h('div', { class: 'row' }, wrap);
    h('label', { for: id }, row).innerHTML = o.label;
    const box = h('input', { type: 'number', id, class: 'numbox', step: 'any', inputmode: 'decimal' }, row);
    if (o.min !== undefined) box.min = o.min;
    let rng = null;
    if (o.max !== undefined) {
      rng = h('input', { type: 'range', min: o.min, max: o.max, step: o.step, 'aria-label': o.plain || o.label.replace(/<[^>]+>/g, '') }, wrap);
      rng.addEventListener('input', () => { S[key] = parseFloat(rng.value); box.value = S[key]; C.changed(); });
    }
    const note = h('div', { class: 'small cnote' }, wrap);
    box.addEventListener('input', () => {
      const x = parseFloat(box.value);
      if (!isFinite(x) || (o.min !== undefined && x < o.min)) return;
      S[key] = x; if (rng) rng.value = x; C.changed();
    });
    const api = {
      wrap, box, rng, note,
      sync() { if (document.activeElement !== box) box.value = S[key]; if (rng) rng.value = S[key]; },
      setRange(min, max, step) { if (rng) { rng.min = min; rng.max = max; rng.step = step; } api.sync(); },
    };
    C.inputs[key] = api;
    api.sync();
    return api;
  }
  function selectCtl(key, label, options, parent) { return C.select(key, { label, options }, parent); }

  /* money group: P, r, t, n (shared by tabs 1, 2, 4, 5, 6) */
  const gMoney = C.block('grp');
  const cP = numCtl('P', { label: `${named('P')}`, min: 0, max: 10000, step: 10, plain: 'Starting amount slider' }, gMoney);
  const cR = numCtl('r', { label: `Rate per year (${v('r')}), %`, min: 0, max: 25, step: 0.1, plain: 'Rate slider' }, gMoney);
  const gTime = C.block('grp', gMoney);
  const cT = numCtl('t', { label: `${named('t')}`, min: 0, max: 50, step: 0.25, plain: 'Time slider' }, gTime);
  const tu = selectCtl('tu', 'Time is in', [['y', 'years'], ['m', 'months (÷ 12 for years)']], gTime);
  tu.input.addEventListener('change', () => {
    // keep the same length of time when the unit changes
    S.t = S.tu === 'm' ? Math.round(S.t * 12 * 1000) / 1000 : Math.round(S.t / 12 * 10000) / 10000;
    setTimeRange(); C.changed();
  });
  function setTimeRange() { if (S.tu === 'm') cT.setRange(0, 600, 1); else cT.setRange(0, 50, 0.25); }
  setTimeRange();
  const cN = selectCtl('n', `Compounding (${v('n')} = times per year)`, M.FREQ.map(([k, name, how]) => [k, k === 'c' ? `continuously (every instant)` : `${name}, ${L.n} = ${k} (${how})`]), gMoney);
  const cCont = C.checkbox('cont', { label: 'Also show continuous compounding' }, gMoney);

  /* percent-change group */
  const gChange = C.block('grp');
  selectCtl('pc', 'What to find', [
    ['change', 'Percent change from OLD and NEW'], ['new', 'NEW from OLD and a percent'], ['old', 'OLD from NEW and a percent'],
    ['chain', 'A discount, then tax (chained)'], ['error', 'Percent error'],
  ], gChange);
  const presetBox = C.block('presets', gChange);
  h('span', { class: 'small' }, presetBox, 'Examples:');
  const PRESETS = [
    ['Sale price', { pc: 'change', pcu: '$', o: 17.5, nw: 14 }],
    ['Sales tax', { pc: 'new', pcu: '$', o: 40, p: 8, dir: 'up' }],
    ['Interest earned', { pc: 'change', pcu: '$', o: 100, nw: 104 }],
    ['Test score', { pc: 'change', pcu: 'n', o: 72, nw: 90 }],
    ['Price drop', { pc: 'change', pcu: 'n', o: 55, nw: 24 }],
    ['Free throws', { pc: 'new', pcu: 'n', o: 244, p: 77, dir: 'of' }],
    ['Discount + tax', { pc: 'chain', pcu: '$', o: 85, off: 25, tax: 5 }],
    ['Percent error', { pc: 'error', pcu: 'n', me: 9.6, ac: 9.8 }],
    ['Original price', { pc: 'old', pcu: '$', nw: 63, p: 30, dir: 'down' }],
  ];
  for (const [name, set] of PRESETS) {
    C.button(name, () => { Object.assign(S, set); for (const k in set) if (C.inputs[k]) C.inputs[k].sync(); C.changed(); }, presetBox);
  }
  const cO = numCtl('o', { label: 'OLD (starting) value' }, gChange);
  const cNw = numCtl('nw', { label: 'NEW value' }, gChange);
  const cDir = selectCtl('dir', 'The percent is', [['up', 'an increase (× (1 + p))'], ['down', 'a decrease (× (1 − p))'], ['of', 'a part: “p of OLD” (× p)']], gChange);
  const cPct = numCtl('p', { label: 'Percent p, %', min: 0 }, gChange);
  const cOff = numCtl('off', { label: 'Discount, % off', min: 0 }, gChange);
  const cTax = numCtl('tax', { label: 'Sales tax, %', min: 0 }, gChange);
  const cMe = numCtl('me', { label: 'Measured value' }, gChange);
  const cAc = numCtl('ac', { label: 'Actual (true) value' }, gChange);
  selectCtl('pcu', 'The values are', [['$', 'money (to the cent)'], ['n', 'plain numbers']], gChange);

  /* which-is-better group */
  const gWhich = C.block('grp');
  numCtl('wP', { label: `${named('P')}`, min: 0, max: 10000, step: 50, plain: 'Starting amount slider' }, gWhich);
  numCtl('wt', { label: `${named('t')}, years`, min: 0, max: 30, step: 0.25, plain: 'Time slider' }, gWhich);
  const KIND = [['s', 'simple interest']].concat(M.FREQ.map(([k, name]) => [k, `compounded ${name}`]));
  const offerBox = (lbl, rk, kk) => {
    const b = C.block('offer', gWhich);
    h('p', { class: 'offerh' }, b, lbl);
    const rc = numCtl(rk, { label: 'Rate, %', min: 0, max: 15, step: 0.1, plain: `${lbl} rate slider` }, b);
    selectCtl(kk, 'Kind', KIND, b);
    return rc;
  };
  const cAr = offerBox('Offer A', 'ar', 'ak');
  const cBr = offerBox('Offer B', 'br', 'bk');

  /* long-run group */
  const gLong = C.block('grp');
  selectCtl('sc', 'Vertical scale', [['lin', 'linear (equal steps)'], ['log', 'log (equal steps of ×10)']], gLong);

  /* check-my-answer group */
  const gCheck = C.block('grp');
  const SRC = [['sc', 'Simple vs compound'], ['often', 'How often?'], ['change', 'Percent change'], ['long', 'The long run'], ['double', 'Doubling time'], ['which', 'Which is better?']];
  selectCtl('src', 'Questions from the tab', SRC, gCheck);
  const qWrap = h('div', { class: 'ctl' }, gCheck);
  h('label', { for: 'qsel' }, qWrap, 'Question');
  const qSel = h('select', { id: 'qsel' }, qWrap);
  qSel.addEventListener('change', () => { S.q = Number(qSel.value); lastCheck = null; C.changed(); });
  const ckQ = h('p', { class: 'bigq', 'aria-live': 'polite' }, gCheck);
  const aWrap = h('div', { class: 'ctl' }, gCheck);
  h('label', { for: 'ans' }, aWrap, 'Your answer');
  const ans = h('input', { id: 'ans', type: 'text', inputmode: 'decimal', autocomplete: 'off', class: 'tin', placeholder: 'e.g. 112.49' }, aWrap);
  const checkBtns = C.buttons(gCheck);
  C.button('Check', () => doCheck(), checkBtns, 'primary');
  C.button('Show the steps', () => { lastCheck = { shown: true }; renderCheck(); }, checkBtns);
  ans.addEventListener('keydown', (e) => { if (e.key === 'Enter') doCheck(); });
  const status = h('p', { class: 'status', 'aria-live': 'polite' }, gCheck);

  const cTi = C.checkbox('ti', { label: 'Show TI-84 keystrokes' });
  C.copyLink(C.buttons());

  /* ---------- figures ---------- */
  const F = {};
  for (const id of ['sc', 'often', 'change', 'check', 'long', 'double', 'which']) F[id] = h('div', { class: 'figure' }, fig);

  // 1. simple vs compound
  const scEq = h('div', { class: 'eq small-eq formulas' }, F.sc);
  const scSum = h('div', { class: 'sumcards' }, F.sc);
  const stepBar = h('div', { class: 'buttons' }, F.sc);
  const bNext = C.button('Next year', () => { shown = Math.min(shown + 1, scRows.length); renderSC(); announce(); }, stepBar, 'primary');
  C.button('Show all', () => { shown = scRows.length; renderSC(); }, stepBar);
  C.button('Start over', () => { shown = 0; renderSC(); announce(); }, stepBar);
  const stepSay = h('span', { class: 'small', 'aria-live': 'polite' }, stepBar);
  const scTable = h('table', { class: 'engtable inttable' }, h('div', { class: 'tscroll' }, F.sc));
  h('p', { class: 'cap' }, F.sc, 'Each bar is the compound balance at the end of that year, split into its three parts.');
  const scSvg = svgEl('svg', { viewBox: '0 0 560 270', class: 'plot', role: 'img' }, F.sc);
  const zoomLab = h('label', { class: 'check' }, F.sc); const zoomBox = h('input', { type: 'checkbox' }, zoomLab); h('span', null, zoomLab, 'Zoom in on the interest (the axis starts near the starting amount instead of at 0)');
  zoomBox.addEventListener('change', () => { S.zoom = zoomBox.checked; C.changed(); });
  h('div', { class: 'legend' }, F.sc).innerHTML = `<span><span class="swatch sw bg1"></span>starting amount ${v('P')}</span><span><span class="swatch sw bg3"></span>simple interest (the same every year)</span><span><span class="swatch sw bg2"></span>interest on interest (compound only)</span>`;
  let shown = Infinity, scRows = [];
  function announce() { stepSay.textContent = shown === 0 ? 'Back to the start.' : `Year ${fmt(scRows[shown - 1].t, 4)} filled in.`; }

  // 2. how often
  const ofEq = h('div', { class: 'eq small-eq' }, F.often);
  h('p', { class: 'cap' }, F.often, 'Bar length = the interest earned (the balance minus the starting amount). The number on the right is the TOTAL BALANCE.');
  const ofBars = h('div', { class: 'hbars' }, F.often);
  h('p', { class: 'cap' }, F.often, 'The extra each step adds over the bar before it, drawn on its own larger scale: it shrinks fast.');
  const ofExtra = h('div', { class: 'hbars' }, F.often);
  const ofCalc = h('ul', { class: 'calcs' }, F.often);

  // 3. percent change
  const pcEq = h('div', { class: 'eq small-eq' }, F.change);
  const pcSvg = svgEl('svg', { viewBox: '0 0 560 200', class: 'plot', role: 'img' }, F.change);
  const pcOut = h('div', { class: 'steps-box' }, F.change);

  // 4. check my answer
  const ckSet = h('p', { class: 'small' }, F.check);
  const ckSteps = h('div', { class: 'steps-box' }, F.check);
  let lastCheck = null;

  // 5. long run
  const lrSvg = svgEl('svg', { viewBox: '0 0 560 320', class: 'plot', role: 'img' }, F.long);
  h('div', { class: 'legend' }, F.long).innerHTML = '<span><span class="swatch bg3"></span>simple interest: a straight line</span><span><span class="swatch bg2"></span>compound interest: curves up</span>';
  const lrNote = h('div', { class: 'steps-box' }, F.long);
  const lrTable = h('table', { class: 'engtable' }, h('div', { class: 'tscroll' }, F.long));

  // 6. doubling
  const dbEq = h('div', { class: 'eq small-eq' }, F.double);
  const dbTable = h('table', { class: 'engtable' }, h('div', { class: 'tscroll' }, F.double));
  h('p', { class: 'cap' }, F.double, 'The Rule of 72 at other rates (same compounding):');
  const dbRule = h('table', { class: 'engtable' }, h('div', { class: 'tscroll' }, F.double));

  // 7. which is better
  const wbOut = h('div', { class: 'steps-box' }, F.which);
  const wbSvg = svgEl('svg', { viewBox: '0 0 560 300', class: 'plot', role: 'img' }, F.which);
  const wbLeg = h('div', { class: 'legend' }, F.which);

  /* letters, defined once */
  const dl = document.getElementById('letters');
  if (dl) for (const k of ['P', 'r', 't', 'n', 'A', 'I']) { h('dt', null, dl).innerHTML = `${v(k)}: ${WORDS[k][0]}`; h('dd', null, dl, WORDS[k][1]); }

  /* mode buttons */
  const modeBtns = [...document.querySelectorAll('#modes button')];
  for (const b of modeBtns) b.addEventListener('click', () => C.set('mode', b.dataset.mode));

  /* ---------- tab 1: simple vs compound ---------- */
  function timeNote() {
    const t = years();
    if (S.tu === 'm') return `${L.t} = ${fmt(S.t, 4)} months = ${fmt(S.t, 4)} ÷ 12 = <b>${fmt(t, 6)} years</b>`;
    return `${L.t} = ${yrs(t)}${t > 0 && !Number.isInteger(t) ? ` = ${fmt(t * 12, 4)} months` : ''}`;
  }
  function rateNote() {
    const warn = S.r > 0 && S.r < 1 ? ' Careful: this is less than 1 percent. Did you mean ' + fmt(S.r * 100, 4) + '%?' : '';
    return `${L.r} = ${fmt(S.r, 4)}% = ${fmt(S.r, 4)} ÷ 100 = <b>${M.dec(rd())}</b>${S.r === 4 ? ' (not 0.4)' : ''}.${warn}`;
  }

  function renderSC() {
    const P = S.P, r = rd(), t = years(), n = S.n;
    scRows = M.schedule(P, r, t, n);
    if (shown > scRows.length) shown = scRows.length;
    const sI = M.simpleI(P, r, t), sA = P + sI, cA = M.compoundA(P, r, t, n);
    scEq.innerHTML = `Simple: ${v('I')} = ${v('P')}${v('r')}${v('t')} = ${amt(P)} × ${M.dec(r)} × ${fmt(t, 6)} = ${m2(sI)}<br>`
      + `${v('A')} = ${v('P')} + ${v('I')} = ${amt(P)} + ${m2(sI)} = ${m2(sA)}<br>`
      + `Compound (${M.freqName(n)}): ${compoundFormula(n)} = ${compoundFilled(P, r, t, n)} = ${m2(cA)}`
      + tiLine(M.tiSimpleI(P, r, t)) + tiLine(M.tiCompound(P, r, t, n));
    scSum.innerHTML = `<div class="sumcard"><h3>Simple interest</h3><p>${tag('I')} ${$(sI)}</p><p>${tag('A')} ${$(sA)}</p></div>`
      + `<div class="sumcard"><h3>Compound, ${M.freqName(n)}</h3><p>${tag('I')} ${$(cA - P)} <span class="small">(${v('A')} − ${v('P')})</span></p><p>${tag('A')} ${$(cA)}</p></div>`
      + `<div class="sumcard extra"><h3>Interest on interest</h3><p>${$(cA - sA)}</p><p class="small">compound balance − simple balance</p></div>`;
    // table
    const fac = n === '1' ? `× ${M.dec(1 + r)} each year (1 + ${M.dec(r)})` : n === 'c' ? `× e<sup>${M.dec(r)}</sup> each year` : `× (1 + ${M.dec(r)}/${n}), ${n} times a year`;
    const head = `<caption class="small">Year by year. Simple adds ${amt(P)} × ${M.dec(r)} = ${m2(P * r)} a year. Compound multiplies ${fac}.</caption>`
      + `<thead><tr><th>Year</th><th>Simple: balance</th><th>Compound: balance</th></tr></thead>`;
    const body = [`<tr><td>0</td><td>start: <b>${m2(P)}</b></td><td>start: <b>${m2(P)}</b></td></tr>`];
    scRows.slice(0, shown).forEach((row) => {
      const yl = Number.isInteger(row.t) ? String(row.t) : `${fmt(row.t, 4)}${S.tu === 'm' ? ` <span class="small">(${fmt(row.t * 12, 4)} mo)</span>` : ''}`;
      const part = row.dt < 1 - 1e-9 ? 'part-year' : 'this year';
      body.push(`<tr><td>${yl}</td>`
        + `<td><span class="calc">${m2(row.sOld)} + ${m2(row.sAdd)} = <b>${m2(row.sNew)}</b></span><span class="sub">${v('I')} = ${amt(P)} × ${M.dec(r)} × ${fmt(row.t, 6)} = ${m2(row.sI)}</span></td>`
        + `<td><span class="calc">${m2(row.cOld)} × ${factorText(r, n, row.dt)} = <b>${m2(row.cNew)}</b></span><span class="sub">${part}'s interest ${m2(row.cAdd)} · interest on interest so far <span class="c2t">${m2(row.extra)}</span>${row.extra < -0.004 ? ' (below zero: before a full compounding period has passed, compound pays a little less than simple)' : ''}</span></td></tr>`);
    });
    if (shown < scRows.length) body.push(`<tr class="todo"><td colspan="3">${scRows.length - shown} more row${scRows.length - shown === 1 ? '' : 's'}: press Next year</td></tr>`);
    scTable.innerHTML = head + `<tbody>${body.join('')}</tbody>`;
    bNext.disabled = shown >= scRows.length;
    zoomBox.checked = !!S.zoom;
    drawStack(P, r, n);
  }

  function drawStack(P, r, n) {
    const svg = scSvg, W = svgW(), H = W < 560 ? 300 : 270, l = 58, rgt = 10, top = 14, bot = 30;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.replaceChildren();
    svgEl('rect', { x: 0, y: 0, width: W, height: H, class: 'frame' }, svg);
    const all = [{ t: 0, P, s: 0, x: 0 }].concat(scRows.map((row) => ({ t: row.t, P, s: row.sI, x: row.extra })));
    const top0 = Math.max(P, ...all.map((b) => b.P + b.s + Math.max(0, b.x)));
    let ymin = 0, ymax = top0 * 1.08 || 1;
    if (S.zoom && top0 > P) { const st0 = niceStep(top0 - P, 4); ymin = Math.max(0, Math.floor((P - st0 * 0.5) / st0) * st0); ymax = top0 + (top0 - ymin) * 0.1; }
    const st = niceStep(ymax - ymin, 5), sy = (y) => H - bot - ((Math.max(y, ymin) - ymin) / (ymax - ymin)) * (H - top - bot);
    for (let y = ymin; y <= ymax + 1e-9; y += st) {
      svgEl('line', { x1: l, x2: W - rgt, y1: sy(y), y2: sy(y), class: 'gridline' }, svg);
      const tx = svgEl('text', { x: l - 6, y: sy(y) + 4, class: 'tick', 'text-anchor': 'end' }, svg); tx.textContent = Number(y.toPrecision(10)).toLocaleString('en-US');
    }
    const cnt = all.length, slot = (W - l - rgt) / cnt, bw = Math.max(2, Math.min(46, slot * 0.7));
    const every = Math.ceil(cnt / 12);
    all.forEach((b, i) => {
      const x = l + slot * i + (slot - bw) / 2, vis = i <= shown;
      const g = svgEl('g', { class: vis ? '' : 'faintbar' }, svg);
      const seg = (y0, y1, cls) => { if (y1 - y0 > 1e-9) svgEl('rect', { x, y: sy(y1), width: bw, height: Math.max(0.5, sy(y0) - sy(y1)), class: cls }, g); };
      seg(0, b.P, 'segP'); seg(b.P, b.P + b.s + Math.min(0, b.x), 'segS'); seg(b.P + b.s, b.P + b.s + Math.max(0, b.x), 'segX');
      if (i % every === 0 || i === cnt - 1) { const tx = svgEl('text', { x: x + bw / 2, y: H - bot + 16, class: 'tick', 'text-anchor': 'middle' }, svg); tx.textContent = fmt(b.t, 2); }
      if (vis && cnt <= 7) { const tx = svgEl('text', { x: x + bw / 2, y: sy(b.P + b.s + b.x) - 5, class: 'label small-lab', 'text-anchor': 'middle' }, svg); tx.textContent = m2(b.P + b.s + b.x); }
    });
    const xl = svgEl('text', { x: W - rgt, y: H - 4, class: 'tick', 'text-anchor': 'end' }, svg); xl.textContent = 'year';
    svg.setAttribute('aria-label', `Stacked bars of the compound balance by year. Final balance ${$(all[cnt - 1].P + all[cnt - 1].s + all[cnt - 1].x)}: starting amount ${$(P)}, simple interest ${$(all[cnt - 1].s)}, interest on interest ${$(all[cnt - 1].x)}.`);
  }

  /* ---------- tab 2: how often ---------- */
  const tiny = (x) => (Math.abs(x) < 0.005 ? `$${fmt(x, 4)} (less than a cent)` : $(x));
  function renderOften() {
    const P = S.P, r = rd(), t = years(), rows = M.howOften(P, r, t, S.cont);
    ofEq.innerHTML = `${compoundFormula('n')}, with ${v('P')} = ${amt(P)}, ${v('r')} = ${M.dec(r)}, ${v('t')} = ${fmt(t, 6)}${S.cont ? `; continuous: ${compoundFormula('c')}` : ''}`;
    const maxI = Math.max(...rows.map((x) => x.I)) || 1;
    const extras = rows.filter((x) => x.extra !== null).map((x) => x.extra), maxX = Math.max(...extras, 0) || 1;
    ofBars.replaceChildren(); ofExtra.replaceChildren(); ofCalc.replaceChildren();
    rows.forEach((x, i) => {
      const name = x.n === 'c' ? 'continuous' : `${M.freqName(x.n)} (${L.n} = ${x.n})`;
      const row = h('div', { class: 'hrow' }, ofBars);
      h('div', { class: 'hlab' }, row, name);
      h('div', { class: 'htrack' }, row).appendChild(h('div', { class: 'hfill f-' + (i % 2 ? 'b' : 'a'), style: `width:${Math.max(0.5, 100 * x.I / maxI)}%` }));
      h('div', { class: 'hval' }, row).innerHTML = `<b>${$(x.A)}</b>${x.extra === null ? '<span class="small">the yearly baseline</span>' : `<span class="small">+ ${tiny(x.extra)} over the bar before</span>`}`;
      if (x.extra !== null) {
        const er = h('div', { class: 'hrow' }, ofExtra);
        h('div', { class: 'hlab' }, er, `${rows[i - 1].n === 'c' ? 'continuous' : M.freqName(rows[i - 1].n)} → ${x.n === 'c' ? 'continuous' : M.freqName(x.n)}`);
        h('div', { class: 'htrack' }, er).appendChild(h('div', { class: 'hfill f-x', style: `width:${Math.max(0.5, 100 * x.extra / maxX)}%` }));
        h('div', { class: 'hval' }, er).innerHTML = `<b>+ ${tiny(x.extra)}</b>`;
      }
      h('li', null, ofCalc).innerHTML = `${name}: ${compoundFilled(P, r, t, x.n)} = <b>${m2(x.A)}</b> ${tag('A')}; interest ${m2(x.I)}` + tiLine(M.tiCompound(P, r, t, x.n));
    });
  }

  /* ---------- tab 3: percent change ---------- */
  function pcBars(bars, title) {
    // bars: [{ label, value, cls }]; each bar after the first shows its change from the one before
    const svg = pcSvg, W = svgW(), l = 104, rgt = 24, rowH = 58, top = 16;
    const H = top + bars.length * rowH + 34;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.replaceChildren();
    svgEl('rect', { x: 0, y: 0, width: W, height: H, class: 'frame' }, svg);
    const vmax = Math.max(...bars.map((b) => Math.abs(b.value))) * 1.12 || 1;
    const sx = (x) => l + (x / vmax) * (W - l - rgt);
    const st = niceStep(vmax, 5);
    for (let x = 0; x <= vmax + 1e-9; x += st) {
      svgEl('line', { x1: sx(x), x2: sx(x), y1: top - 4, y2: H - 28, class: 'gridline' }, svg);
      const tx = svgEl('text', { x: sx(x), y: H - 10, class: 'tick', 'text-anchor': 'middle' }, svg); tx.textContent = Number(x.toPrecision(10)).toLocaleString('en-US');
    }
    bars.forEach((b, i) => {
      const y = top + i * rowH + 18, bh = 26;
      const lab = svgEl('text', { x: l - 8, y: y + bh / 2 + 5, class: 'label', 'text-anchor': 'end' }, svg); lab.textContent = b.label;
      if (i > 0 && bars[0].value) { const pt = svgEl('text', { x: l - 8, y: y + bh / 2 + 20, class: 'tick', 'text-anchor': 'end' }, svg); pt.textContent = `${fmt(b.value / bars[0].value * 100, 1)}%`; }
      const prev = i > 0 ? bars[i - 1].value : null;
      svgEl('rect', { x: sx(0), y, width: Math.max(0.5, sx(b.value) - sx(0)), height: bh, class: b.cls || 'segP' }, svg);
      if (prev !== null && Math.abs(b.value - prev) > 1e-12) {
        const up = b.value > prev, x0 = sx(Math.min(prev, b.value)), x1 = sx(Math.max(prev, b.value));
        svgEl('rect', { x: x0, y, width: Math.max(1, x1 - x0), height: bh, class: up ? 'chgUp' : 'chgDown' }, svg);
        const d = b.value - prev;
        // the change is written just above its segment, with its percent of the bar before
        const tx = svgEl('text', { x: Math.min(W - rgt, Math.max(l + 40, (x0 + x1) / 2)), y: y - 5, class: 'label small-lab ' + (up ? 'lab3' : 'lab2'), 'text-anchor': 'middle' }, svg);
        tx.textContent = `${up ? '+' : '−'}${pvBare(Math.abs(d))} (${up ? '+' : '−'}${fmt(Math.abs(d / prev) * 100, 1)}%)`;
      }
      {
        const inside = sx(b.value) - sx(0) > 90;
        const vt = svgEl('text', { x: inside ? sx(prev !== null && b.value > prev ? prev : b.value) - 6 : sx(b.value) + 6, y: y + bh / 2 + 5, class: 'label small-lab ' + (inside ? 'onbar' : ''), 'text-anchor': inside ? 'end' : 'start' }, svg);
        vt.textContent = pvBare(b.value);
      }
    });
    svg.setAttribute('aria-label', title);
  }

  function renderChange() {
    const show = (c, on) => { c.wrap.hidden = !on; };
    const pc = S.pc;
    show(cO, pc !== 'error' && pc !== 'old'); show(cNw, pc === 'change' || pc === 'old');
    cDir.input.parentElement.hidden = !(pc === 'new' || pc === 'old'); show(cPct, pc === 'new' || pc === 'old');
    show(cOff, pc === 'chain'); show(cTax, pc === 'chain'); show(cMe, pc === 'error'); show(cAc, pc === 'error');
    const o = S.o, nw = S.nw, p = S.p / 100;
    const big = `<b>(NEW − OLD) ÷ OLD</b> = the change as a part of where you started`;
    let steps = '', bars = [], title = '';
    if (pc === 'change') {
      if (o === 0) { pcEq.innerHTML = big; pcOut.innerHTML = '<p>OLD cannot be 0: there is nothing to compare the change to (you cannot divide by zero).</p>'; pcSvg.replaceChildren(); return; }
      const c = M.change(o, nw), up = c.change >= 0;
      pcEq.innerHTML = `percent change = (NEW − OLD) ÷ OLD = (${pvBare(nw)} − ${pvBare(o)}) ÷ ${pvBare(o)} = ${pct1(c.pct)}`;
      steps = `<ol>
        <li>Change = NEW − OLD = ${pvBare(nw)} − ${pvBare(o)} = <b>${up ? '' : '−'}${pvBare(Math.abs(c.change))}</b> (${up ? 'an increase' : 'a decrease'}).</li>
        <li>Compare it to OLD, where you started: ${up ? '' : '−'}${pvBare(Math.abs(c.change))} ÷ ${pvBare(o)} = ${fmt(c.pct, 4)}${Math.abs(c.pct * 1e4 - Math.round(c.pct * 1e4)) > 1e-9 ? '…' : ''}.</li>
        <li>As a percent (× 100): <b>${pct1(c.pct)}</b>, ${up ? 'a ' + pct1(c.pct) + ' increase' : 'a ' + pct1(-c.pct) + ' decrease'}.</li>
        <li>Ratio NEW ÷ OLD = ${pvBare(nw)} ÷ ${pvBare(o)} = <b>${fmt(c.ratio, 4)}</b>: NEW is ${pct1(c.ratio)} of OLD, and the multiplier is × ${fmt(c.ratio, 4)}. (Percent change = ratio − 1.)</li>
      </ol>` + tiLine(`(${M.dec(nw)}-${M.dec(o)})/${M.dec(o)} ENTER`);
      bars = [{ label: 'OLD', value: o, cls: 'segP' }, { label: 'NEW', value: nw, cls: 'segN' }];
      title = `Bars for OLD ${pvBare(o)} and NEW ${pvBare(nw)}, with the change of ${pvBare(c.change)} marked`;
    } else if (pc === 'new' || pc === 'old') {
      const mult = M.MULT[S.dir](p);
      const multS = S.dir === 'up' ? `(1 + ${M.dec(p)}) = ${M.dec(mult)}` : S.dir === 'down' ? `(1 − ${M.dec(p)}) = ${M.dec(mult)}` : `${M.dec(p)}`;
      const what = S.dir === 'up' ? `a ${fmt(S.p, 4)}% increase` : S.dir === 'down' ? `a ${fmt(S.p, 4)}% decrease` : `${fmt(S.p, 4)}% of the whole`;
      if (pc === 'new') {
        const res = M.newFrom(o, p, S.dir);
        pcEq.innerHTML = `NEW = OLD × multiplier = ${pvBare(o)} × ${M.dec(mult)} = ${pvBare(res)}`;
        steps = `<ol><li>${fmt(S.p, 4)}% as a decimal: ${fmt(S.p, 4)} ÷ 100 = ${M.dec(p)}.</li>
          <li>The multiplier for ${what}: ${multS}.</li>
          <li>NEW = ${pvBare(o)} × ${M.dec(mult)} = <b>${pv(res)}</b>${S.dir === 'of' && !Number.isInteger(res) ? ` (about ${Math.round(res)} if it has to be a whole number)` : ''}.</li>
          ${S.dir !== 'of' ? `<li>Or in two steps: ${fmt(S.p, 4)}% of ${pvBare(o)} is ${pvBare(o)} × ${M.dec(p)} = ${pvBare(o * p)}; ${pvBare(o)} ${S.dir === 'up' ? '+' : '−'} ${pvBare(o * p)} = ${pvBare(res)}.</li>` : ''}</ol>`
          + tiLine(`${M.dec(o)}*${M.dec(mult).replace(/^0\./, '.')} ENTER`);
        bars = S.dir === 'of' ? [{ label: 'whole', value: o, cls: 'segP' }, { label: 'part', value: res, cls: 'segN' }] : [{ label: 'OLD', value: o, cls: 'segP' }, { label: 'NEW', value: res, cls: 'segN' }];
        title = `Bars for ${pvBare(o)} and ${pvBare(res)}`;
      } else {
        if (mult === 0) { pcEq.innerHTML = 'A 100% decrease leaves 0, so the start cannot be found.'; pcOut.innerHTML = ''; pcSvg.replaceChildren(); return; }
        const res = M.oldFrom(nw, p, S.dir);
        pcEq.innerHTML = `OLD = NEW ÷ multiplier = ${pvBare(nw)} ÷ ${M.dec(mult)} = ${pvBare(res)}`;
        steps = `<ol><li>The multiplier for ${what}: ${multS}.</li>
          <li>NEW = OLD × ${M.dec(mult)}, so undo it by dividing: OLD = ${pvBare(nw)} ÷ ${M.dec(mult)} = <b>${pv(res)}</b>.</li>
          <li>Check: ${pvBare(res)} × ${M.dec(mult)} = ${pvBare(res * mult)}.</li>
          ${S.dir !== 'of' ? `<li>Common mistake: taking ${fmt(S.p, 4)}% of NEW and ${S.dir === 'up' ? 'subtracting' : 'adding'} it gives ${pvBare(S.dir === 'up' ? nw * (1 - p) : nw * (1 + p))}, which is wrong: the percent is of OLD, not of NEW.</li>` : ''}</ol>`
          + tiLine(`${M.dec(nw)}/${M.dec(mult).replace(/^0\./, '.')} ENTER`);
        bars = S.dir === 'of' ? [{ label: 'whole', value: res, cls: 'segP' }, { label: 'part', value: nw, cls: 'segN' }] : [{ label: 'OLD', value: res, cls: 'segP' }, { label: 'NEW', value: nw, cls: 'segN' }];
        title = `Bars for ${pvBare(res)} and ${pvBare(nw)}`;
      }
    } else if (pc === 'chain') {
      const off = S.off / 100, tax = S.tax / 100, a1 = o * (1 - off), fin = M.chain(o, off, tax), c = M.change(o, fin);
      pcEq.innerHTML = `final = original × (1 − discount) × (1 + tax) = ${pvBare(o)} × ${M.dec(1 - off)} × ${M.dec(1 + tax)} = ${pvBare(fin)}`;
      steps = `<ol><li>${fmt(S.off, 4)}% off: multiply by 1 − ${M.dec(off)} = ${M.dec(1 - off)}. ${pvBare(o)} × ${M.dec(1 - off)} = ${pvBare(a1)} (the sale price).</li>
        <li>${fmt(S.tax, 4)}% tax on the sale price: multiply by 1 + ${M.dec(tax)} = ${M.dec(1 + tax)}. ${pvBare(a1)} × ${M.dec(1 + tax)} = <b>${pv(fin)}</b>.</li>
        <li>One multiplier for both: ${M.dec(1 - off)} × ${M.dec(1 + tax)} = ${M.dec((1 - off) * (1 + tax))}, so the total change is ${pct1(c.pct)}${Math.abs(off - tax) > 1e-12 ? `, not ${fmt(S.tax - S.off, 4)}% (you cannot just add the percents: the tax is on the smaller sale price)` : ''}.</li>
        <li>The order does not matter: ${pvBare(o)} × ${M.dec(1 + tax)} × ${M.dec(1 - off)} gives the same ${pvBare(fin)}.</li></ol>`
        + tiLine(`${M.dec(o)}*${M.dec(1 - off).replace(/^0\./, '.')}*${M.dec(1 + tax)} ENTER`);
      bars = [{ label: 'original', value: o, cls: 'segP' }, { label: 'after off', value: a1, cls: 'segN' }, { label: 'with tax', value: fin, cls: 'segN' }];
      title = `Bars for the original ${pvBare(o)}, after the discount ${pvBare(a1)} and with tax ${pvBare(fin)}`;
    } else {
      const me = S.me, ac = S.ac;
      if (ac === 0) { pcEq.innerHTML = 'The actual value cannot be 0.'; pcOut.innerHTML = ''; pcSvg.replaceChildren(); return; }
      const e = M.pctError(me, ac);
      pcEq.innerHTML = `percent error = |measured − actual| ÷ actual = |${fmt(me, 4)} − ${fmt(ac, 4)}| ÷ ${fmt(ac, 4)} = ${fmt(e * 100, 2)}%`;
      steps = `<ol><li>Difference: ${fmt(me, 4)} − ${fmt(ac, 4)} = ${fmt(me - ac, 4)}. Take the absolute value (the size of the miss, not its direction): ${fmt(Math.abs(me - ac), 4)}.</li>
        <li>Compare it to the ACTUAL value: ${fmt(Math.abs(me - ac), 4)} ÷ ${fmt(ac, 4)} = ${fmt(e, 5)}.</li>
        <li>As a percent: <b>${fmt(e * 100, 2)}%</b>. It is the same (NEW − OLD) ÷ OLD idea, with the actual value as OLD.</li></ol>`
        + tiLine(`abs(${M.dec(me)}-${M.dec(ac)})/${M.dec(ac)} ENTER   (abs( is MATH ▶ NUM 1)`);
      bars = [{ label: 'actual', value: ac, cls: 'segP' }, { label: 'measured', value: me, cls: 'segN' }];
      title = `Bars for the actual value ${fmt(ac, 4)} and the measured value ${fmt(me, 4)}`;
    }
    pcOut.innerHTML = `<p class="small">${big}. A percent and its multiplier go together: a 4% increase is × 1.04, 25% off is × 0.75.</p>` + steps;
    pcBars(bars, title);
  }

  /* ---------- tab 4: check my answer ---------- */
  function questions(src) {
    const P = S.P, r = rd(), t = years(), n = S.n, q = [];
    const money = (text, value, steps, decoys) => q.push({ text, value, kind: '$', steps, decoys: decoys || [] });
    const given = `${v('P')} = ${amt(P)}, ${v('r')} = ${fmt(S.r, 4)}% = ${M.dec(r)}, ${v('t')} = ${fmt(t, 6)} years`;
    const wrongR = r * 10;   // the 4% → 0.4 slip
    if (src === 'sc' || src === 'long') {
      const tt = src === 'long' ? 50 : t;
      const g = src === 'long' ? `${v('P')} = ${amt(P)}, ${v('r')} = ${M.dec(r)}, ${v('t')} = 50` : given;
      const sI = M.simpleI(P, r, tt), cA = M.compoundA(P, r, tt, n);
      money(`The simple INTEREST earned after ${yrs(tt)}`, sI,
        [`${g}.`, `${v('I')} = ${v('P')}${v('r')}${v('t')} = ${amt(P)} × ${M.dec(r)} × ${fmt(tt, 6)} = <b>${m2(sI)}</b>.`],
        [{ value: P + sI, msg: 'That is the total balance. The question asks for the interest only.' }, { value: M.simpleI(P, wrongR, tt), msg: `Check the rate: ${fmt(S.r, 4)}% is ${M.dec(r)}, not ${M.dec(wrongR)}.` }]);
      money(`The simple TOTAL BALANCE after ${yrs(tt)}`, P + sI,
        [`${g}.`, `${v('I')} = ${amt(P)} × ${M.dec(r)} × ${fmt(tt, 6)} = ${m2(sI)}.`, `${v('A')} = ${v('P')} + ${v('I')} = ${amt(P)} + ${m2(sI)} = <b>${m2(P + sI)}</b>.`],
        [{ value: sI, msg: 'That is the interest only. Add the starting amount to get the balance.' }, { value: P + M.simpleI(P, wrongR, tt), msg: `Check the rate: ${fmt(S.r, 4)}% is ${M.dec(r)}, not ${M.dec(wrongR)}.` }]);
      money(`The TOTAL BALANCE after ${yrs(tt)}, compounded ${M.freqName(n)}`, cA,
        [`${g}${n !== 'c' && n !== '1' ? `, ${v('n')} = ${n}` : ''}.`, `${compoundFormula(n)} = ${compoundFilled(P, r, tt, n)} = <b>${m2(cA)}</b>.`],
        [{ value: cA - P, msg: 'That is the interest. The question asks for the total balance.' }, { value: P + M.simpleI(P, r, tt), msg: 'That is the simple-interest balance. Compound interest multiplies each year: use the exponent.' }, { value: M.compoundA(P, wrongR, tt, n), msg: `Check the rate: ${fmt(S.r, 4)}% is ${M.dec(r)}, not ${M.dec(wrongR)}.` }]);
      money(`The compound INTEREST earned after ${yrs(tt)}, compounded ${M.freqName(n)}`, cA - P,
        [`${compoundFormula(n)} = ${compoundFilled(P, r, tt, n)} = ${m2(cA)}.`, `Interest = ${v('A')} − ${v('P')} = ${m2(cA)} − ${amt(P)} = <b>${m2(cA - P)}</b>.`],
        [{ value: cA, msg: 'That is the total balance. Subtract the starting amount to get the interest.' }]);
      if (src === 'sc' && t >= 2 && n === '1') {
        const k = Math.floor(t), a1 = M.compoundA(P, r, k - 1, n), a2 = M.compoundA(P, r, k, n);
        money(`The compound interest earned in year ${k} alone`, a2 - a1,
          [`Balance after year ${k - 1}: ${m2(a1)}.`, `Year ${k}'s interest = ${m2(a1)} × ${M.dec(r)} = <b>${m2(a2 - a1)}</b> (the interest is on the whole balance, not just on ${v('P')}).`],
          [{ value: P * r, msg: `That is the first year's interest. In year ${k} the interest is ${M.dec(r)} of the bigger balance.` }]);
      }
      if (src === 'sc' && S.tu === 'm') q.push({ text: `${fmt(S.t, 4)} months written in years`, value: t, kind: 'y', steps: [`Months ÷ 12: ${fmt(S.t, 4)} ÷ 12 = <b>${fmt(t, 6)}</b> years.`], decoys: [{ value: S.t / 100, msg: 'Divide by 12 (months in a year), not by 100.' }] });
    } else if (src === 'often') {
      for (const x of M.howOften(P, r, t, true)) {
        money(`The TOTAL BALANCE after ${yrs(t)}, compounded ${M.freqName(x.n)}`, x.A,
          [`${given}${x.n !== 'c' ? `, ${v('n')} = ${x.n}` : ''}.`, `${compoundFormula(x.n)} = ${compoundFilled(P, r, t, x.n)} = <b>${m2(x.A)}</b>.`],
          [{ value: x.A - P, msg: 'That is the interest. The question asks for the total balance.' }, { value: P * Math.pow(1 + r, x.n === 'c' ? t : Number(x.n) * t), msg: `Divide the rate by ${v('n')} too: each period pays ${M.dec(r)} ÷ ${x.n}.` }]);
      }
    } else if (src === 'change') {
      const o = S.o, nw = S.nw, pct = (text, value, steps, decoys) => q.push({ text, value, kind: '%', steps, decoys: decoys || [] });
      if (S.pc === 'change' && o !== 0) {
        const c = M.change(o, nw);
        pct(`The percent change from ${pvBare(o)} to ${pvBare(nw)} (negative for a decrease), in %`, c.pct * 100,
          [`(NEW − OLD) ÷ OLD = (${pvBare(nw)} − ${pvBare(o)}) ÷ ${pvBare(o)} = ${fmt(c.change, 4)} ÷ ${pvBare(o)} = ${fmt(c.pct, 4)} = <b>${pct1(c.pct)}</b>.`],
          [{ value: -c.pct * 100, msg: `Right size, wrong sign: it is ${c.pct < 0 ? 'a decrease, so the change is negative' : 'an increase, so the change is positive'}.` }, { value: (nw - o) / nw * 100, msg: 'Divide by OLD (where you started), not by NEW.' }, { value: c.ratio * 100, msg: `That is NEW as a percent of OLD (the ratio). The change is that minus 100%.` }]);
        pct(`NEW as a percent of OLD, in %`, c.ratio * 100, [`NEW ÷ OLD = ${pvBare(nw)} ÷ ${pvBare(o)} = ${fmt(c.ratio, 4)} = <b>${pct1(c.ratio)}</b>.`], [{ value: c.pct * 100, msg: 'That is the percent change. This asks what part of OLD the new value is.' }]);
      } else if (S.pc === 'new') {
        const res = M.newFrom(o, S.p / 100, S.dir);
        q.push({ text: `NEW, starting from ${pvBare(o)} with ${S.dir === 'of' ? `${fmt(S.p, 4)}% of it` : `a ${fmt(S.p, 4)}% ${S.dir === 'up' ? 'increase' : 'decrease'}`}`, value: res, kind: isMoneyPc() ? '$' : 'n',
          steps: [`Multiplier: ${M.dec(M.MULT[S.dir](S.p / 100))}.`, `${pvBare(o)} × ${M.dec(M.MULT[S.dir](S.p / 100))} = <b>${pvBare(res)}</b>.`],
          decoys: S.dir === 'of' ? [] : [{ value: o * S.p / 100, msg: `That is the ${S.dir === 'up' ? 'increase' : 'discount'} itself. ${S.dir === 'up' ? 'Add it to' : 'Subtract it from'} OLD.` }] });
      } else if (S.pc === 'old') {
        const res = M.oldFrom(nw, S.p / 100, S.dir), wrong = S.dir === 'up' ? nw * (1 - S.p / 100) : S.dir === 'down' ? nw * (1 + S.p / 100) : nw * S.p / 100;
        q.push({ text: `OLD, if ${pvBare(nw)} came after ${S.dir === 'of' ? `taking ${fmt(S.p, 4)}% of it` : `a ${fmt(S.p, 4)}% ${S.dir === 'up' ? 'increase' : 'decrease'}`}`, value: res, kind: isMoneyPc() ? '$' : 'n',
          steps: [`NEW = OLD × ${M.dec(M.MULT[S.dir](S.p / 100))}, so OLD = ${pvBare(nw)} ÷ ${M.dec(M.MULT[S.dir](S.p / 100))} = <b>${pvBare(res)}</b>.`],
          decoys: [{ value: wrong, msg: 'The percent is of OLD, not of NEW: divide NEW by the multiplier instead.' }] });
      } else if (S.pc === 'chain') {
        const fin = M.chain(o, S.off / 100, S.tax / 100);
        q.push({ text: `The final price of ${pvBare(o)} after ${fmt(S.off, 4)}% off and then ${fmt(S.tax, 4)}% tax`, value: fin, kind: isMoneyPc() ? '$' : 'n',
          steps: [`${pvBare(o)} × ${M.dec(1 - S.off / 100)} × ${M.dec(1 + S.tax / 100)} = <b>${pvBare(fin)}</b>.`],
          decoys: [{ value: o * (1 - S.off / 100 + S.tax / 100), msg: 'Adding the percents first is not the same: the tax is charged on the sale price. Multiply: × (1 − discount) × (1 + tax).' }, { value: o * (1 - S.off / 100), msg: 'That is the sale price before tax.' }] });
      } else if (S.pc === 'error' && S.ac !== 0) {
        const e = M.pctError(S.me, S.ac);
        q.push({ text: `The percent error of the measurement ${fmt(S.me, 4)} (actual ${fmt(S.ac, 4)}), in %`, value: e * 100, kind: '%',
          steps: [`|${fmt(S.me, 4)} − ${fmt(S.ac, 4)}| ÷ ${fmt(S.ac, 4)} = ${fmt(Math.abs(S.me - S.ac), 4)} ÷ ${fmt(S.ac, 4)} = <b>${fmt(e * 100, 2)}%</b>.`],
          decoys: [{ value: Math.abs(S.me - S.ac) / Math.abs(S.me) * 100, msg: 'Divide by the ACTUAL value, not the measured one.' }] });
      }
    } else if (src === 'double') {
      const d = M.doubling(r, n);
      if (r > 0) {
        q.push({ text: `The Rule of 72 estimate of the doubling time at ${fmt(S.r, 4)}%, in years`, value: d.rule72, kind: 'y', steps: [`72 ÷ ${fmt(S.r, 4)} = <b>${fmt(d.rule72, 4)}</b> years (use the percent, not the decimal).`], decoys: [{ value: 72 * r, msg: `Divide 72 by the percent: 72 ÷ ${fmt(S.r, 4)}.` }] });
        money(`The TOTAL BALANCE of ${amt(P)} after ${d.firstYear} years, compounded ${M.freqName(n)}`, M.compoundA(P, r, d.firstYear, n),
          [`${compoundFormula(n)} = ${compoundFilled(P, r, d.firstYear, n)} = <b>${m2(M.compoundA(P, r, d.firstYear, n))}</b>.`]);
      }
    } else if (src === 'which') {
      const a = { r: S.ar / 100, kind: S.ak }, b = { r: S.br / 100, kind: S.bk }, A = M.offerA(S.wP, a, S.wt), B = M.offerA(S.wP, b, S.wt);
      money(`Offer A's TOTAL BALANCE after ${yrs(S.wt)}`, A, [offerSteps(S.wP, a, S.wt)]);
      money(`Offer B's TOTAL BALANCE after ${yrs(S.wt)}`, B, [offerSteps(S.wP, b, S.wt)]);
      money(`How much more the better offer pays after ${yrs(S.wt)}`, Math.abs(A - B), [`${m2(Math.max(A, B))} − ${m2(Math.min(A, B))} = <b>${m2(Math.abs(A - B))}</b>.`]);
    }
    return q;
  }

  function parseAnswer(s) {
    const t = String(s).replace(/[\s,$%]/g, '').replace(/[−–]/g, '-').replace(/years?|yrs?/i, '');
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
    return parseFloat(t);
  }
  const TOL = { $: 0.005, '%': 0.05, y: 0.005, n: 0.005 };
  const showVal = (x, kind) => (kind === '$' ? $(x) : kind === '%' ? fmt(x, 2) + '%' + (fmt(x, 2) !== fmt(x, 1) ? ` (about ${fmt(x, 1)}%)` : '') : kind === 'y' ? fmt(x, 4) + ' years' : fmt(x, 4));

  function doCheck() {
    const qs = questions(S.src), qq = qs[Math.min(S.q, qs.length - 1)];
    if (!qq) return;
    const x = parseAnswer(ans.value);
    if (!isFinite(x)) { status.className = 'status miss'; status.textContent = 'Type a number, for example 112.49 (commas or % are fine).'; return; }
    const ok = Math.abs(x - qq.value) <= TOL[qq.kind] + 1e-9;
    const close = qq.kind === '$' && !ok && Math.abs(x - qq.value) <= 0.015;
    const decoy = !ok && qq.decoys.find((d) => Math.abs(x - d.value) <= TOL[qq.kind] + 1e-9 && Math.abs(d.value - qq.value) > TOL[qq.kind]);
    lastCheck = { shown: true, ok, x };
    status.className = 'status ' + (ok ? 'good' : 'miss');
    status.textContent = ok ? `Right: ${showVal(qq.value, qq.kind)}.`
      : `Not quite: the answer is ${showVal(qq.value, qq.kind)}. ${decoy ? decoy.msg : close ? 'You are one cent off: did you round a balance part way through? Keep every digit until the end.' : 'Compare your work with the steps.'}`;
    renderCheck();
  }

  function renderCheck() {
    const qs = questions(S.src);
    const prevLen = qSel.options.length, want = qs.map((x) => x.text).join('|');
    if (qSel.dataset.key !== want) {
      qSel.replaceChildren();
      qs.forEach((x, i) => h('option', { value: i }, qSel, x.text));
      qSel.dataset.key = want;
      if (prevLen) { lastCheck = null; status.textContent = ''; }
    }
    if (S.q >= qs.length) S.q = 0;
    qSel.value = S.q;
    const set = S.src === 'change' ? `the Percent change tab (${S.pc === 'change' ? `OLD ${pvBare(S.o)}, NEW ${pvBare(S.nw)}` : 'its current example'})`
      : S.src === 'which' ? `Which is better? (${amt(S.wP)} for ${yrs(S.wt)})`
      : `${v('P')} = ${$(S.P)}, ${v('r')} = ${fmt(S.r, 4)}% = ${M.dec(rd())}, ${v('t')} = ${fmt(years(), 6)} years, compounded ${M.freqName(S.n)}`;
    ckSet.innerHTML = `Using the settings from ${set}. Change them on that tab and come back.`;
    const qq = qs[S.q];
    if (!qq) { ckQ.textContent = 'This tab has no question for its current setting. Pick another example there.'; ckSteps.innerHTML = ''; return; }
    ckQ.innerHTML = `Find: ${qq.text}.`;
    ckSteps.innerHTML = lastCheck && lastCheck.shown ? `<h3>Worked steps</h3><ol>${qq.steps.map((s) => `<li>${s}</li>`).join('')}</ol>` : '<p class="small">Work it out on paper, type your answer and press Check. Within half a cent counts as right (for a percent, within 0.05 of a percent).</p>';
  }

  /* ---------- line chart (tabs 5 and 7) ---------- */
  function lineChart(svg, o) {
    const W = svgW(), H = W < 560 ? 300 : o.h, l = 64, rgt = 16, top = 14, bot = 34;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.replaceChildren();
    svgEl('rect', { x: 0, y: 0, width: W, height: H, class: 'frame' }, svg);
    const N = 300, pts = o.series.map((s) => { const a = []; for (let i = 0; i <= N; i++) { const x = o.xmax * i / N; a.push([x, s.f(x)]); } return a; });
    const all = pts.flat().map((p) => p[1]).filter((y) => isFinite(y) && y > 0);
    let ymin = 0, ymax = Math.max(...all) * 1.06 || 1;
    const lg = o.log && Math.min(...all) > 0;
    if (lg) { ymin = Math.min(...all) / 1.15; ymax = Math.max(...all) * 1.15; }
    else if (o.zoom) { const lo = Math.min(...all), hi = Math.max(...all), st0 = niceStep(hi - lo || 1, 5); ymin = Math.max(0, Math.floor(lo / st0) * st0); ymax = hi + (hi - ymin) * 0.06; }
    const sx = (x) => l + (x / o.xmax) * (W - l - rgt);
    const sy = lg ? (y) => H - bot - (Math.log(y / ymin) / Math.log(ymax / ymin)) * (H - top - bot) : (y) => H - bot - ((y - ymin) / (ymax - ymin)) * (H - top - bot);
    const yt = [];
    if (lg) { for (let e = Math.floor(Math.log10(ymin)); e <= Math.ceil(Math.log10(ymax)); e++) for (const m of [1, 2, 5]) { const y = m * Math.pow(10, e); if (y >= ymin && y <= ymax) yt.push(y); } }
    else { const st = niceStep(ymax - ymin, 6); for (let y = ymin; y <= ymax + 1e-9; y += st) yt.push(y); }
    for (const y of yt) {
      svgEl('line', { x1: l, x2: W - rgt, y1: sy(y), y2: sy(y), class: 'gridline' }, svg);
      const tx = svgEl('text', { x: l - 6, y: sy(y) + 4, class: 'tick', 'text-anchor': 'end' }, svg);
      tx.textContent = (y >= 1e6 ? fmt(y / 1e6, 2) + 'M' : y >= 1e4 ? fmt(y / 1e3, 1) + 'k' : Number(y.toPrecision(10)).toLocaleString('en-US'));
    }
    const xs = niceStep(o.xmax, 6);
    for (let x = 0; x <= o.xmax + 1e-9; x += xs) {
      svgEl('line', { x1: sx(x), x2: sx(x), y1: top, y2: H - bot, class: 'gridline' }, svg);
      const tx = svgEl('text', { x: sx(x), y: H - bot + 16, class: 'tick', 'text-anchor': 'middle' }, svg); tx.textContent = fmt(x, 2);
    }
    const xl = svgEl('text', { x: W - rgt, y: H - 4, class: 'tick', 'text-anchor': 'end' }, svg); xl.textContent = 'years';
    if (o.mark !== undefined) svgEl('line', { x1: sx(o.mark), x2: sx(o.mark), y1: top, y2: H - bot, class: 'map' }, svg);
    pts.forEach((a, i) => {
      const d = a.filter((p) => isFinite(p[1]) && (!lg || p[1] > 0)).map((p, k) => `${k ? 'L' : 'M'}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join('');
      svgEl('path', { d, class: 'curve ' + o.series[i].cls }, svg);
    });
    for (const [x, y] of o.dots || []) svgEl('circle', { cx: sx(x), cy: sy(y), r: 5, class: 'dot ff' }, svg);
    // end labels, pushed apart if they collide
    const ends = o.series.map((s, i) => ({ y: sy(pts[i][N][1]), s })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 18) ends[i].y = ends[i - 1].y + 18;
    for (const e of ends) { const tx = svgEl('text', { x: W - rgt - 4, y: Math.max(top + 12, e.y - 8), class: 'label ' + e.s.lab, 'text-anchor': 'end' }, svg); tx.textContent = e.s.label; }
    return { sx, sy };
  }

  /* ---------- tab 5: the long run ---------- */
  function renderLong() {
    const P = S.P, r = rd(), n = S.n;
    const fS = (t) => M.simpleA(P, r, t), fC = (t) => M.compoundA(P, r, t, n);
    lineChart(lrSvg, { h: 320, xmax: 50, log: S.sc === 'log', series: [
      { f: fS, cls: 'c3', lab: 'lab3', label: `simple ${$(fS(50))}` },
      { f: fC, cls: 'c2', lab: 'lab2', label: `compound ${$(fC(50))}` },
    ] });
    lrSvg.setAttribute('aria-label', `Balance over 50 years on a ${S.sc === 'log' ? 'log' : 'linear'} scale: simple reaches ${$(fS(50))}, compound reaches ${$(fC(50))}`);
    const g = M.growth(r, n, 1), y1 = fC(1) - fC(0), y50 = fC(50) - fC(49);
    lrNote.innerHTML = `<p>Simple interest adds the same ${$(P * r)} every year, so its graph is a straight line. Compound interest multiplies by the same number every year (× ${M.dec(g, 8)}), so the <b>percent</b> stays the same and only the <b>dollars</b> grow:</p>
      <ul><li>Year 1: interest ${$(y1)} = ${pctAll(g - 1)} of ${$(fC(0))}</li><li>Year 50: interest ${$(y50)} = ${pctAll(g - 1)} of ${$(fC(49))}</li></ul>
      ${S.sc === 'log' ? '<p class="small">On the log scale every step up is × 10, so steady multiplying draws a straight line, and the simple line bends over.</p>' : ''}`;
    const rows = [0, 5, 10, 20, 30, 40, 50].map((t) => `<tr><td>${t}</td><td>${m2(fS(t))}</td><td>${m2(fC(t))}</td><td>${m2(fC(t) - fS(t))}</td></tr>`);
    lrTable.innerHTML = `<thead><tr><th>Year</th><th>Simple balance</th><th>Compound balance</th><th>Difference</th></tr></thead><tbody>${rows.join('')}</tbody>`;
  }

  /* ---------- tab 6: doubling time ---------- */
  function renderDouble() {
    const P = S.P, r = rd(), n = S.n;
    if (r <= 0) { dbEq.innerHTML = 'At 0% the money never doubles. Raise the rate.'; dbTable.innerHTML = ''; dbRule.innerHTML = ''; return; }
    const d = M.doubling(r, n), g = M.growth(r, n, 1);
    dbEq.innerHTML = `Rule of 72: years to double ≈ 72 ÷ (the rate in percent) = 72 ÷ ${fmt(S.r, 4)} = <b>${fmt(d.rule72, 2)} years</b><br>`
      + `Exact (compounded ${M.freqName(n)}): solve ${M.dec(g, 8)}<sup>${v('t')}</sup> = 2: ${v('t')} = ln 2 ÷ ln ${M.dec(g, 8)} = <b>${fmt(d.exact, 2)} years</b><br>`
      + `Simple interest doubles when ${v('r')}${v('t')} = 1: ${v('t')} = 1 ÷ ${M.dec(r)} = ${fmt(d.simple, 2)} years`
      + tiLine(`ln(2)/ln(${M.dec(g, 8)}) ENTER`) + tiLine(`72/${fmt(S.r, 4)} ENTER`);
    const rows = [];
    for (let k = 0; k <= Math.min(d.firstYear, 200); k++) {
      const A = M.compoundA(P, r, k, n), done = A >= 2 * P - 1e-9;
      if (d.firstYear > 12 && k > 3 && k < d.firstYear - 3) { if (k === 4) rows.push('<tr><td>…</td><td></td><td></td></tr>'); continue; }
      rows.push(`<tr class="${done ? 'mine' : ''}"><td>${k}</td><td>${m2(A)}</td><td>${done ? 'doubled (2 × ' + amt(P) + ' = ' + m2(2 * P) + ')' : 'not yet'}</td></tr>`);
    }
    dbTable.innerHTML = `<caption class="small">${$(P)} compounded ${M.freqName(n)} at ${fmt(S.r, 4)}%: it first reaches double at the end of year ${d.firstYear}.</caption><thead><tr><th>Year</th><th>Balance</th><th>Double yet?</th></tr></thead><tbody>${rows.join('')}</tbody>`;
    const rates = [1, 2, 3, 4, 6, 8, 9, 10, 12, 18, 24];
    if (!rates.includes(S.r)) rates.push(S.r);
    rates.sort((a, b) => a - b);
    dbRule.innerHTML = `<thead><tr><th>Rate</th><th>72 ÷ rate</th><th>Exact</th><th>Off by</th></tr></thead><tbody>${rates.map((R) => {
      const e = M.doubling(R / 100, n);
      return `<tr class="${R === S.r ? 'mine' : ''}"><td>${fmt(R, 4)}%</td><td>${fmt(e.rule72, 2)}</td><td>${fmt(e.exact, 2)}</td><td>${fmt(e.rule72 - e.exact, 2)}</td></tr>`;
    }).join('')}</tbody>`;
  }

  /* ---------- tab 7: which is better? ---------- */
  const offerName = (o) => `${fmt(o.r * 100, 4)}% ${o.kind === 's' ? 'simple' : 'compounded ' + M.freqName(o.kind)}`;
  function offerSteps(P, o, t) {
    if (o.kind === 's') { const I = M.simpleI(P, o.r, t); return `${offerName(o)}: ${v('A')} = ${v('P')} + ${v('P')}${v('r')}${v('t')} = ${amt(P)} + ${amt(P)} × ${M.dec(o.r)} × ${fmt(t, 4)} = ${amt(P)} + ${m2(I)} = <b>${m2(P + I)}</b>`; }
    return `${offerName(o)}: ${compoundFormula(o.kind)} = ${compoundFilled(P, o.r, t, o.kind)} = <b>${m2(M.compoundA(P, o.r, t, o.kind))}</b>`;
  }
  function renderWhich() {
    const P = S.wP, t = S.wt, a = { r: S.ar / 100, kind: S.ak }, b = { r: S.br / 100, kind: S.bk };
    const A = M.offerA(P, a, t), B = M.offerA(P, b, t), diff = A - B;
    const xs = M.crossovers(P, a, b, 100);
    const win = Math.abs(M.cents(A) - M.cents(B)) < 0.005 ? 'They pay the same (to the cent).' : `<b>Offer ${diff > 0 ? 'A' : 'B'} wins</b> by ${$(Math.abs(diff))}.`;
    const xText = xs.length === 0 ? 'The two offers never swap places in the first 100 years: the same one is ahead the whole time.'
      : xs.map((x) => `They are worth the same at about <b>${fmt(x, 2)} years</b> (${$(M.offerA(P, a, x))}); after that, offer ${M.offerA(P, a, x + 0.01) > M.offerA(P, b, x + 0.01) ? 'A' : 'B'} is ahead.`).join(' ');
    wbOut.innerHTML = `<p>Offer A, ${offerName(a)}, and offer B, ${offerName(b)}: ${$(P)} for ${yrs(t)}.</p><ul><li>${offerSteps(P, a, t)}</li><li>${offerSteps(P, b, t)}</li></ul><p>${win} ${xText}</p>`
      + tiLine(a.kind === 's' ? M.tiSimpleA(P, a.r, t) : M.tiCompound(P, a.r, t, a.kind)) + tiLine(b.kind === 's' ? M.tiSimpleA(P, b.r, t) : M.tiCompound(P, b.r, t, b.kind));
    const xmax = Math.min(100, Math.max(10, Math.ceil(t * 1.5), xs.length ? Math.ceil(xs[0] * 2.5) : 0));
    lineChart(wbSvg, { h: 300, xmax, zoom: true, dots: xs.filter((x) => x <= xmax).map((x) => [x, M.offerA(P, a, x)]), mark: t <= xmax ? t : undefined, series: [
      { f: (x) => M.offerA(P, a, x), cls: 'c1', lab: 'lab1', label: 'A' },
      { f: (x) => M.offerA(P, b, x), cls: 'c2 dashline', lab: 'lab2', label: 'B' },
    ] });
    wbSvg.setAttribute('aria-label', `Balances of offer A and offer B over ${xmax} years`);
    wbLeg.innerHTML = `<span><span class="swatch bg1"></span>A: ${offerName(a)}</span><span><span class="swatch bg2"></span>B: ${offerName(b)}</span><span>dotted line: your time, ${yrs(t)}</span>${xs.length ? '<span>dot: where they are equal</span>' : ''}`;
  }

  /* ---------- render ---------- */
  function render(s) {
    const mode = F[s.mode] ? s.mode : 'sc';
    if (mode !== 'check' && s.src !== mode && SRC.some(([k]) => k === mode)) { s.src = mode; C.inputs.src.sync(); C.save(); }
    for (const k in F) F[k].hidden = k !== mode;
    for (const b of modeBtns) { const on = b.dataset.mode === mode; b.classList.toggle('primary', on); b.setAttribute('aria-pressed', String(on)); }
    for (const ul of document.querySelectorAll('[data-notes]')) ul.hidden = ul.dataset.notes !== mode;
    const usesMoney = ['sc', 'often', 'long', 'double'].includes(mode) || (mode === 'check' && ['sc', 'often', 'long', 'double'].includes(s.src));
    gMoney.hidden = !usesMoney;
    gTime.hidden = mode === 'long' || mode === 'double' || (mode === 'check' && (s.src === 'long' || s.src === 'double'));
    cN.input.parentElement.hidden = mode === 'often' || (mode === 'check' && s.src === 'often');
    cCont.input.parentElement.hidden = mode !== 'often';
    gChange.hidden = !(mode === 'change' || (mode === 'check' && s.src === 'change'));
    gWhich.hidden = !(mode === 'which' || (mode === 'check' && s.src === 'which'));
    gLong.hidden = mode !== 'long';
    gCheck.hidden = mode !== 'check';
    cTi.input.parentElement.hidden = mode === 'check';
    cT.note.innerHTML = timeNote(); cR.note.innerHTML = rateNote();
    cP.note.textContent = '';
    cAr.note.innerHTML = `${fmt(S.ar, 4)}% = ${M.dec(S.ar / 100)}`; cBr.note.innerHTML = `${fmt(S.br, 4)}% = ${M.dec(S.br / 100)}`;
    cPct.note.innerHTML = `${fmt(S.p, 4)}% = ${M.dec(S.p / 100)}`; cOff.note.innerHTML = `${fmt(S.off, 4)}% off = × ${M.dec(1 - S.off / 100)}`; cTax.note.innerHTML = `${fmt(S.tax, 4)}% tax = × ${M.dec(1 + S.tax / 100)}`;
    if (mode === 'sc') renderSC();
    else if (mode === 'often') renderOften();
    else if (mode === 'change') renderChange();
    else if (mode === 'check') { if (s.src === 'change') renderChange(); renderCheck(); }
    else if (mode === 'long') renderLong();
    else if (mode === 'double') renderDouble();
    else renderWhich();
  }

  render(S);
  let lastW = svgW();
  window.addEventListener('resize', () => { if (svgW() !== lastW) { lastW = svgW(); render(S); } });
  /* for the headless check: the visible year-by-year table as text */
  window.__interestTable = () => [...scTable.querySelectorAll('tbody tr')].map((tr) => [...tr.cells].map((td) => td.textContent.trim()));
})();
