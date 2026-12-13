/* Arithmetic for the simple and compound interest explorer (interest.html). Full precision inside; cents()
   rounds only for display. No DOM, no network: it also runs in node (module.exports), where the same
   window.__interestSelfTest() list is checked. Rates are decimals here (4% is 0.04); the page converts. */
(function (root) {
  'use strict';

  /* Round to cents for display: half away from zero, after removing binary noise (1.005 → 1.01). */
  function cents(x) {
    if (!isFinite(x)) return NaN;
    const s = x < 0 ? -1 : 1;
    return s * Math.round(Number((Math.abs(x) * 100).toPrecision(12))) / 100;
  }
  /* 1234.5 → "1,234.50"; a negative gets a true minus sign */
  function num2(x) {
    if (!isFinite(x)) return '—';
    const c = cents(x), a = Math.abs(c).toFixed(2), [i, d] = a.split('.');
    return (c < 0 ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + d;
  }
  const money = (x) => (cents(x) < 0 ? '−' + num2(-x) : num2(x));
  /* a decimal written without float noise or trailing zeros: 0.058, 1.0725, 0.000109589 */
  function dec(x, sig) {
    if (!isFinite(x)) return '—';
    let s = Number(x.toPrecision(sig || 10)).toString();
    if (/e/.test(s)) s = x.toFixed(12).replace(/0+$/, '').replace(/\.$/, '');
    return s.replace('-', '−');
  }

  /* compounding: n is a count per year (1, 2, 4, 12, 365) or 'c' for continuous */
  const FREQ = [
    ['1', 'yearly', 'once a year'], ['2', 'twice a year', 'every 6 months'], ['4', 'quarterly', 'every 3 months'],
    ['12', 'monthly', 'every month'], ['365', 'daily', 'every day'], ['c', 'continuously', 'every instant'],
  ];
  const freqName = (n) => (FREQ.find((f) => f[0] === String(n)) || FREQ[0])[1];

  const simpleI = (P, r, t) => P * r * t;
  const simpleA = (P, r, t) => P + P * r * t;
  /* growth factor over dt years */
  function growth(r, n, dt) {
    if (String(n) === 'c') return Math.exp(r * dt);
    const k = Number(n);
    return Math.pow(1 + r / k, k * dt);
  }
  const compoundA = (P, r, t, n) => P * growth(r, n, t);

  /* year-by-year rows: one per whole year, then the leftover part of a year (t = 2.75 → 1, 2, 2.75) */
  function schedule(P, r, t, n) {
    const rows = [];
    let k = 0;
    const whole = Math.floor(t + 1e-9);
    const stops = [];
    for (let y = 1; y <= whole; y++) stops.push(y);
    if (t - whole > 1e-9) stops.push(t);
    let prev = 0;
    for (const tk of stops) {
      const dt = tk - prev;
      rows.push({
        k: ++k, t: tk, dt,
        sOld: simpleA(P, r, prev), sAdd: P * r * dt, sNew: simpleA(P, r, tk), sI: simpleI(P, r, tk),
        cOld: compoundA(P, r, prev, n), cNew: compoundA(P, r, tk, n),
      });
      prev = tk;
    }
    for (const row of rows) { row.cAdd = row.cNew - row.cOld; row.extra = row.cNew - row.sNew; }
    return rows;
  }

  /* the same money compounded more and more often, each with its gain over the bar before */
  function howOften(P, r, t, withCont) {
    const ns = ['1', '2', '4', '12', '365'].concat(withCont ? ['c'] : []);
    let prev = null;
    return ns.map((n) => {
      const A = compoundA(P, r, t, n), row = { n, A, I: A - P, extra: prev === null ? null : A - prev };
      prev = A;
      return row;
    });
  }

  /* percent change and its friends; p is a decimal */
  function change(oldV, newV) {
    const d = newV - oldV;
    return { change: d, ratio: newV / oldV, pct: d / oldV };
  }
  const MULT = { up: (p) => 1 + p, down: (p) => 1 - p, of: (p) => p };
  const newFrom = (oldV, p, dir) => oldV * MULT[dir](p);
  const oldFrom = (newV, p, dir) => newV / MULT[dir](p);
  const chain = (oldV, off, tax) => oldV * (1 - off) * (1 + tax);
  const pctError = (measured, actual) => Math.abs(measured - actual) / Math.abs(actual);

  /* doubling: exact time, the Rule of 72, simple interest's 1/r, the first whole year at or past double */
  function doubling(r, n) {
    const f1 = growth(r, n, 1);
    const exact = Math.log(2) / Math.log(f1);
    return { exact, rule72: 72 / (100 * r), simple: 1 / r, firstYear: Math.ceil(exact - 1e-9) };
  }

  /* an offer is { r, kind: 's' (simple) or a compounding n } */
  const offerA = (P, o, t) => (o.kind === 's' ? simpleA(P, o.r, t) : compoundA(P, o.r, t, o.kind));
  /* the times (0 < t ≤ tmax) where two offers swap places, by a scan then bisection */
  function crossovers(P, a, b, tmax) {
    const f = (t) => offerA(P, a, t) - offerA(P, b, t);
    const out = [], step = 0.01;
    let t0 = step, f0 = f(t0);
    for (let t1 = 2 * step; t1 <= tmax + 1e-9; t1 += step) {
      const f1 = f(t1);
      if ((f0 < 0 && f1 > 0) || (f0 > 0 && f1 < 0)) {
        let lo = t0, hi = t1;
        for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if ((f(lo) < 0) === (f(m) < 0)) lo = m; else hi = m; }
        out.push((lo + hi) / 2);
      }
      t0 = t1; f0 = f1;
    }
    return out;
  }

  /* TI-84 keystrokes: decimals written the calculator's way (.04), * for times, ^ for powers */
  const ti = (x) => dec(x, 12).replace(/^0\./, '.').replace('−', '(−)');
  function tiSimpleI(P, r, t) { return `${ti(P)}*${ti(r)}*${ti(t)} ENTER`; }
  function tiSimpleA(P, r, t) { return `${ti(P)}+${ti(P)}*${ti(r)}*${ti(t)} ENTER`; }
  function tiCompound(P, r, t, n) {
    if (String(n) === 'c') return `${ti(P)}*[2nd][LN]${ti(r)}*${ti(t)}) ENTER   (2nd LN types e^( )`;
    if (String(n) === '1') return `${ti(P)}*${ti(1 + r)}^${ti(t)} ENTER`;
    return `${ti(P)}*(1+${ti(r)}/${n})^(${n}*${ti(t)}) ENTER`;
  }

  /* ---------- the tutor's test cases ---------- */
  function selfTest() {
    const out = [];
    const eq = (name, got, want) => out.push({ name, got: num2(got), want: num2(want), ok: cents(got) === cents(want) });
    const eqp = (name, got, want) => out.push({ name, got: dec(Math.round(got * 1000) / 10) + '%', want: dec(want) + '%', ok: Math.round(got * 1000) / 10 === want });
    // 1
    [104, 108, 112, 116].forEach((w, i) => eq(`1. $100 at 4% simple, balance after ${i + 1} yr`, simpleA(100, 0.04, i + 1), w));
    // 2
    [104, 108.16, 112.49, 116.99].forEach((w, i) => eq(`2. $100 at 4% compounded yearly, after ${i + 1} yr`, compoundA(100, 0.04, i + 1, '1'), w));
    // 3
    eq('3. $500 at 4% simple for 3 yr: interest', simpleI(500, 0.04, 3), 60);
    eq('3. $500 at 4% simple for 3 yr: balance', simpleA(500, 0.04, 3), 560);
    // 4
    eq('4. $2,000 at 6% simple for 9 months (0.75 yr): interest', simpleI(2000, 0.06, 9 / 12), 90);
    // 5
    eq('5. $500 at 4% twice a year for 2 yr', compoundA(500, 0.04, 2, '2'), 541.22);
    eq('5. $500 at 4% yearly for 2 yr', compoundA(500, 0.04, 2, '1'), 540.80);
    // 6
    const ho = howOften(1000, 0.04, 1, true), want6 = [1040.00, 1040.40, 1040.60, 1040.74, 1040.81, 1040.81];
    ho.forEach((row, i) => eq(`6. $1,000 at 4% for 1 yr, ${freqName(row.n)}`, row.A, want6[i]));
    // 7
    eq('7. $1,500 at 4% for 5 yr: simple', simpleA(1500, 0.04, 5), 1800);
    eq('7. $1,500 at 4% for 5 yr: compounded yearly', compoundA(1500, 0.04, 5, '1'), 1824.98);
    // 8
    const a8 = offerA(1000, { r: 0.06, kind: 's' }, 2), b8 = offerA(1000, { r: 0.058, kind: '1' }, 2);
    eq('8. $1,000 for 2 yr: 6% simple', a8, 1120);
    eq('8. $1,000 for 2 yr: 5.8% compounded yearly', b8, 1119.36);
    eq('8. simple wins by', a8 - b8, 0.64);
    // 9
    eq('9. $100 at 10% yearly after 7 yr', compoundA(100, 0.1, 7, '1'), 194.87);
    eq('9. $100 at 10% yearly after 8 yr', compoundA(100, 0.1, 8, '1'), 214.36);
    out.push({ name: '9. Rule of 72 at 10%', got: dec(doubling(0.1, '1').rule72), want: '7.2', ok: Math.abs(doubling(0.1, '1').rule72 - 7.2) < 1e-12 });
    // 10
    eqp('10. percent change 55 → 24', change(55, 24).pct, -56.4);
    // 11
    eqp('11. $17.50 → $14.00: sale price as % of original', change(17.5, 14).ratio, 80);
    eqp('11. $17.50 → $14.00: percent off', -change(17.5, 14).pct, 20);
    // 12
    eq('12. $85, 25% off, 5% tax', chain(85, 0.25, 0.05), 66.94);
    // 13
    eq('13. 244 attempts at 77%', newFrom(244, 0.77, 'of'), 187.88);
    out.push({ name: '13. about how many made', got: String(Math.round(newFrom(244, 0.77, 'of'))), want: '188', ok: Math.round(newFrom(244, 0.77, 'of')) === 188 });
    return out;
  }

  const api = {
    cents, num2, money, dec, FREQ, freqName, simpleI, simpleA, growth, compoundA, schedule, howOften,
    change, MULT, newFrom, oldFrom, chain, pctError, doubling, offerA, crossovers,
    tiSimpleI, tiSimpleA, tiCompound, selfTest,
  };
  root.InterestMath = api;
  root.__interestSelfTest = selfTest;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
